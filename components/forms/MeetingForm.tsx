"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { daysUntil, fmtDate, uid } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { modeLabels, quorumLabels, typeLabels, type Label } from "@/lib/labels";
import { conflicts, copyMeeting, hiddenClash, isBlank, nextRef, openTopics, repeatDates, type Repeat } from "@/lib/meeting";
import { saveMeeting } from "@/lib/store";
import type { Data, Meeting, MeetingType, Mode, Quorum } from "@/lib/types";
import { PrayerTimes } from "../meeting/PrayerTimes";
import { Button, LinkButton } from "../ui/Button";
import { Choice, Field, Input, Select, TextBox, useOptions } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { AgendaEditor } from "./AgendaEditor";
import { DocsEditor } from "./DocsEditor";
import { ParticipantsPicker } from "./ParticipantsPicker";

const repeatLabels: Record<Repeat, Label> = {
  once: { ar: "مرة واحدة", en: "Once", tone: "indigo" },
  weekly: { ar: "كل أسبوع", en: "Every week", tone: "indigo" },
  biweekly: { ar: "كل أسبوعين", en: "Every two weeks", tone: "indigo" },
  monthly: { ar: "كل شهر", en: "Every month", tone: "indigo" },
};
const whenAndWhere = (m: Meeting) => JSON.stringify([m.date, m.time, m.duration, m.mode, m.building, m.room, m.link]);

