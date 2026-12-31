"use client";

import { ChartColumn, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { saveExcel, excelDay } from "@/lib/excel";
import { fmtDate, today } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { dateLabels, priorityLabels, recStatusLabels, type Label } from "@/lib/labels";
import { isOverdue, openTopics, person } from "@/lib/meeting";
import { setProgress, settleDate } from "@/lib/store";
import type { Data, KeyDate, Meeting } from "@/lib/types";
import { WithData } from "../layout/WithData";
import { Badge } from "../ui/Badge";
import { Button, LinkButton } from "../ui/Button";
import { Choice, Field, Input } from "../ui/Fields";
import { FileButton } from "../ui/FileButton";
import { Empty, PageTitle } from "../ui/Panel";

type View = "recs" | "topics" | "dates";
const views: Record<View, Label> = {
  recs: { ar: "التوصيات", en: "Recommendations", tone: "brand" },
  topics: { ar: "موضوعات للاستكمال", en: "Topics to continue", tone: "saffron" },
  dates: { ar: "التواريخ", en: "Dates", tone: "palm" },
};

function Row({ tone, meeting, title, children }: { tone: string; meeting: Meeting; title: string; children: ReactNode }) {
  const { tv } = useLang();
  return (
    <li className="flex gap-3 rounded-2xl bg-surface p-4 shadow-card sm:p-5">
      <span aria-hidden className={`mt-2 size-3 shrink-0 rounded-full ${tone}`} />
      <div className="grid min-w-0 flex-1 gap-2">
        <h2 className="text-lg font-semibold leading-snug">{title}</h2>
        {children}
        <Link href={`/meetings/${meeting.id}`} className="justify-self-start text-sm font-semibold text-indigo underline">{tv(meeting.title)} <bdi>({meeting.ref})</bdi></Link>
      </div>
    </li>
  );
}

function PendingDate({ meeting, item }: { meeting: Meeting; item: KeyDate }) {
  const { t } = useLang();
  const [date, setDate] = useState("");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label={t("التاريخ بعد الاتفاق", "Agreed date")}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Button variant="outline" disabled={!date} onClick={() => settleDate(meeting.id, item.id, date)}>{t("تثبيت التاريخ", "Set date")}</Button>
    </div>
  );
}

