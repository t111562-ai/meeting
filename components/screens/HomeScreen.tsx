"use client";

import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { daysUntil, fmtRelative } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { attended, byDate, isOverdue, noticeState, openTopics, phase, thread } from "@/lib/meeting";
import { useStatus } from "@/lib/store";
import type { Data } from "@/lib/types";
import { WithData } from "../layout/WithData";
import { StartPanel } from "./StartPanel";
import { MeetingCard } from "../meeting/MeetingCard";
import { MeetingFacts } from "../meeting/MeetingFacts";
import { PrayerTimes } from "../meeting/PrayerTimes";
import { LinkButton } from "../ui/Button";
import { Empty, PageTitle, Panel } from "../ui/Panel";
import { Weave } from "../ui/Weave";

function useTasks(data: Data) {
  const { t, tv } = useLang();
  const tasks: { key: string; href: string; tone: string; title: string; note: string }[] = [];
  const meId = data.me.personId;
  const open = data.meetings.filter((x) => !x.archivedAt).sort(byDate);
  for (const m of meId ? open : []) {
    const me = m.participants.find((p) => p.id === meId);
    if (!me) continue;
    const note = tv(m.title);
    const left = daysUntil(m.date);
    const papers = m.docs.filter((d) => d.ownerId === meId && !d.ready).length;
    if (left >= 0 && me.rsvp === "pending") tasks.push({ key: `${m.id}r`, href: `/meetings/${m.id}`, tone: "bg-saffron", title: t("أكّد حضورك أو اعتذر", "Say whether you will attend"), note });
    if (!me.signature && (attended(me) || (left === 0 && !me.presence))) tasks.push({ key: `${m.id}s`, href: `/meetings/${m.id}`, tone: "bg-madder", title: t("وقّع حضورك", "Sign your attendance"), note });
    if (left >= 0 && papers) tasks.push({ key: `${m.id}p`, href: `/meetings/${m.id}`, tone: "bg-indigo", title: t(`مستندات مطلوبة منك: ${papers}`, `Documents you need to prepare: ${papers}`), note });
  }
  for (const m of open.filter((x) => x.canManage)) {
    const note = tv(m.title);
    const left = daysUntil(m.date);
    const waiting = m.participants.filter((p) => noticeState(m, p) !== "sent").length;
    const papers = m.docs.filter((d) => d.required && !d.ready).length;
    if (phase(m) === "awaiting") tasks.push({ key: `${m.id}m`, href: `/meetings/${m.id}?tab=minutes`, tone: "bg-madder", title: t("المحضر بانتظار الاعتماد", "Minutes need approval"), note });
    if (left >= 0 && waiting) tasks.push({ key: `${m.id}i`, href: `/meetings/${m.id}?tab=invite`, tone: "bg-saffron", title: t(`مدعوون لم يصلهم آخر إشعار: ${waiting}`, `Invitees without the latest notice: ${waiting}`), note });
    if (left >= 0 && left <= 7 && papers) tasks.push({ key: `${m.id}d`, href: `/meetings/${m.id}?tab=prepare`, tone: "bg-indigo", title: t(`مستندات إلزامية غير جاهزة: ${papers}`, `Required documents not ready: ${papers}`), note });
  }
  for (const m of data.meetings.filter((x) => x.archivedAt)) {
    for (const r of m.recs.filter((x) => isOverdue(x) && (m.canManage || (meId && x.ownerId === meId)))) tasks.push({ key: r.id, href: "/follow-up", tone: "bg-madder", title: t("توصية تجاوزت موعدها", "Recommendation overdue"), note: tv(r.text) });
  }
  return tasks;
}

