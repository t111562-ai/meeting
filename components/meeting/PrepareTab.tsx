"use client";

import { Check, Circle, Copy, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtDuration } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { agendaMinutes, hasSignatures, minutesSigned, noticeState, person, thread } from "@/lib/meeting";
import { removeMeeting, setDocReady, useData } from "@/lib/store";
import type { Meeting } from "@/lib/types";
import { AgendaBar } from "../ui/AgendaBar";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Button, LinkButton } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Empty, Panel } from "../ui/Panel";
import { cx } from "../ui/cx";
import { DocFile } from "./DocFile";
import { HistoryPanel } from "./HistoryPanel";
import { MeetingFacts } from "./MeetingFacts";
import { PrayerTimes } from "./PrayerTimes";
import { PrivacyButton } from "./Privacy";
import { roleLabels, rsvpLabels } from "@/lib/labels";

export function PrepareTab({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const router = useRouter();
  const me = useData()?.me;
  const meId = me?.personId;
  const canManage = m.canManage;
  const canEdit = canManage && !minutesSigned(m);
  const signed = hasSignatures(m);
  const [asking, setAsking] = useState(false);
  const total = agendaMinutes(m);
  const checks = [
    { ok: m.agenda.length > 0 && total <= m.duration, text: t("المحاور موزعة ضمن مدة الاجتماع", "Agenda fits inside the meeting time") },
    { ok: m.docs.filter((d) => d.required).every((d) => d.ready), text: t("المستندات الإلزامية جاهزة", "Required documents are ready") },
    { ok: m.participants.every((p) => noticeState(m, p) === "sent"), text: t("وصل آخر إشعار لجميع المشاركين", "Everyone has the latest notice") },
    { ok: m.participants.every((p) => p.rsvp !== "pending"), text: t("جميع الردود مسجلة", "All replies are recorded") },
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
      <div className="grid gap-5">
        <Panel title={t("تفاصيل الاجتماع", "Meeting details")} action={canEdit && <LinkButton variant="outline" href={`/meetings/${m.id}/edit`}><Pencil size={16} />{t("تعديل", "Edit")}</LinkButton>}>
          <MeetingFacts meeting={m} />
          <PrayerTimes meeting={m} />
        </Panel>
        <Panel title={t("محاور الاجتماع", "Agenda")} note={t(`المجموع ${fmtDuration(total, lang)}`, `Total ${fmtDuration(total, lang)}`)}>
          {m.agenda.length === 0 && <Empty action={canEdit && <LinkButton variant="outline" href={`/meetings/${m.id}/edit`}>{t("إضافة محاور", "Add topics")}</LinkButton>}>{t("لم تُضف محاور بعد.", "No topics yet.")}</Empty>}
          <AgendaBar agenda={m.agenda} className="mb-4 h-2.5" />
          <ol className="grid gap-2">
            {m.agenda.map((a, i) => {
              const who = person(m, a.presenterId);
              return (
                <li key={a.id} className="flex items-center gap-3 rounded-xl bg-ground p-3">
                  <span aria-hidden className={cx("size-3 shrink-0 rounded-full", thread(i))} />
                  <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <div className="min-w-0"><b>{i + 1}. {tv(a.title)}</b>{who && <span className="block text-sm text-muted">{tv(who.name)}</span>}</div>
                    <div className="flex items-center gap-2 text-sm">
                      {a.carriedFrom && <Badge label={{ ar: "مُرحّل من اجتماع سابق", en: "From an earlier meeting", tone: "saffron" }} />}
                      <span className="whitespace-nowrap text-muted">{fmtDuration(a.minutes, lang)}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </Panel>
        <Panel title={t("المشاركون", "Participants")} note={t(`العدد ${m.participants.length}`, `${m.participants.length} people`)}>
          <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {m.participants.map((p) => (
              <li key={p.id} className="flex min-w-0 items-center gap-3">
                <Avatar name={tv(p.name)} />
                <div className="min-w-0 flex-1"><b className="block break-words leading-snug">{tv(p.name)}</b><span className="block text-sm text-muted">{t(roleLabels[p.role].ar, roleLabels[p.role].en)}</span></div>
                <Badge label={rsvpLabels[p.rsvp]} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <div className="grid gap-5">
        {canManage && <Panel title={t("جاهزية الاجتماع", "Readiness")} note={t(`${checks.filter((c) => c.ok).length} من ${checks.length}`, `${checks.filter((c) => c.ok).length} of ${checks.length}`)}>
          <ul className="grid gap-3">
            {checks.map((c) => (
              <li key={c.text} className="flex gap-3">
                {c.ok ? <Check size={20} aria-label={t("مكتمل", "Done")} className="mt-0.5 shrink-0 text-palm" /> : <Circle size={20} aria-label={t("غير مكتمل", "Not done")} className="mt-0.5 shrink-0 text-saffron" />}
                <span>{c.text}</span>
              </li>
            ))}
          </ul>
        </Panel>}
        <Panel title={t("الأوراق والمستندات", "Papers and documents")}>
          {m.docs.length === 0 && <p className="text-muted">{t("لا توجد مستندات مطلوبة.", "No documents needed.")}</p>}
          <ul className="grid gap-3">
            {m.docs.map((d) => {
              const who = person(m, d.ownerId);
              const mine = canManage || (!!meId && d.ownerId === meId);
              return (
                <li key={d.id}>
                  <label className="flex min-h-11 gap-3">
                    <input
                      type="checkbox" checked={d.ready} disabled={!mine} className="mt-1 size-5 shrink-0 accent-palm" aria-label={t(`${tv(d.title)} جاهز`, `${tv(d.title)} is ready`)}
                      onChange={(e) => setDocReady(m.id, d.id, e.target.checked)}
                    />
                    <span className="min-w-0">
                      <b>{tv(d.title)}</b>
                      <span className="block text-sm text-muted">
                        {[d.ready ? t("جاهز", "Ready") : t("قيد التجهيز", "Being prepared"), d.required ? t("إلزامي", "Required") : t("اختياري", "Optional"), who && tv(who.name)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </label>
                  {d.link && <a href={d.link} target="_blank" rel="noreferrer" className="ms-8 text-sm font-semibold text-indigo underline">{t("فتح الرابط", "Open link")}</a>}
                  <DocFile meetingId={m.id} doc={d} canEdit={mine} />
                </li>
              );
            })}
          </ul>
        </Panel>
        {canManage && <HistoryPanel meetingId={m.id} />}
        <div className="flex flex-wrap gap-2">
          {me?.canWrite && <LinkButton variant="outline" href={`/meetings/new?copy=${m.id}`}><Copy size={16} />{t("نسخ لاجتماع جديد", "Copy to a new meeting")}</LinkButton>}
          {canManage && <PrivacyButton meeting={m} />}
          {canManage && (!signed || me?.isAdmin) && <Button variant="danger" onClick={() => setAsking(true)}><Trash2 size={16} />{t("حذف الاجتماع", "Delete meeting")}</Button>}
        </div>
      </div>
      {asking && (
        <Confirm
          title={t("حذف الاجتماع؟", "Delete this meeting?")} action={t("حذف نهائي", "Delete for good")} onClose={() => setAsking(false)}
          body={signed
            ? t("في هذا الاجتماع تواقيع محفوظة. سيُحذف مع تواقيعه وحضوره ومحضره، ولا يمكن استرجاعه.", "This meeting holds saved signatures. It will be removed with its signatures, attendance and minutes. This cannot be undone.")
            : t("سيُحذف الاجتماع ودعواته وحضوره ومحضره، ولا يمكن استرجاعه.", "The meeting, its invitations, attendance and minutes will be removed. This cannot be undone.")}
          onConfirm={() => { router.replace("/meetings"); removeMeeting(m.id); }}
        />
      )}
    </div>
  );
}