export function MeetingForm({ data, initial }: { data: Data; initial: Meeting }) {
  const { t, tv, lang } = useLang();
  const options = useOptions();
  const router = useRouter();
  const [m, setM] = useState(initial);
  const [tried, setTried] = useState(false);
  const [every, setEvery] = useState<Repeat>("once");
  const [times, setTimes] = useState(4);
  const set = (patch: Partial<Meeting>) => setM((old) => ({ ...old, ...patch }));
  const isNew = !initial.id;
  const onSite = m.mode !== "online";
  const badLink = (v: string) => !!v && !/^https?:\/\//i.test(v);

  const errors = {
    title: isBlank(m.title) && t("اكتب عنوان الاجتماع", "Enter a meeting title"),
    date: (!m.date && t("حدد التاريخ", "Choose a date")) || (isNew && daysUntil(m.date) < 0 && t("اختر تاريخاً اليوم أو بعده", "Choose today or a later date")),
    time: !m.time && t("حدد الوقت", "Choose a time"),
    duration: !(m.duration >= 5 && m.duration <= 720) && t("المدة بين 5 و720 دقيقة", "Enter 5 to 720 minutes"),
    building: onSite && isBlank(m.building) && t("اكتب المكان", "Enter the location"),
    room: onSite && isBlank(m.room) && t("اكتب اسم القاعة", "Enter the room"),
    link: m.mode !== "inPerson" && (!m.link || badLink(m.link)) && t("أدخل رابطاً يبدأ بـ https://", "Enter a link starting with https://"),
    times: isNew && every !== "once" && !(times >= 2 && times <= 24) && t("عدد الاجتماعات بين 2 و24", "Enter 2 to 24 meetings"),
    people: !(["chair", "secretary"] as const).every((r) => m.participants.some((p) => p.role === r)) && t("اختر رئيساً ومقرراً للاجتماع", "Choose a chair and a secretary"),
    agenda: m.agenda.some((a) => isBlank(a.title) || a.minutes < 1) && t("أكمل المحاور", "Complete the agenda"),
    docs: m.docs.some((d) => isBlank(d.title) || badLink(d.link)) && t("أكمل المستندات", "Complete the documents"),
  };
  const show = (k: keyof typeof errors) => tried && errors[k];
  const problems = Object.values(errors).filter(Boolean) as string[];
  const dates = isNew && m.date && !errors.times ? repeatDates(m.date, every, times) : [m.date];
  const clashes = m.date && m.time ? dates.flatMap((date) => conflicts({ ...m, date }, data.meetings)) : [];

  const hidden = !!m.time && dates.some((date) => date && hiddenClash({ ...m, date }, data.bookings));

  const save = () => {
    setTried(true);
    if (problems.length) return;
    const saved: Meeting = {
      ...m,
      id: m.id || uid(),
      ref: m.ref || nextRef(data.meetings, m.date),
      rev: !isNew && whenAndWhere(m) !== whenAndWhere(initial) ? m.rev + 1 : m.rev,
    };
    saveMeeting(saved);
    const all = [...data.meetings, saved];
    for (const date of dates.slice(1)) {
      const next: Meeting = { ...copyMeeting(saved), id: uid(), date, ref: nextRef(all, date) };
      all.push(next);
      saveMeeting(next);
    }
    router.push(dates.length > 1 ? "/meetings" : `/meetings/${saved.id}?tab=${isNew ? "invite" : "prepare"}`);
  };

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-5">
      <Panel title={t("بيانات الاجتماع", "Meeting details")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field className="sm:col-span-2" label={t("عنوان الاجتماع", "Meeting title")} error={show("title")}><TextBox value={m.title} onChange={(title) => set({ title })} /></Field>
          <Field label={t("نوع الاجتماع", "Meeting type")}><Select value={m.type} onChange={(v) => set({ type: v as MeetingType })} options={options(typeLabels)} /></Field>
          <Field className="sm:col-span-2 lg:col-span-3" label={t("الهدف من الاجتماع", "Purpose")}><TextBox rows={2} value={m.purpose} onChange={(purpose) => set({ purpose })} /></Field>
          <Field label={t("التاريخ", "Date")} error={show("date")}><Input type="date" value={m.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label={t("التوقيت", "Start time")} error={show("time")}><Input type="time" value={m.time} onChange={(e) => set({ time: e.target.value })} /></Field>
          <Field label={t("المدة (دقيقة)", "Duration (min)")} error={show("duration")}><Input type="number" min={5} max={720} step={5} value={m.duration || ""} onChange={(e) => set({ duration: Math.round(Number(e.target.value)) })} /></Field>
        </div>
        <div className="my-4">
          <p className="mb-1 text-sm font-semibold">{t("طريقة الحضور", "How people attend")}</p>
          <Choice<Mode> name={t("طريقة الحضور", "How people attend")} value={m.mode} onChange={(mode) => set({ mode })} labels={{ inPerson: { ...modeLabels.inPerson, tone: "indigo" }, online: { ...modeLabels.online, tone: "indigo" }, hybrid: { ...modeLabels.hybrid, tone: "indigo" } }} />
        </div>
        <div className="mb-4">
          <p className="mb-1 text-sm font-semibold">{t("النصاب المطلوب من الأعضاء", "Members needed for a quorum")}</p>
          <Choice<Quorum> name={t("النصاب", "Quorum")} value={m.quorum} onChange={(quorum) => set({ quorum })} labels={quorumLabels} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {onSite && <Field label={t("المكان", "Location")} error={show("building")}><TextBox value={m.building} onChange={(building) => set({ building })} /></Field>}
          {onSite && <Field label={t("القاعة", "Room")} error={show("room")}><TextBox value={m.room} onChange={(room) => set({ room })} /></Field>}
          {m.mode !== "inPerson" && <Field label={t("رابط الحضور عن بُعد", "Online link")} error={show("link")}><Input type="url" dir="ltr" value={m.link} onChange={(e) => set({ link: e.target.value })} /></Field>}
        </div>
        {isNew && (
          <div className="mt-4">
            <p className="mb-1 text-sm font-semibold">{t("تكرار الاجتماع", "Repeat")}</p>
            <Choice<Repeat> name={t("تكرار الاجتماع", "Repeat")} value={every} onChange={setEvery} labels={repeatLabels} />
            {every !== "once" && (
              <div className="mt-3 grid gap-3 sm:grid-cols-[12rem_1fr]">
                <Field label={t("عدد الاجتماعات", "Number of meetings")} error={show("times")}><Input type="number" min={2} max={24} value={times || ""} onChange={(e) => setTimes(Math.round(Number(e.target.value)))} /></Field>
                {dates.length > 1 && m.date && <p className="self-end text-sm text-muted">{t("المواعيد", "Dates")}: {dates.map((x) => fmtDate(x, lang, "short")).join(t("، ", ", "))}</p>}
              </div>
            )}
          </div>
        )}
        {isNew && (
          <label className="mt-4 flex gap-3 rounded-xl border border-line p-4">
            <input type="checkbox" className="mt-1 size-5 shrink-0 accent-brand" checked={m.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} />
            <span><b className="flex items-center gap-2"><Lock size={16} aria-hidden />{t("اجتماع سري", "Private meeting")}</b><span className="text-sm text-muted">{t("تراه أنت والمشاركون فقط، ولا يراه حتى مسؤول الموقع. يحتاج كل مشارك حساباً مربوطاً باسمه.", "Only you and the participants see it, not even site admins. Each participant needs an account linked to their name.")}</span></span>
          </label>
        )}
        <PrayerTimes meeting={m} />
        {hidden && <p role="status" className="mt-4 rounded-xl bg-saffron-soft p-3 text-sm text-saffron-ink">{t("القاعة محجوزة في هذا الوقت لاجتماع سري.", "The room is taken at this time by a private meeting.")}</p>}
        {clashes.map((c) => (
          <p key={`${c.meeting.id}`} role="status" className="mt-4 rounded-lg bg-saffron-soft p-3 text-sm text-saffron-ink">
            <b>{t("تعارض مع", "Overlaps with")} {tv(c.meeting.title)}.</b>{" "}
            {c.room && t("القاعة محجوزة في الوقت نفسه. ", "The room is booked at that time. ")}
            {c.people.length > 0 && `${t("مشاركون لديهم ارتباط", "Participants already busy")}: ${c.people.map((p) => tv(p.name)).join(t("، ", ", "))}`}
          </p>
        ))}
      </Panel>
      <ParticipantsPicker people={data.people} value={m.participants} original={initial.participants} onChange={(participants) => set({ participants })} error={show("people")} />
      <AgendaEditor draft={m} onChange={(agenda) => set({ agenda })} waiting={openTopics(data, initial.id || undefined).filter((x) => m.isPrivate || !x.meeting.isPrivate)} showErrors={tried} />
      <DocsEditor draft={m} onChange={(docs) => set({ docs })} showErrors={tried} />
      {tried && problems.length > 0 && (
        <div role="alert" className="rounded-lg bg-madder-soft p-4 text-madder">
          <b>{t("أكمل ما يلي ثم احفظ:", "Complete these, then save:")}</b>
          <ul className="list-inside list-disc">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{isNew ? (dates.length > 1 ? t(`حفظ ${dates.length} اجتماعات`, `Save ${dates.length} meetings`) : t("حفظ والانتقال للدعوات", "Save and go to invitations")) : t("حفظ التعديلات", "Save changes")}</Button>
        <LinkButton variant="outline" href={isNew ? "/meetings" : `/meetings/${initial.id}`}>{t("إلغاء", "Cancel")}</LinkButton>
      </div>
    </form>
  );
}
