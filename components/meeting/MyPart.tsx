"use client";

import { FileCheck, Lock, PenLine } from "lucide-react";
import { useState } from "react";
import { daysUntil, fmtStamp, nowTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { roleLabels, rsvpLabels } from "@/lib/labels";
import { approvalOf, approvers } from "@/lib/meeting";
import { setReply, signAttendance, useData } from "@/lib/store";
import type { Meeting, Rsvp } from "@/lib/types";
import { Button, LinkButton } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Choice, Field, TextBox } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { SignatureDialog, SignatureMark } from "./Signature";
import { UnsignButton } from "./Unsign";
import { MyVotes } from "./Votes";

const answers = {
  yes: { ...rsvpLabels.yes, ar: "سأحضر", en: "I will attend" }, no: { ...rsvpLabels.no, ar: "أعتذر", en: "I cannot attend" }, postpone: { ...rsvpLabels.postpone, ar: "أطلب التأجيل", en: "Ask to postpone" },
} as Record<Rsvp, (typeof rsvpLabels)[Rsvp]>;

/** What the signed-in participant does for themselves: reply before the day, sign on it. */
export function MyPart({ meeting: m, tab }: { meeting: Meeting; tab: string }) {
  const { t, tv, lang } = useLang();
  const [reply, setReplyTo] = useState<Rsvp | null>(null);
  const [words, setWords] = useState("");
  const data = useData();
  const [signing, setSigning] = useState(false);
  const me = m.participants.find((p) => p.id === data?.me.personId);
  if (!me || m.archivedAt) return null;
  const started = daysUntil(m.date) <= 0;
  const past = daysUntil(m.date) < 0 || !!me.presence;
  const toApprove = tab !== "minutes" && !!m.reviewAt && approvers(m).some((p) => p.id === me.id) && !approvalOf(m, me).signature;
  const answer = (v: Rsvp) => { if (v === "yes") return setReply(m.id, me.id, v); setWords(tv(me.rsvpNote ?? "")); setReplyTo(v); };
  const away = me.presence === "absent" || me.presence === "excused";
  return (
    <Panel className="no-print mb-5 ring-2 ring-gold" title={t("مشاركتك في الاجتماع", "Your part in this meeting")} note={t(`صفتك: ${roleLabels[me.role].ar}`, `Your role: ${roleLabels[me.role].en}`)}>
      {toApprove && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gold-soft p-4 text-gold-ink">
          <b>{t("المحضر جاهز وينتظر اعتمادك.", "The minutes are ready for your approval.")}</b>
          <LinkButton href={`/meetings/${m.id}?tab=minutes`}><FileCheck size={18} aria-hidden />{t("قراءة المحضر", "Read the minutes")}</LinkButton>
        </div>
      )}
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        {!past && (
          <div className="min-w-0">
            <p className="mb-1 text-sm font-semibold">{t("هل ستحضر؟", "Will you attend?")}</p>
            <Choice name={t("ردك على الدعوة", "Your reply")} value={me.rsvp} labels={answers} onChange={answer} />
            {me.rsvpNote && <p dir="auto" className="mt-1 max-w-[60ch] break-words text-sm text-muted">{tv(me.rsvpNote)}</p>}
          </div>
        )}
        <div>
          <p className="mb-1 text-sm font-semibold">{t("توقيع الحضور", "Attendance signature")}</p>
          {me.signature ? (
            <div className="grid justify-items-start gap-1">
              <SignatureMark value={me.signature} name={tv(me.name)} />
              <p className="flex items-center gap-1.5 text-sm text-muted"><Lock size={14} aria-hidden className="shrink-0" />{t("محفوظ ومقفل", "Saved and locked")}{me.signedAt && ` · ${fmtStamp(me.signedAt, lang)}`}</p>
              <UnsignButton meeting={m} personId={me.id} className="px-0" />
            </div>
          )
            : away ? <p className="text-muted">{t("سُجلت غائباً أو معتذراً. راجع المنظم إذا كنت حاضراً.", "You are marked as away. Tell the organiser if you are here.")}</p>
              : started ? <Button onClick={() => setSigning(true)}><PenLine size={18} />{t("وقّع الآن", "Sign now")}</Button>
                : <p className="text-muted">{t("يُفتح التوقيع يوم الاجتماع.", "Signing opens on the meeting day.")}</p>}
        </div>
      </div>
      <MyVotes meeting={m} />
      {reply && (
        <Dialog title={reply === "no" ? t("الاعتذار عن الحضور", "Decline the meeting") : t("طلب تأجيل الاجتماع", "Ask to postpone the meeting")} onClose={() => setReplyTo(null)}>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); setReply(m.id, me.id, reply, words.trim()); setReplyTo(null); }}>
            <Field label={reply === "no" ? t("السبب (اختياري)", "Reason (optional)") : t("السبب والموعد المناسب لك (اختياري)", "Reason and a time that suits you (optional)")}><TextBox rows={2} value={words} onChange={(v) => setWords(v.slice(0, 300))} /></Field>
            <div className="flex flex-wrap gap-2"><Button type="submit">{t("إرسال الرد", "Send reply")}</Button><Button variant="outline" onClick={() => setReplyTo(null)}>{t("رجوع", "Go back")}</Button></div>
          </form>
        </Dialog>
      )}
      {signing && <SignatureDialog lockNote name={tv(me.name)} onClose={() => setSigning(false)} onSave={(v) => { signAttendance(m.id, me.id, v, nowTime()); setSigning(false); }} />}
    </Panel>
  );
}
