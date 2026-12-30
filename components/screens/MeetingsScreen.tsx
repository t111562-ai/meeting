"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { byDate, phase } from "@/lib/meeting";
import { WithData } from "../layout/WithData";
import { MeetingCard } from "../meeting/MeetingCard";
import { LinkButton } from "../ui/Button";
import { Empty, PageTitle } from "../ui/Panel";

export function MeetingsScreen() {
  const { t } = useLang();
  const [mine, setMine] = useState(false);
  const add = <LinkButton href="/meetings/new"><Plus size={18} />{t("اجتماع جديد", "New meeting")}</LinkButton>;
  return (
    <WithData>
      {(data) => {
        const open = data.meetings.filter((m) => !m.archivedAt && (!mine || m.participants.some((p) => p.id === data.me.personId))).sort(byDate);
        const groups = [
          { title: t("بانتظار المحضر", "Minutes needed"), list: open.filter((m) => phase(m) === "awaiting") },
          { title: t("اليوم", "Today"), list: open.filter((m) => phase(m) === "today") },
          { title: t("قادمة", "Upcoming"), list: open.filter((m) => phase(m) === "upcoming") },
        ].filter((g) => g.list.length);
        return (
          <>
            <PageTitle title={t("الاجتماعات", "Meetings")} note={t("كل اجتماع لم يُؤرشف بعد.", "Every meeting that is not archived yet.")} action={add} />
            {data.me.personId && <label className="mb-5 flex min-h-11 w-fit items-center gap-2 font-semibold"><input type="checkbox" className="size-5 accent-brand" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t("اجتماعاتي فقط", "My meetings only")}</label>}
            {!groups.length && <Empty action={add}>{t("لا توجد اجتماعات مفتوحة.", "No open meetings.")}</Empty>}
            {groups.map((g) => (
              <section key={g.title} className="mb-8">
                <h2 className="mb-3 font-display text-xl font-semibold">{g.title}</h2>
                <ul className="grid gap-4 md:grid-cols-2">{g.list.map((m) => <li key={m.id} className="min-w-0"><MeetingCard meeting={m} /></li>)}</ul>
              </section>
            ))}
          </>
        );
      }}
    </WithData>
  );
}
