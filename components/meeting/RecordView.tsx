"use client";

import { Copy, CopyPlus, Printer, RotateCcw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { fmtDate, fmtStamp } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { dateLabels, outcomeLabels, priorityLabels, proposalLabels, recStatusLabels } from "@/lib/labels";
import { isBlank, person, thread, unfinished } from "@/lib/meeting";
import { reopenMeeting } from "@/lib/store";
import type { Meeting } from "@/lib/types";
import { Badge } from "../ui/Badge";
import { Button, LinkButton } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field, TextBox } from "../ui/Fields";
import { Logo } from "../ui/Logo";
import { AgendaBar } from "../ui/AgendaBar";
import { AttendanceSheet } from "./AttendanceSheet";
import { Comments } from "./Comments";
import { DocFile } from "./DocFile";
import { HistoryPanel } from "./HistoryPanel";
import { MeetingFacts } from "./MeetingFacts";
import { PrivacyButton, PrivateMark } from "./Privacy";
import { QuorumLine } from "./Quorum";
import { SignatureMark, SignedVia } from "./Signature";
import { VoteResult } from "./Votes";
import { WordButton } from "./WordButton";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-8"><h2 className="mb-3 border-b-2 border-gold pb-1 font-display text-xl font-semibold text-brand-deep">{title}</h2>{children}</section>;
}