function Home({ data }: { data: Data }) {
  const { t, tv, lang } = useLang();
  const { requests } = useStatus();
  const tasks = useTasks(data);
  if (requests) tasks.unshift({ key: "accounts", href: "/profile", tone: "bg-palm", title: t(`حسابات بانتظار موافقتك: ${requests}`, `Accounts waiting for your approval: ${requests}`), note: t("حسابات الموقع", "Site accounts") });
  const open = data.meetings.filter((m) => !m.archivedAt).sort(byDate);
  const [next, ...later] = open.filter((m) => daysUntil(m.date) >= 0);
  const archived = data.meetings.filter((m) => m.archivedAt);
  const Arrow = lang === "ar" ? ArrowLeft : ArrowRight;
  const totals = [
    { href: "/meetings", n: open.length, text: t("اجتماعات مفتوحة", "Open meetings"), color: "text-indigo" },
    { href: "/follow-up", n: archived.flatMap((m) => m.recs).filter((r) => r.status !== "done").length, text: t("توصيات قيد المتابعة", "Recommendations to follow"), color: "text-brand" },
    { href: "/follow-up?view=topics", n: openTopics(data).length, text: t("موضوعات للاستكمال", "Topics to continue"), color: "text-saffron-ink" },
    { href: "/archive", n: archived.length, text: t("اجتماعات مؤرشفة", "Archived meetings"), color: "text-palm" },
  ];
  return (
    <>
      <PageTitle title={t("اجتماعاتك", "Your meetings")} action={<LinkButton href="/meetings/new"><Plus size={18} />{t("اجتماع جديد", "New meeting")}</LinkButton>} />
      {!data.meetings.length && data.me.isAdmin && <StartPanel data={data} />}
      {next ? (
        <section className="mb-6 overflow-hidden rounded-xl border border-line bg-surface">
          <Weave agenda={next.agenda} className="h-14 sm:h-20" />
          <div className="p-4 sm:p-8">
            <p className="font-semibold text-gold-ink">{t("الاجتماع التالي", "Next meeting")} · {fmtRelative(next.date, lang)}</p>
            <h2 className="mb-5 font-display text-3xl font-bold sm:text-4xl">{tv(next.title)}</h2>
            <MeetingFacts meeting={next} />
            <PrayerTimes meeting={next} />
            <ol className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {next.agenda.map((a, i) => <li key={a.id} className="flex items-center gap-2"><span aria-hidden className={`size-3 ${thread(i)}`} />{tv(a.title)}</li>)}
            </ol>
            <LinkButton href={`/meetings/${next.id}`} className="mt-6">{t("فتح الاجتماع", "Open meeting")}<Arrow size={18} /></LinkButton>
          </div>
        </section>
      ) : (
        <div className="mb-6"><Empty action={<LinkButton href="/meetings/new">{t("إنشاء اجتماع", "Create a meeting")}</LinkButton>}>{t("لا توجد اجتماعات قادمة.", "No upcoming meetings.")}</Empty></div>
      )}
      <ul className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        {totals.map((x) => (
          <li key={x.text} className="bg-surface"><Link href={x.href} className="flex h-full flex-col gap-1 p-3 hover:bg-ground sm:flex-row sm:items-center sm:gap-3 sm:p-4 focus-visible:-outline-offset-2"><span className={`font-display text-4xl font-bold ${x.color}`}>{x.n}</span><span className="text-sm font-semibold leading-snug">{x.text}</span></Link></li>
        ))}
      </ul>
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <Panel title={t("يحتاج إجراء منك", "Needs your action")}>
          {!tasks.length && <p className="text-muted">{t("لا شيء معلّق.", "Nothing is waiting.")}</p>}
          <ul className="grid gap-2">
            {tasks.slice(0, 6).map((x) => (
              <li key={x.key}><Link href={x.href} className="flex overflow-hidden rounded-lg bg-ground hover:bg-stone-soft"><span aria-hidden className={`w-2 shrink-0 ${x.tone}`} /><span className="min-w-0 p-3"><b className="block">{x.title}</b><span className="text-sm text-muted">{x.note}</span></span></Link></li>
            ))}
          </ul>
        </Panel>
        <div className="grid gap-4">
          <h2 className="font-display text-xl font-semibold">{t("بعد ذلك", "After that")}</h2>
          {later.length ? later.slice(0, 3).map((m) => <MeetingCard key={m.id} meeting={m} />) : <p className="text-muted">{t("لا توجد اجتماعات أخرى.", "No other meetings.")}</p>}
        </div>
      </div>
    </>
  );
}

export const HomeScreen = () => <WithData>{(data) => <Home data={data} />}</WithData>;
