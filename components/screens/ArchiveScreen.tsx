"use client";

import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { typeLabels } from "@/lib/labels";
import { byDate, searchText } from "@/lib/meeting";
import type { Data } from "@/lib/types";
import { WithData } from "../layout/WithData";
import { MeetingCard } from "../meeting/MeetingCard";
import { Field, Input, Select, useOptions } from "../ui/Fields";
import { Empty, PageTitle } from "../ui/Panel";
import { Backup } from "./Backup";

function Archive({ data }: { data: Data }) {
  const { t } = useLang();
  const options = useOptions();
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [type, setType] = useState("");
  const all = data.meetings.filter((m) => m.archivedAt).sort((a, b) => byDate(b, a));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = all.filter((m) => {
    const text = searchText(m);
    return (!year || m.date.startsWith(year)) && (!type || m.type === type) && words.every((w) => text.includes(w));
  });
  const every = { value: "", text: t("الكل", "All") };
  return (
    <>
      <PageTitle title={t("الأرشيف", "Archive")} note={data.me.canWrite ? t("كل اجتماع معتمد، بحضوره وتوقيعاته ومحضره.", "Every approved meeting with its attendance, signatures and minutes.") : t("الاجتماعات المعتمدة التي اسمك فيها.", "The approved meetings you are named in.")} />
      <div className="mb-6 grid grid-cols-2 gap-3 rounded-2xl bg-surface p-4 shadow-card md:grid-cols-[1fr_10rem_12rem]">
        <Field className="col-span-2 md:col-span-1" label={t("بحث", "Search")}><Input type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("عنوان أو اسم أو توصية أو رقم", "Title, name, recommendation or number")} /></Field>
        <Field label={t("السنة", "Year")}><Select value={year} onChange={setYear} options={[every, ...[...new Set(all.map((m) => m.date.slice(0, 4)))].map((y) => ({ value: y, text: y }))]} /></Field>
        <Field label={t("النوع", "Type")}><Select value={type} onChange={setType} options={[every, ...options(typeLabels)]} /></Field>
      </div>
      <p role="status" className="mb-3 text-sm text-muted">{t(`النتائج: ${found.length}`, `Results: ${found.length}`)}</p>
      {!found.length && <Empty>{all.length ? t("لا توجد نتائج. جرّب كلمة أخرى أو غيّر السنة والنوع.", "No results. Try another word, year or type.") : t("تظهر الاجتماعات هنا بعد اعتماد محاضرها.", "Meetings appear here once their minutes are approved.")}</Empty>}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{found.map((m) => <li key={m.id} className="min-w-0"><MeetingCard meeting={m} /></li>)}</ul>
      {data.me.canWrite && <Backup data={data} />}
    </>
  );
}
export const ArchiveScreen = () => <WithData>{(data) => <Archive data={data} />}</WithData>;
