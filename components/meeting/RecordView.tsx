"use client";

import { CopyPlus, Printer, RotateCcw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { fmtDate, fmtStamp } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { dateLabels, outcomeLabels, priorityLabels, proposalLabels, recStatusLabels } from "@/lib/labels";
import { isBlank, person, thread, unfinished } from "@/lib/meeting";
import { updateMeeting } from "@/lib/store";
import type { Meeting } from "@/lib/types";
import { Badge } from "../ui/Badge";
import { Button, LinkButton } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Weave } from "../ui/Weave";
import { AttendanceSheet } from "./AttendanceSheet";
import { MeetingFacts } from "./MeetingFacts";
import { SignatureMark } from "./Signature";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-8"><h2 className="mb-3 border-b-2 border-madder pb-1 font-display text-xl font-semibold text-madder">{title}</h2>{children}</section>;
}

/** The finished, signed record of one meeting. */
export function RecordView({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const [asking, setAsking] = useState(false);
  const who = (id: string) => { const p = person(m, id); return p ? tv(p.name) : t("غير محدد", "Not set"); };
  const continued = m.agenda.filter(unfinished);
  return (
    <>
      <div className="no-print mb-5 flex flex-wrap gap-2">
        <LinkButton href={`/meetings/new?from=${m.id}`}><CopyPlus size={18} />{t("تجهيز الاجتماع القادم", "Prepare the next meeting")}</LinkButton>
        <Button variant="outline" onClick={() => window.print()}><Printer size={18} />{t("طباعة أو حفظ PDF", "Print or save as PDF")}</Button>
        <Button variant="quiet" onClick={() => setAsking(true)}><RotateCcw size={18} />{t("إعادة فتح للتصحيح", "Reopen to correct")}</Button>
      </div>
      <article className="overflow-hidden rounded-xl border border-line bg-surface print:rounded-none print:border-0">
        <Weave agenda={m.agenda} className="h-10" />
        <div className="p-4 sm:p-8 print:px-0">
          <p className="font-semibold text-muted">{t("محضر اجتماع", "Minutes of meeting")} <bdi>{m.ref}</bdi></p>
          <h1 className="font-display text-3xl font-bold">{tv(m.title)}</h1>
          {!isBlank(m.purpose) && <p className="mb-6 mt-1 text-muted">{tv(m.purpose)}</p>}
          <MeetingFacts meeting={m} />
          <Part title={t("الحضور والتوقيعات", "Attendance and signatures")}><AttendanceSheet meeting={m} /></Part>
          <Part title={t("الموضوعات التي نوقشت", "Topics discussed")}>
            <ol className="grid gap-4">
              {m.agenda.map((a, i) => (
                <li key={a.id} className="keep flex gap-3">
                  <span aria-hidden className={`w-2 shrink-0 ${thread(i)}`} />
                  <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><b>{i + 1}. {tv(a.title)}</b>{a.outcome && <Badge label={outcomeLabels[a.outcome]} />}</div>{!isBlank(a.discussion) && <p className="mt-1 max-w-[70ch] whitespace-pre-line">{tv(a.discussion)}</p>}</div>
                </li>
              ))}
            </ol>
          </Part>
          {m.recs.length > 0 && (
            <Part title={t("التوصيات", "Recommendations")}>
              <ul className="divide-y divide-line">
                {m.recs.map((r) => (
                  <li key={r.id} className="keep py-3 first:pt-0"><b>{tv(r.text)}</b>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">{who(r.ownerId)}<span>{t("حتى", "Due")} {fmtDate(r.due, lang, "short")}</span><Badge label={recStatusLabels[r.status]} />{r.priority === "high" && <Badge label={priorityLabels.high} />}</p></li>
                ))}
              </ul>
            </Part>
          )}
          {m.proposals.length > 0 && (
            <Part title={t("المقترحات", "Proposals")}>
              <ul className="grid gap-3">{m.proposals.map((p) => <li key={p.id} className="keep flex flex-wrap items-center gap-2"><b>{tv(p.text)}</b><span className="text-sm text-muted">{p.byId && who(p.byId)}</span><Badge label={proposalLabels[p.state]} /></li>)}</ul>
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
                return <div key={role}><p className="text-sm text-muted">{role === "chair" ? t("رئيس الاجتماع", "Chair") : t("مقرر الاجتماع", "Secretary")}</p><b>{p && tv(p.name)}</b><SignatureMark value={role === "chair" ? m.chairSignature : m.secretarySignature} name={p ? tv(p.name) : ""} className="mt-2 h-16 w-36" /></div>;
              })}
            </div>
            {m.archivedAt && <p className="mt-4 text-sm text-muted">{t("تاريخ الأرشفة", "Archived")}: {fmtStamp(m.archivedAt, lang)}</p>}
          </Part>
        </div>
      </article>
      {asking && (
        <Confirm
          title={t("إعادة فتح المحضر؟", "Reopen these minutes?")} action={t("إعادة الفتح", "Reopen")} onClose={() => setAsking(false)}
          body={t("يخرج الاجتماع من الأرشيف حتى يوقّع الرئيس والمقرر المحضر من جديد.", "The meeting leaves the archive until the chair and secretary sign again.")}
          onConfirm={() => updateMeeting(m.id, () => ({ archivedAt: null, chairSignature: null, secretarySignature: null }))}
        />
      )}
    </>
  );
}