/** The minutes as a document. Also shows a draft to people who may read it but not write it. */
export function MinutesDocument({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const who = (id: string) => { const p = person(m, id); return p ? tv(p.name) : t("غير محدد", "Not set"); };
  const continued = m.agenda.filter(unfinished);
  return (
    <article className="rounded-2xl bg-surface p-4 shadow-card sm:p-8 print:rounded-none print:p-0">
        <AgendaBar agenda={m.agenda} className="mb-6 h-1.5" />
        <div>
          <Logo className="mb-4 h-28 w-auto" />
          <p className="font-semibold text-muted">{m.archivedAt ? t("محضر اجتماع", "Minutes of meeting") : t("مسودة محضر لم تُعتمد بعد", "Draft minutes, not approved yet")} <bdi>{m.ref}</bdi> {m.isPrivate && <PrivateMark />}</p>
          <h1 className="font-display text-3xl font-bold">{tv(m.title)}</h1>
          {!isBlank(m.purpose) && <p className="mb-6 mt-1 text-muted">{tv(m.purpose)}</p>}
          <MeetingFacts meeting={m} />
          <Part title={t("الحضور والتوقيعات", "Attendance and signatures")}><QuorumLine meeting={m} className="keep mb-3" /><AttendanceSheet meeting={m} /></Part>
          <Part title={t("الموضوعات التي نوقشت", "Topics discussed")}>
            <ol className="grid gap-4">
              {m.agenda.map((a, i) => (
                <li key={a.id} className="keep flex gap-3">
                  <span aria-hidden className={`mt-2 size-3 shrink-0 rounded-full ${thread(i)}`} />
                  <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><b>{i + 1}. {tv(a.title)}</b>{a.outcome && <Badge label={outcomeLabels[a.outcome]} />}</div>{!isBlank(a.discussion) && <p className="mt-1 max-w-[70ch] whitespace-pre-line">{tv(a.discussion)}</p>}</div>
                </li>
              ))}
            </ol>
          </Part>
          {m.docs.some((d) => d.file || d.link) && (
            <Part title={t("المستندات", "Documents")}>
              <ul className="grid gap-3">{m.docs.filter((d) => d.file || d.link).map((d) => <li key={d.id} className="keep"><b>{tv(d.title)}</b>{d.link && <a href={d.link} target="_blank" rel="noreferrer" className="ms-3 text-sm font-semibold text-indigo underline">{t("فتح الرابط", "Open link")}</a>}<DocFile meetingId={m.id} doc={d} canEdit={false} /></li>)}</ul>
            </Part>
          )}
          {m.recs.length > 0 && (
            <Part title={t("التوصيات", "Recommendations")}>
              <ul className="divide-y divide-line">
                {m.recs.map((r) => (
                  <li key={r.id} className="keep py-3 first:pt-0"><b>{tv(r.text)}</b>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">{who(r.ownerId)}<span>{t("حتى", "Due")} {fmtDate(r.due, lang, "short")}</span><Badge label={recStatusLabels[r.status]} />{r.priority === "high" && <Badge label={priorityLabels.high} />}</p>{r.voting && <div className="mt-2"><VoteResult meeting={m} item={r} /></div>}</li>
                ))}
              </ul>
            </Part>
          )}
          {m.proposals.length > 0 && (
            <Part title={t("المقترحات", "Proposals")}>
              <ul className="grid gap-3">{m.proposals.map((p) => <li key={p.id} className="keep flex flex-wrap items-center gap-2"><b>{tv(p.text)}</b><span className="text-sm text-muted">{p.byId && who(p.byId)}</span><Badge label={proposalLabels[p.state]} />{p.voting && <div className="w-full"><VoteResult meeting={m} item={p} /></div>}</li>)}</ul>
            </Part>
          )}
          {m.dates.length > 0 && (
            <Part title={t("التواريخ", "Dates")}>
              <ul className="grid gap-3">{m.dates.map((d) => <li key={d.id} className="keep flex flex-wrap items-center gap-2"><b>{tv(d.title)}</b><Badge label={dateLabels[d.state]} />{d.date && <span className="text-sm text-muted">{d.state === "pending" && t("يُحسم قبل ", "Decide by ")}{fmtDate(d.date, lang, "short")}</span>}</li>)}</ul>
            </Part>
          )}
          {(continued.length > 0 || m.nextDate) && (
            <Part title={t("الاجتماع القادم", "Next meeting")}>
              {m.nextDate && <p className="font-semibold">{fmtDate(m.nextDate, lang)}</p>}
              {continued.length > 0 && <><p className="mt-1">{t("موضوعات تُستكمل:", "Topics to continue:")}</p><ul className="list-inside list-disc">{continued.map((a) => <li key={a.id}>{tv(a.title)}</li>)}</ul></>}
            </Part>
          )}
          {!isBlank(m.notes) && <Part title={t("ملاحظات", "Notes")}><p className="max-w-[70ch] whitespace-pre-line">{tv(m.notes)}</p></Part>}
          <Part title={t("الاعتماد", "Approval")}>
            <div className="keep grid grid-cols-2 gap-6">
              {(["chair", "secretary"] as const).map((role) => {
                const p = m.participants.find((x) => x.role === role);
                return <div key={role}><p className="text-sm text-muted">{role === "chair" ? t("رئيس الاجتماع", "Chair") : t("مقرر الاجتماع", "Secretary")}</p><b>{p && tv(p.name)}</b><SignatureMark value={role === "chair" ? m.chairSignature : m.secretarySignature} name={p ? tv(p.name) : ""} className="mt-2 h-16 w-36" /><SignedVia via={role === "chair" ? m.chairSignedVia : m.secretarySignedVia} /></div>;
              })}
            </div>
            {m.archivedAt && <p className="mt-4 text-sm text-muted">{t("تاريخ الأرشفة", "Archived")}: {fmtStamp(m.archivedAt, lang)}</p>}
          </Part>
        </div>
    </article>
  );
}

/** The finished, signed record of one meeting. It is locked until someone who runs the meeting reopens it. */
export function RecordView({ meeting: m }: { meeting: Meeting }) {
  const { t } = useLang();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <div className="no-print mb-5 flex flex-wrap gap-2">
        <LinkButton href={`/meetings/new?from=${m.id}`}><CopyPlus size={18} />{t("تجهيز الاجتماع القادم", "Prepare the next meeting")}</LinkButton>
        <Button variant="outline" onClick={() => window.print()}><Printer size={18} />{t("طباعة أو حفظ PDF", "Print or save as PDF")}</Button>
        <WordButton meeting={m} />
        <LinkButton variant="outline" href={`/meetings/new?copy=${m.id}`}><Copy size={18} />{t("نسخ لاجتماع جديد", "Copy to a new meeting")}</LinkButton>
        {m.canManage && <PrivacyButton meeting={m} />}
        {m.canManage && <Button variant="quiet" onClick={() => setAsking(true)}><RotateCcw size={18} />{t("إعادة فتح للتصحيح", "Reopen to correct")}</Button>}
      </div>
      <MinutesDocument meeting={m} />
      <Comments meeting={m} />
      {m.canManage && <HistoryPanel className="no-print mt-5" meetingId={m.id} />}
      {asking && (
        <Dialog title={t("إعادة فتح المحضر؟", "Reopen these minutes?")} onClose={() => setAsking(false)}>
          <p className="mb-4 text-muted">{t("يخرج الاجتماع من الأرشيف حتى يوقّع الرئيس والمقرر المحضر من جديد. يُحفظ السبب في السجل.", "The meeting leaves the archive until the chair and secretary sign again. The reason is kept in the history.")}</p>
          <form onSubmit={(e) => { e.preventDefault(); setAsking(false); void reopenMeeting(m.id, reason.trim()); }}>
            <Field label={t("سبب إعادة الفتح", "Reason for reopening")}><TextBox rows={2} value={reason} onChange={setReason} /></Field>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="submit" disabled={reason.trim().length < 3 || reason.trim().length > 500}>{t("إعادة الفتح", "Reopen")}</Button>
              <Button variant="outline" onClick={() => setAsking(false)}>{t("رجوع", "Go back")}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
