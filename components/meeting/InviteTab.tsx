"use client";

import { BellRing, CalendarPlus, Copy, Mail, MessageCircle } from "lucide-react";
import { useState } from "react";
import { fmtStamp } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { channelLabels, noticeLabels, roleLabels, rsvpLabels } from "@/lib/labels";
import { noticeState, type NoticeState } from "@/lib/meeting";
import { calendarFile, download, mailLink, noticeBody, noticeSubject } from "@/lib/message";
import { logNotice, setReply } from "@/lib/store";
import type { Channel, Lang, Meeting, NoticeKind } from "@/lib/types";
import type { Label } from "@/lib/labels";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Choice } from "../ui/Fields";
import { Panel } from "../ui/Panel";

const stateLabels: Record<NoticeState, Label> = {
  none: { ar: "لم يُدعَ بعد", en: "Not invited", tone: "madder" },
  stale: { ar: "يحتاج إشعار التعديل", en: "Needs change notice", tone: "saffron" },
  sent: { ar: "تم الإشعار", en: "Notified", tone: "palm" },
};
const langLabels: Record<Lang, Label> = { ar: { ar: "العربية", en: "Arabic", tone: "stone" }, en: { ar: "الإنجليزية", en: "English", tone: "stone" } };

export function InviteTab({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const states = m.participants.map((p) => noticeState(m, p));
  const [kind, setKind] = useState<NoticeKind>(states.includes("stale") ? "update" : states.includes("none") ? "invite" : "reminder");
  const [chosen, setChosen] = useState<string[]>(() => m.participants.filter((p) => noticeState(m, p) !== "sent").map((p) => p.id));
  const [msgLang, setMsgLang] = useState<Lang>(lang);
  const [status, setStatus] = useState("");
  const body = noticeBody(m, kind, msgLang);
  const targets = m.participants.filter((p) => chosen.includes(p.id));
  const all = targets.length === m.participants.length;

  const log = (channel: Channel) => logNotice(m.id, targets.map((p) => p.id), kind, channel);
  const onSite = targets.filter((p) => p.hasAccount);
  const notify = () => {
    logNotice(m.id, onSite.map((p) => p.id), kind, "site");
    const missing = targets.length - onSite.length;
    setStatus(t("وصل الإشعار داخل الموقع.", "The notification was sent on the site.") + (missing ? ` ${t(`بدون حساب: ${missing}. بلّغهم بالبريد أو واتساب.`, `Without an account: ${missing}. Tell them by email or WhatsApp.`)}` : ""));
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${noticeSubject(m, kind, msgLang)}\n\n${body}`);
      return true;
    } catch {
      setStatus(t("تعذّر النسخ. حدد النص وانسخه يدوياً.", "Copying was blocked. Select the text and copy it by hand."));
      return false;
    }
  };
  const email = async () => {
    const list = targets.filter((p) => p.email);
    if (!list.length) return setStatus(t("لا يوجد بريد مسجل للمختارين. استخدم واتساب أو النسخ.", "No email address for the people selected. Use WhatsApp or copy the text."));
    const { href, needsPaste } = mailLink(m, list.map((p) => p.email), kind, msgLang);
    if (needsPaste && !(await copy())) return;
    const missing = targets.length - list.length;
    log("email");
    setStatus(
      (needsPaste ? t("فُتح البريد ونُسخ النص. ألصقه في الرسالة ثم أرسلها.", "Your email app was opened and the text copied. Paste it into the message, then send.") : t("فُتحت الرسالة في بريدك. راجعها ثم أرسلها.", "The message is open in your email app. Check it, then send."))
      + (missing ? ` ${t(`بدون بريد مسجل: ${missing}`, `Without an email address: ${missing}`)}` : ""),
    );
    window.location.href = href;
  };
  const whatsapp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(`${noticeSubject(m, kind, msgLang)}\n\n${body}`)}`, "_blank", "noopener");
    log("whatsapp");
    setStatus(t("اختر جهات الاتصال أو المجموعة في واتساب ثم أرسل.", "Choose the contacts or group in WhatsApp, then send."));
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <Panel
        title={t("المدعوون", "Invitees")} note={t(`سيحضر ${m.participants.filter((p) => p.rsvp === "yes").length} من ${m.participants.length}`, `${m.participants.filter((p) => p.rsvp === "yes").length} of ${m.participants.length} attending`)}
        action={<Button variant="quiet" onClick={() => setChosen(all ? [] : m.participants.map((p) => p.id))}>{all ? t("إلغاء التحديد", "Clear selection") : t("تحديد الكل", "Select all")}</Button>}
      >
        <ul className="divide-y divide-line">
          {m.participants.map((p) => {
            const last = p.notices.at(-1);
            return (
              <li key={p.id} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label className="flex min-h-11 min-w-0 gap-3">
                    <input type="checkbox" className="mt-1 size-5 shrink-0 accent-brand" checked={chosen.includes(p.id)} onChange={() => setChosen((c) => (c.includes(p.id) ? c.filter((x) => x !== p.id) : [...c, p.id]))} />
                    <span className="min-w-0"><b>{tv(p.name)}</b><span className="block text-sm text-muted">{t(roleLabels[p.role].ar, roleLabels[p.role].en)}</span></span>
                  </label>
                  <Badge label={stateLabels[noticeState(m, p)]} />
                </div>
                <Choice name={t(`رد ${tv(p.name)}`, `Reply from ${tv(p.name)}`)} value={p.rsvp} labels={rsvpLabels} onChange={(rsvp) => setReply(m.id, p.id, rsvp)} />
                {p.rsvpNote && <p dir="auto" className="break-words rounded-xl bg-ground p-3 text-sm">{tv(p.rsvpNote)}</p>}
                {last && (
                  <p className="text-sm text-muted">
                    {t(noticeLabels[last.kind].ar, noticeLabels[last.kind].en)} · {t(channelLabels[last.channel].ar, channelLabels[last.channel].en)} · {fmtStamp(last.at, lang)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title={t("نص الإشعار", "Notice")} note={t("من له حساب تصله الدعوة وتغيير الموعد داخل الموقع تلقائياً.", "People with an account get invitations and time changes on the site automatically.")} className="lg:sticky lg:top-6">
        <div className="grid gap-3">
          <Choice name={t("نوع الإشعار", "Notice type")} value={kind} onChange={setKind} labels={noticeLabels} />
          <Choice name={t("لغة الإشعار", "Notice language")} value={msgLang} onChange={setMsgLang} labels={langLabels} />
        </div>
        <div dir={msgLang === "ar" ? "rtl" : "ltr"} lang={msgLang} className="my-4 max-h-96 overflow-y-auto rounded-xl bg-ground p-4" tabIndex={0} aria-label={t("معاينة الإشعار", "Notice preview")}>
          <b>{noticeSubject(m, kind, msgLang)}</b>
          <p className="mt-2 whitespace-pre-line break-words text-sm">{body}</p>
        </div>
        <p className="mb-2 text-sm font-semibold">{t(`المستلمون المحددون: ${targets.length}`, `Recipients selected: ${targets.length}`)}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button className="sm:col-span-2" disabled={!onSite.length} onClick={notify}><BellRing size={18} aria-hidden />{t("إشعار داخل الموقع", "Notify on the site")}</Button>
          <Button disabled={!targets.length} variant="outline" onClick={email}><Mail size={18} />{t("فتح في البريد", "Open in email")}</Button>
          <Button disabled={!targets.length} variant="outline" onClick={whatsapp}><MessageCircle size={18} />{t("فتح في واتساب", "Open in WhatsApp")}</Button>
          <Button disabled={!targets.length} variant="outline" onClick={async () => { if (await copy()) { log("copy"); setStatus(t("نُسخ النص، وسُجل الإشعار للمحددين.", "Text copied. The notice is logged for the people selected.")); } }}><Copy size={18} />{t("نسخ النص", "Copy text")}</Button>
          <Button variant="outline" onClick={() => { download(`${m.ref}.ics`, calendarFile(m, msgLang), "text/calendar"); setStatus(t("نُزّل ملف التقويم. أرفقه مع الدعوة ليصل المشاركين تذكير قبل يوم وقبل نصف ساعة.", "Calendar file downloaded. Attach it so people are reminded one day and 30 minutes before.")); }}><CalendarPlus size={18} />{t("ملف التقويم", "Calendar file")}</Button>
        </div>
        <p role="status" className="mt-3 text-sm text-palm">{status}</p>
      </Panel>
    </div>
  );
}
