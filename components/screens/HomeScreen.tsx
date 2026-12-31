"use client";

import { Archive, ArrowLeft, ArrowRight, CalendarDays, CircleAlert, CircleCheck, FileCheck, FileText, ListChecks, MailQuestion, MessageSquare, PenLine, Plus, RotateCw, Send, UserCheck, Vote, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { daysUntil, fmtDate, fmtRelative, today } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { approvalOf, approvers, attended, ballotItems, byDate, isOverdue, isVoter, minutesSigned, noticeState, openTopics, phase, quorum, thread } from "@/lib/meeting";
import { useStatus } from "@/lib/store";
import type { Data } from "@/lib/types";
import { NotLinked } from "../layout/NotLinked";
import { WithData } from "../layout/WithData";
import { StartPanel } from "./StartPanel";
import { MeetingCard } from "../meeting/MeetingCard";
import { MeetingFacts } from "../meeting/MeetingFacts";
import { PrivateMark } from "../meeting/Privacy";
import { PrayerTimes } from "../meeting/PrayerTimes";
import { UnsignRequests } from "../meeting/Unsign";
import { LinkButton } from "../ui/Button";
import { Empty, PageTitle, Panel } from "../ui/Panel";
import { AgendaBar } from "../ui/AgendaBar";
import { Totals } from "../ui/Totals";

function useTasks(data: Data) {
  const { t, tv } = useLang();
  const tasks: { key: string; href: string; tone: string; icon: LucideIcon; title: string; note: string }[] = [];
  const meId = data.me.personId;
  const open = data.meetings.filter((x) => !x.archivedAt).sort(byDate);
  for (const m of meId ? open : []) {
    const me = m.participants.find((p) => p.id === meId);
    if (!me) continue;
    const note = tv(m.title);
    const left = daysUntil(m.date);
    const papers = m.docs.filter((d) => d.ownerId === meId && !d.ready).length;
    if (m.reviewAt && approvers(m).some((p) => p.id === meId) && approvalOf(m, me).state === "waiting") tasks.push({ key: `${m.id}a`, href: `/meetings/${m.id}?tab=minutes`, icon: FileCheck, tone: "bg-gold-soft text-gold-ink", title: t("اعتمد المحضر أو اطلب تعديله", "Approve the minutes or ask for changes"), note });
    if (left >= 0 && me.rsvp === "pending") tasks.push({ key: `${m.id}r`, href: `/meetings/${m.id}`, icon: MailQuestion, tone: "bg-saffron-soft text-saffron-ink", title: t("أكّد حضورك أو اعتذر", "Say whether you will attend"), note });
    if (!me.signature && (attended(me) || (left === 0 && !me.presence))) tasks.push({ key: `${m.id}s`, href: `/meetings/${m.id}`, icon: PenLine, tone: "bg-madder-soft text-madder", title: t("وقّع حضورك", "Sign your attendance"), note });
    const votes = !minutesSigned(m) && isVoter(me) && attended(me) && quorum(m).met ? ballotItems(m).filter((d) => !d.votes?.some((v) => v.personId === meId)).length : 0;
    if (votes) tasks.push({ key: `${m.id}v`, href: `/meetings/${m.id}`, icon: Vote, tone: "bg-indigo-soft text-indigo", title: t(`قرارات تنتظر صوتك: ${votes}`, `Decisions waiting for your vote: ${votes}`), note });
    if (left >= 0 && papers) tasks.push({ key: `${m.id}p`, href: `/meetings/${m.id}`, icon: FileText, tone: "bg-indigo-soft text-indigo", title: t(`مستندات مطلوبة منك: ${papers}`, `Documents you need to prepare: ${papers}`), note });
  }
  for (const m of open.filter((x) => x.canManage)) {
    const note = tv(m.title);
    const left = daysUntil(m.date);
    const waiting = m.participants.filter((p) => noticeState(m, p) !== "sent").length;
    const papers = m.docs.filter((d) => d.required && !d.ready).length;
    const remarks = m.comments?.filter((c) => c.state === "open").length ?? 0;
    if (remarks) tasks.push({ key: `${m.id}c`, href: `/meetings/${m.id}?tab=minutes`, icon: MessageSquare, tone: "bg-saffron-soft text-saffron-ink", title: t(`ملاحظات على المحضر تنتظر الرد: ${remarks}`, `Comments on the minutes to answer: ${remarks}`), note });
    if (!m.reviewAt && phase(m) === "awaiting") tasks.push({ key: `${m.id}m`, href: `/meetings/${m.id}?tab=minutes`, icon: PenLine, tone: "bg-madder-soft text-madder", title: t("أكمل المحضر وأرسله للاعتماد", "Finish the minutes and send them for approval"), note });
    if (m.chairSignature && m.secretarySignature) tasks.push({ key: `${m.id}k`, href: `/meetings/${m.id}?tab=minutes`, icon: Archive, tone: "bg-palm-soft text-palm", title: t("المحضر موقّع، بقيت الأرشفة", "Minutes are signed and ready to archive"), note });
    if (left >= 0 && waiting) tasks.push({ key: `${m.id}i`, href: `/meetings/${m.id}?tab=invite`, icon: Send, tone: "bg-saffron-soft text-saffron-ink", title: t(`مدعوون لم يصلهم آخر إشعار: ${waiting}`, `Invitees without the latest notice: ${waiting}`), note });
    if (left >= 0 && left <= 7 && papers) tasks.push({ key: `${m.id}d`, href: `/meetings/${m.id}?tab=prepare`, icon: FileText, tone: "bg-indigo-soft text-indigo", title: t(`مستندات إلزامية غير جاهزة: ${papers}`, `Required documents not ready: ${papers}`), note });
  }
  for (const m of data.meetings.filter((x) => x.archivedAt)) {
    for (const r of m.recs.filter((x) => isOverdue(x) && (m.canManage || (meId && x.ownerId === meId)))) tasks.push({ key: r.id, href: "/follow-up", icon: CircleAlert, tone: "bg-madder-soft text-madder", title: t("توصية تجاوزت موعدها", "Recommendation overdue"), note: tv(r.text) });
  }
  return tasks;
}

function Home({ data }: { data: Data }) {
  const { t, tv, lang } = useLang();
  const { requests } = useStatus();
  const tasks = useTasks(data);
  if (requests) tasks.unshift({ key: "accounts", href: "/profile", icon: UserCheck, tone: "bg-palm-soft text-palm", title: t(`حسابات بانتظار موافقتك: ${requests}`, `Accounts waiting for your approval: ${requests}`), note: t("حسابات الموقع", "Site accounts") });
  const open = data.meetings.filter((m) => !m.archivedAt).sort(byDate);
  const [next, ...later] = open.filter((m) => daysUntil(m.date) >= 0);
  const archived = data.meetings.filter((m) => m.archivedAt);
  const Arrow = lang === "ar" ? ArrowLeft : ArrowRight;
  const totals = [
    { href: "/meetings", n: open.length, text: t("اجتماعات مفتوحة", "Open meetings"), icon: CalendarDays, tone: "bg-indigo-soft text-indigo" },
    { href: "/follow-up", n: archived.flatMap((m) => m.recs).filter((r) => r.status !== "done").length, text: t("توصيات قيد المتابعة", "Recommendations to follow"), icon: ListChecks, tone: "bg-gold-soft text-gold-ink" },
    { href: "/follow-up?view=topics", n: openTopics(data).length, text: t("موضوعات للاستكمال", "Topics to continue"), icon: RotateCw, tone: "bg-saffron-soft text-saffron-ink" },
    { href: "/archive", n: archived.length, text: t("اجتماعات مؤرشفة", "Archived meetings"), icon: Archive, tone: "bg-palm-soft text-palm" },
  ];
  return (
    <>
      <PageTitle title={t("اجتماعاتك", "Your meetings")} note={fmtDate(today(), lang)} action={data.me.canWrite && <LinkButton href="/meetings/new"><Plus size={18} />{t("اجتماع جديد", "New meeting")}</LinkButton>} />
      <NotLinked me={data.me} />
      {data.me.isAdmin && <UnsignRequests requests={data.requests} />}
      {!data.meetings.length && data.me.isAdmin && <StartPanel data={data} />}
      <div className="mb-6 grid gap-5 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        {next ? (
          <section className="lattice on-dark flex min-w-0 flex-col rounded-2xl bg-brand-deep p-5 shadow-card sm:p-8">
            <p className="flex flex-wrap items-center gap-2 font-semibold text-accent">{t("الاجتماع التالي", "Next meeting")} · {fmtRelative(next.date, lang)}{next.isPrivate && <PrivateMark />}</p>
            <h2 className="mb-6 mt-1 font-display text-3xl font-bold sm:text-4xl">{tv(next.title)}</h2>
            <MeetingFacts meeting={next} />
            <PrayerTimes meeting={next} />
            <div className="mt-6">
              <AgendaBar agenda={next.agenda} className="h-2.5" />
              <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {next.agenda.map((a, i) => <li key={a.id} className="flex items-center gap-2"><span aria-hidden className={`size-2.5 shrink-0 rounded-full ${thread(i)}`} />{tv(a.title)}</li>)}
              </ol>
            </div>
            <div className="mt-auto pt-6"><LinkButton variant="gold" href={`/meetings/${next.id}`}>{t("فتح الاجتماع", "Open meeting")}<Arrow size={18} /></LinkButton></div>
          </section>
        ) : (
          <Empty action={data.me.canWrite && <LinkButton href="/meetings/new">{t("إنشاء اجتماع", "Create a meeting")}</LinkButton>}>{t("لا توجد اجتماعات قادمة.", "No upcoming meetings.")}</Empty>
        )}
        <Panel title={t("يحتاج إجراء منك", "Needs your action")} note={tasks.length > 6 ? t(`أهم 6 من ${tasks.length}`, `First 6 of ${tasks.length}`) : undefined}>
          {!tasks.length && <p className="flex items-center gap-2 text-muted"><CircleCheck size={20} aria-hidden className="shrink-0 text-palm" />{t("لا شيء معلّق.", "Nothing is waiting.")}</p>}
          <ul className="-mx-2 grid gap-1">
            {tasks.slice(0, 6).map(({ icon: Icon, ...x }) => (
              <li key={x.key}><Link href={x.href} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-ground"><span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl ${x.tone}`}><Icon size={20} /></span><span className="min-w-0 flex-1"><b className="block leading-snug">{x.title}</b><span className="line-clamp-2 text-sm text-muted">{x.note}</span></span></Link></li>
            ))}
          </ul>
        </Panel>
      </div>
      <Totals items={totals} />
      <h2 className="mb-3 font-display text-xl font-semibold">{t("بعد ذلك", "After that")}</h2>
      {later.length ? <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{later.slice(0, 3).map((m) => <li key={m.id} className="min-w-0"><MeetingCard meeting={m} /></li>)}</ul> : <p className="text-muted">{t("لا توجد اجتماعات أخرى.", "No other meetings.")}</p>}
    </>
  );
}

export const HomeScreen = () => <WithData>{(data) => <Home data={data} />}</WithData>;
