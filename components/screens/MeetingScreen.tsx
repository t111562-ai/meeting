"use client";

import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { typeLabels } from "@/lib/labels";
import { attended, noticeState, phase, phaseLabels } from "@/lib/meeting";
import type { Meeting } from "@/lib/types";
import { WithData } from "../layout/WithData";
import { AttendanceTab } from "../meeting/AttendanceTab";
import { InviteTab } from "../meeting/InviteTab";
import { MinutesTab } from "../meeting/MinutesTab";
import { PrepareTab } from "../meeting/PrepareTab";
import { RecordView } from "../meeting/RecordView";
import { Badge } from "../ui/Badge";
import { LinkButton } from "../ui/Button";
import { Empty } from "../ui/Panel";
import { Weave } from "../ui/Weave";
import { cx } from "../ui/cx";

function Tabs({ meeting: m, tab }: { meeting: Meeting; tab: string }) {
  const { t } = useLang();
  const n = m.participants.length;
  const count = (v: number, all = n) => (all ? `${v}/${all}` : "");
  const tabs = [
    { key: "prepare", text: t("التحضير", "Prepare"), on: "border-indigo text-indigo", count: count(m.docs.filter((d) => d.ready).length, m.docs.length) },
    { key: "invite", text: t("الدعوات", "Invitations"), on: "border-saffron text-saffron-ink", count: count(m.participants.filter((p) => noticeState(m, p) === "sent").length) },
    { key: "attendance", text: t("الحضور", "Attendance"), on: "border-palm text-palm", count: count(m.participants.filter(attended).length) },
    { key: "minutes", text: t("المحضر", "Minutes"), on: "border-madder text-madder", count: count(m.agenda.filter((a) => a.outcome).length, m.agenda.length) },
  ];
  return (
    <nav aria-label={t("مراحل الاجتماع", "Meeting stages")} className="no-print mb-5 grid grid-cols-4 border-b border-line">
      {tabs.map((x) => (
        <Link
          key={x.key} href={`/meetings/${m.id}?tab=${x.key}`} scroll={false} aria-current={tab === x.key ? "page" : undefined}
          className={cx("flex min-h-14 flex-col items-center justify-center border-b-4 px-1 text-center text-sm font-semibold focus-visible:-outline-offset-2 sm:flex-row sm:gap-2 sm:text-base", tab === x.key ? x.on : "border-transparent text-muted hover:text-ink")}
        >
          {x.text}{x.count && <bdi dir="ltr" className="text-xs">{x.count}</bdi>}
        </Link>
      ))}
    </nav>
  );
}

export function MeetingScreen({ id, tab }: { id: string; tab: string }) {
  const { t, tv } = useLang();
  return (
    <WithData>
      {(data) => {
        const m = data.meetings.find((x) => x.id === id);
        if (!m) return <Empty action={<LinkButton href="/meetings">{t("كل الاجتماعات", "All meetings")}</LinkButton>}>{t("هذا الاجتماع غير موجود على هذا الجهاز.", "This meeting is not on this device.")}</Empty>;
        if (m.archivedAt) return <RecordView meeting={m} />;
        const active = ["prepare", "invite", "attendance", "minutes"].includes(tab) ? tab : "prepare";
        return (
          <>
            <header className="no-print mb-4">
              <Weave agenda={m.agenda} className="mb-4 h-9" />
              <div className="flex flex-wrap items-center gap-2"><Badge label={phaseLabels[phase(m)]} /><Badge label={typeLabels[m.type]} /><bdi className="text-sm text-muted">{m.ref}</bdi></div>
              <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">{tv(m.title)}</h1>
              <p className="mt-1 max-w-[65ch] text-muted">{tv(m.purpose)}</p>
            </header>
            <Tabs meeting={m} tab={active} />
            {active === "prepare" && <PrepareTab meeting={m} />}
            {active === "invite" && <InviteTab meeting={m} />}
            {active === "attendance" && <AttendanceTab meeting={m} />}
            {active === "minutes" && <MinutesTab meeting={m} />}
          </>
        );
      }}
    </WithData>
  );
}