function FollowUp({ data, start }: { data: Data; start: View }) {
  const { t, tv, lang } = useLang();
  const [view, setView] = useState<View>(start);
  const [mine, setMine] = useState(false);
  const meId = data.me.personId;
  const archived = data.meetings.filter((m) => m.archivedAt);
  const recs = archived.flatMap((m) => m.recs.filter((r) => !mine || r.ownerId === meId).map((r) => ({ m, r }))).sort((a, b) => Number(a.r.status === "done") - Number(b.r.status === "done") || a.r.due.localeCompare(b.r.due));
  const dates = archived.flatMap((m) => m.dates.map((d) => ({ m, d }))).sort((a, b) => (a.d.date || "9999").localeCompare(b.d.date || "9999"));
  const topics = openTopics(data);
  const exportRecs = () => saveExcel(`recommendations-${today()}.xlsx`, [{
    name: t("التوصيات", "Recommendations"), widths: [60, 24, 14, 14, 12, 12, 36, 12],
    head: [t("التوصية", "Recommendation"), t("المسؤول", "Owner"), t("الموعد", "Due"), t("الحالة", "Status"), t("متأخرة", "Overdue"), t("الأولوية", "Priority"), t("الاجتماع", "Meeting"), t("الرقم", "Number")],
    rows: recs.map(({ m, r }) => {
      const owner = person(m, r.ownerId);
      return [tv(r.text), owner ? tv(owner.name) : null, excelDay(r.due), recStatusLabels[r.status][lang], isOverdue(r) ? t("نعم", "Yes") : t("لا", "No"), priorityLabels[r.priority][lang], tv(m.title), m.ref];
    }),
  }], lang);
  return (
    <>
      <PageTitle title={t("المتابعة", "Follow-up")} note={data.me.canWrite ? t("ما تقرر في الاجتماعات المؤرشفة، في مكان واحد.", "What the archived meetings decided, in one place.") : t("ما تقرر في الاجتماعات التي اسمك فيها.", "What the meetings you are named in decided.")} action={<div className="flex flex-wrap gap-2">{recs.length > 0 && <FileButton icon={FileSpreadsheet} text={t("التوصيات Excel", "Recommendations in Excel")} make={exportRecs} />}{data.me.canWrite && <LinkButton variant="outline" href="/reports"><ChartColumn size={18} />{t("تقرير الفترة", "Period report")}</LinkButton>}</div>} />
      <div className="mb-5"><Choice name={t("عرض", "View")} value={view} onChange={setView} labels={views} /></div>
      {view === "recs" && meId && <label className="mb-4 flex min-h-11 w-fit items-center gap-2 font-semibold"><input type="checkbox" className="size-5 accent-brand" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t("المسندة لي فقط", "Assigned to me only")}</label>}
      {view === "recs" && (recs.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {recs.map(({ m, r }) => {
            const owner = person(m, r.ownerId);
            return (
              <Row key={r.id} meeting={m} title={tv(r.text)} tone={isOverdue(r) ? "bg-madder" : r.status === "done" ? "bg-palm" : "bg-indigo"}>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  {owner && tv(owner.name)}<span>{t("حتى", "Due")} {fmtDate(r.due, lang, "short")}</span>
                  {isOverdue(r) && <Badge label={{ ar: "متأخرة", en: "Overdue", tone: "madder" }} />}{r.priority === "high" && <Badge label={priorityLabels.high} />}
                </p>
                {m.canManage || (!!meId && r.ownerId === meId) ? <Choice name={t("حالة التنفيذ", "Progress")} value={r.status} labels={recStatusLabels} onChange={(status) => setProgress(m.id, r.id, status)} /> : <Badge className="justify-self-start" label={recStatusLabels[r.status]} />}
              </Row>
            );
          })}
        </ul>
      ) : <Empty>{t("لا توجد توصيات. تظهر هنا بعد أرشفة الاجتماع.", "No recommendations. They appear here once a meeting is archived.")}</Empty>)}
      {view === "topics" && (topics.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {topics.map(({ meeting, item }) => (
            <Row key={item.id} meeting={meeting} title={tv(item.title)} tone="bg-saffron">
              <p className="max-w-[70ch]">{tv(item.discussion)}</p>
              {data.me.canWrite && <LinkButton variant="outline" className="justify-self-start" href={`/meetings/new?from=${meeting.id}`}>{t("تجهيز اجتماع لاستكماله", "Prepare a meeting for it")}</LinkButton>}
            </Row>
          ))}
        </ul>
      ) : <Empty>{t("كل الموضوعات اكتملت أو أُدرجت في اجتماع قادم.", "Every topic is finished or already on a coming agenda.")}</Empty>)}
      {view === "dates" && (dates.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {dates.map(({ m, d }) => (
            <Row key={d.id} meeting={m} title={tv(d.title)} tone={d.state === "decided" ? "bg-palm" : "bg-saffron"}>
              <p className="flex flex-wrap items-center gap-2"><Badge label={dateLabels[d.state]} />{d.date && <span>{d.state === "pending" && t("يُحسم قبل ", "Decide by ")}{fmtDate(d.date, lang)}</span>}</p>
              {d.state === "pending" && m.canManage && <PendingDate meeting={m} item={d} />}
            </Row>
          ))}
        </ul>
      ) : <Empty>{t("لا توجد تواريخ مسجلة.", "No dates recorded.")}</Empty>)}
    </>
  );
}

export const FollowUpScreen = ({ view }: { view?: string }) => (
  <WithData>{(data) => <FollowUp key={view} data={data} start={view === "topics" || view === "dates" ? view : "recs"} />}</WithData>
);
