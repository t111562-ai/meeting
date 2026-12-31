"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import type { Label } from "@/lib/labels";
import { useData } from "@/lib/store";
import { byDate, phase } from "@/lib/meeting";
import { NotLinked } from "../layout/NotLinked";
import { WithData } from "../layout/WithData";
import { MeetingCard } from "../meeting/MeetingCard";
import { MonthView } from "../meeting/MonthView";
import { Choice } from "../ui/Fields";
import { LinkButton } from "../ui/Button";
import { Empty, PageTitle } from "../ui/Panel";

type View = "list" | "month";
const views: Record<View, Label> = { list: { ar: "قائمة", en: "List", tone: "brand" }, month: { ar: "الشهر", en: "Month", tone: "brand" } };

export function MeetingsScreen() {
  const { t } = useLang();
  const [mine, setMine] = useState(false);
  const [view, setView] = useState<View>("list");
  const canWrite = !!useData()?.me.canWrite;
  const add = canWrite && <LinkButton href="/meetings/new"><Plus size={18} />{t("اجتماع جديد", "New meeting")}</LinkButton>;
  return (
    <WithData>
      {(data) => {
        const shown = data.meetings.filter((m) => !mine || m.participants.some((p) => p.id === data.me.personId));
        const open = shown.filter((m) => !m.archivedAt).sort(byDate);
        const groups = [
          { title: t("بانتظار الاعتماد", "Waiting for approval"), list: open.filter((m) => m.reviewAt) },
          { title: t("بانتظار المحضر", "Minutes needed"), list: open.filter((m) => !m.reviewAt && phase(m) === "awaiting") },
          { title: t("اليوم", "Today"), list: open.filter((m) => !m.reviewAt && phase(m) === "today") },
          { title: t("قادمة", "Upcoming"), list: open.filter((m) => phase(m) === "upcoming") },
        ].filter((g) => g.list.length);
        return (
          <>
            <PageTitle title={t("الاجتماعات", "Meetings")} note={!canWrite ? t("الاجتماعات التي اسمك فيها.", "The meetings you are named in.") : view === "list" ? t("كل اجتماع لم يُؤرشف بعد.", "Every meeting that is not archived yet.") : t("الاجتماعات، ومنها المؤرشفة، والقاعات المشغولة.", "Meetings, archived ones too, and the rooms in use.")} action={add} />
            <NotLinked me={data.me} />
            <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              <Choice name={t("طريقة العرض", "View")} value={view} labels={views} onChange={setView} />
              {canWrite && data.me.personId && <label className="flex min-h-11 w-fit items-center gap-2 font-semibold"><input type="checkbox" className="size-5 accent-brand" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t("اجتماعاتي فقط", "My meetings only")}</label>}
            </div>
            {view === "month" && <MonthView meetings={shown} bookings={mine ? [] : data.bookings} />}
            {view === "list" && !groups.length && <Empty action={add}>{t("لا توجد اجتماعات مفتوحة.", "No open meetings.")}</Empty>}
            {view === "list" && groups.map((g) => (
              <section key={g.title} className="mb-8">
                <h2 className="mb-3 font-display text-xl font-semibold">{g.title}</h2>
                <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{g.list.map((m) => <li key={m.id} className="min-w-0"><MeetingCard meeting={m} /></li>)}</ul>
              </section>
            ))}
          </>
        );
      }}
    </WithData>
  );
}
