"use client";

import { CalendarDays, Clock, MapPin } from "lucide-react";
import Link from "next/link";
import { fmtDate, fmtTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { typeLabels } from "@/lib/labels";
import { attended, noticeState, statusLabel } from "@/lib/meeting";
import { place } from "@/lib/message";
import type { Meeting } from "@/lib/types";
import { WithData } from "../layout/WithData";
import { ApprovalList, MyApproval } from "../meeting/Approval";
import { AttendanceTab } from "../meeting/AttendanceTab";
import { AttendanceSheet } from "../meeting/AttendanceSheet";
import { Comments } from "../meeting/Comments";
import { InviteTab } from "../meeting/InviteTab";
import { MinutesTab } from "../meeting/MinutesTab";
import { PrepareTab } from "../meeting/PrepareTab";
import { PrivateMark } from "../meeting/Privacy";
import { MyPart } from "../meeting/MyPart";
import { MinutesDocument, RecordView } from "../meeting/RecordView";
import { Badge } from "../ui/Badge";
import { LinkButton } from "../ui/Button";
import { Empty, Panel } from "../ui/Panel";
import { AgendaBar } from "../ui/AgendaBar";
import { cx } from "../ui/cx";

function Tabs({ meeting: m, tab }: { meeting: Meeting; tab: string }) {
  const { t } = useLang();
  const n = m.participants.length;
  const count = (v: number, all = n) => (all ? `${v}/${all}` : "");
  const tabs = [
    { key: "prepare", text: t("التحضير", "Prepare"), count: count(m.docs.filter((d) => d.ready).length, m.docs.length) },
    { key: "invite", text: t("الدعوات", "Invitations"), count: count(m.participants.filter((p) => noticeState(m, p) === "sent").length) },
    { key: "attendance", text: t("الحضور", "Attendance"), count: count(m.participants.filter(attended).length) },
    { key: "minutes", text: t("المحضر", "Minutes"), count: count(m.agenda.filter((a) => a.outcome).length, m.agenda.length) },
  ].filter((x) => m.canManage || x.key !== "invite");
  return (
    <nav aria-label={t("مراحل الاجتماع", "Meeting stages")} className="no-print mb-5 grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-surface p-1.5 shadow-card">
      {tabs.map((x) => (
        <Link
          key={x.key} href={`/meetings/${m.id}?tab=${x.key}`} scroll={false} aria-current={tab === x.key ? "page" : undefined}
          className={cx("flex min-h-12 flex-col items-center justify-center rounded-xl px-1 text-center text-sm font-semibold transition-colors sm:flex-row sm:gap-2 sm:text-base", tab === x.key ? "bg-brand text-white" : "text-muted hover:bg-ground hover:text-ink")}
        >
          {x.text}{x.count && <bdi dir="ltr" className="text-xs">{x.count}</bdi>}
        </Link>
      ))}
    </nav>
  );
}

export function MeetingScreen({ id, tab }: { id: string; tab: string }) {
  const { t, tv, lang } = useLang();
  return (
    <WithData>
      {(data) => {
        const m = data.meetings.find((x) => x.id === id);
        if (!m) return <Empty action={<LinkButton href="/meetings">{t("كل الاجتماعات", "All meetings")}</LinkButton>}>{t("هذا الاجتماع غير موجود، أو ليس اسمك فيه.", "This meeting does not exist, or you are not named in it.")}</Empty>;
        if (m.archivedAt) return <RecordView meeting={m} />;
        const active = ["prepare", ...(m.canManage ? ["invite"] : []), "attendance", "minutes"].includes(tab) ? tab : "prepare";
        return (
          <>
            <header className="no-print lattice on-dark mb-5 rounded-2xl bg-brand-deep p-5 shadow-card sm:p-8">
              <div className="flex flex-wrap items-center gap-2"><Badge label={statusLabel(m)} /><Badge label={typeLabels[m.type]} />{m.isPrivate && <PrivateMark />}<bdi className="text-sm text-muted">{m.ref}</bdi></div>
              <h1 className="mt-3 font-display text-2xl font-bold sm:text-4xl">{tv(m.title)}</h1>
              <p className="mt-1 max-w-[65ch] text-muted">{tv(m.purpose)}</p>
              <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 font-semibold">
                <span className="flex items-center gap-2"><CalendarDays size={18} aria-hidden className="shrink-0 text-accent" />{fmtDate(m.date, lang)}</span>
                <span className="flex items-center gap-2"><Clock size={18} aria-hidden className="shrink-0 text-accent" />{fmtTime(m.time, lang)}</span>
                <span className="flex items-center gap-2"><MapPin size={18} aria-hidden className="shrink-0 text-accent" />{place(m, lang)}</span>
              </p>
              <AgendaBar agenda={m.agenda} className="mt-5 h-2" />
            </header>
            <MyPart meeting={m} tab={active} />
            <Tabs meeting={m} tab={active} />
            {active === "prepare" && <PrepareTab meeting={m} />}
            {active === "invite" && <InviteTab meeting={m} />}
            {active === "attendance" && (m.canManage ? <AttendanceTab meeting={m} /> : <Panel title={t("كشف الحضور والتوقيعات", "Attendance and signatures")}><AttendanceSheet meeting={m} /></Panel>)}
            {active === "minutes" && (m.canManage ? <MinutesTab meeting={m} /> : (
              <div className="grid grid-cols-1 gap-5">
                {!m.reviewAt && <p className="rounded-xl bg-saffron-soft p-4 text-saffron-ink">{t("المحضر مسودة تُكتب الآن. يصلك إشعار عندما يجهز لاعتمادك.", "These minutes are still being written. You are notified when they are ready for your approval.")}</p>}
                <MyApproval meeting={m} />
                <MinutesDocument meeting={m} />
                {m.reviewAt && <ApprovalList meeting={m} />}
                <Comments meeting={m} />
              </div>
            ))}
          </>
        );
      }}
    </WithData>
  );
}
