"use client";

import { CalendarCheck, Clock, ListChecks, Printer, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { fmtDate, today } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { person } from "@/lib/meeting";
import { report } from "@/lib/report";
import type { Data } from "@/lib/types";
import { WithData } from "../layout/WithData";
import { Button, LinkButton } from "../ui/Button";
import { Field, Input } from "../ui/Fields";
import { Logo } from "../ui/Logo";
import { Totals } from "../ui/Totals";
import { Empty, PageTitle, Panel } from "../ui/Panel";

function Report({ data }: { data: Data }) {
  const { t, tv, lang } = useLang();
  const [from, setFrom] = useState(`${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const r = report(data, from, to);
  const totals = [
    { text: t("اجتماعات معتمدة", "Approved meetings"), n: r.held.length, icon: CalendarCheck, tone: "bg-indigo-soft text-indigo" },
    { text: t("نسبة الحضور", "Attendance"), n: r.attendance === null ? "—" : `${r.attendance}%`, icon: Users, tone: "bg-palm-soft text-palm" },
    { text: t("توصيات منفذة", "Recommendations done"), n: `${r.recs.done}/${r.recs.all}`, icon: ListChecks, tone: "bg-gold-soft text-gold-ink" },
    { text: t("ساعات الاجتماعات", "Meeting hours"), n: r.hours, icon: Clock, tone: "bg-saffron-soft text-saffron-ink" },
  ];
  return (
    <>
      <PageTitle
        title={t("تقرير الفترة", "Period report")} note={t("من الاجتماعات المعتمدة والمؤرشفة فقط.", "From approved and archived meetings only.")}
        action={<Button variant="outline" className="no-print" onClick={() => window.print()}><Printer size={18} />{t("طباعة أو حفظ PDF", "Print or save as PDF")}</Button>}
      />
      <div className="no-print mb-5 grid max-w-md grid-cols-2 gap-3">
        <Field label={t("من", "From")}><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={t("إلى", "To")}><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      <div className="print-only"><Logo className="mb-3 h-28 w-auto" /></div>
      <p className="print-only mb-4">{fmtDate(from, lang)} – {fmtDate(to, lang)}</p>
      <Totals items={totals} />
      {!r.held.length ? <Empty>{t("لا توجد اجتماعات مؤرشفة في هذه الفترة. غيّر التاريخين.", "No archived meetings in this period. Change the dates.")}</Empty> : (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start print:block print:space-y-5">
          <Panel title={t("توصيات متأخرة", "Overdue recommendations")} note={String(r.recs.overdue.length)}>
            {!r.recs.overdue.length && <p className="text-muted">{t("لا توجد توصيات متأخرة.", "Nothing is overdue.")}</p>}
            <ul className="divide-y divide-line">
              {r.recs.overdue.map(({ meeting, rec }) => {
                const owner = person(meeting, rec.ownerId);
                return <li key={rec.id} className="keep py-3 first:pt-0 last:pb-0"><b>{tv(rec.text)}</b><p className="text-sm text-muted">{owner && `${tv(owner.name)} · `}{t("حتى", "Due")} {fmtDate(rec.due, lang, "short")}</p></li>;
              })}
            </ul>
          </Panel>
          <Panel title={t("موضوعات مؤجلة", "Postponed topics")} note={t("موضوعات لم تكتمل، ولم تُدرج في اجتماع بعدها.", "Unfinished topics that are not on a later agenda.")}>
            {!r.postponed.length && <p className="text-muted">{t("لا توجد موضوعات مؤجلة.", "No postponed topics.")}</p>}
            <ul className="divide-y divide-line">
              {r.postponed.map(({ meeting, item, times }) => (
                <li key={item.id} className="keep py-3 first:pt-0 last:pb-0"><b>{tv(item.title)}</b><p className="text-sm text-muted"><Link className="text-indigo underline" href={`/meetings/${meeting.id}`}>{tv(meeting.title)}</Link> · {t(`مرات التأجيل: ${times}`, `Times postponed: ${times}`)}</p></li>
              ))}
            </ul>
          </Panel>
          <Panel className="lg:col-span-2" title={t("الحضور لكل مشارك", "Attendance by person")} note={t("الأقل حضوراً أولاً.", "Lowest attendance first.")}>
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {r.people.map((p) => (
                <li key={p.id} className="keep border-b border-line py-3">
                  <div className="flex items-center justify-between gap-3"><span className="min-w-0 break-words font-semibold">{tv(p.name)}</span><span className="shrink-0 text-sm text-muted">{t(`${p.came} من ${p.invited}`, `${p.came} of ${p.invited}`)}</span></div>
                  <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-palm" style={{ width: `${(p.came / p.invited) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </>
  );
}
function WritersOnly() {
  const { t } = useLang();
  return <Empty action={<LinkButton href="/follow-up">{t("المتابعة", "Follow-up")}</LinkButton>}>{t("التقرير للمدير ومسؤول الموقع فقط.", "The report is for managers and site admins only.")}</Empty>;
}
export const ReportScreen = () => <WithData>{(data) => (data.me.canWrite ? <Report data={data} /> : <WritersOnly />)}</WithData>;
