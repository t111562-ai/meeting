import { addDays, daysUntil, toISO, today } from "./format";
import { pick } from "./pick";
import type { AgendaItem, Ballot, Booking, Data, Meeting, Participant, Person, Txt, Via, Votable } from "./types";
import type { Label } from "./labels";

/** One colour per agenda item, shared by the agenda bar and the agenda list. */
export const threads = ["bg-t1", "bg-t2", "bg-t3", "bg-t4", "bg-t5", "bg-t6"];
export const thread = (i: number) => threads[i % threads.length];

export type Phase = "upcoming" | "today" | "awaiting" | "archived";
export function phase(m: Meeting): Phase {
  if (m.archivedAt) return "archived";
  const d = daysUntil(m.date);
  return d > 0 ? "upcoming" : d === 0 ? "today" : "awaiting";
}
export const phaseLabels: Record<Phase, Label> = {
  upcoming: { ar: "قادم", en: "Upcoming", tone: "indigo" },
  today: { ar: "اليوم", en: "Today", tone: "brand" },
  awaiting: { ar: "بانتظار المحضر", en: "Minutes needed", tone: "saffron" },
  archived: { ar: "مؤرشف", en: "Archived", tone: "palm" },
};

/** Minutes that were sent wait for signatures, not for writing. */
export const statusLabel = (m: Meeting): Label => (m.reviewAt && !m.archivedAt ? { ar: "بانتظار الاعتماد", en: "Waiting for approval", tone: "brand" } : phaseLabels[phase(m)]);

export const isBlank = (v: Txt) => !(typeof v === "string" ? v : v.ar + v.en).trim();
export const agendaMinutes = (m: Pick<Meeting, "agenda">) => m.agenda.reduce((s, a) => s + a.minutes, 0);
export const person = (m: Meeting, id: string) => m.participants.find((p) => p.id === id);
export const byDate = (a: Meeting, b: Meeting) => (a.date + a.time).localeCompare(b.date + b.time);
export const attended = (p: Participant) => p.presence === "present" || p.presence === "late";

/** Those asked to approve the minutes: the chair, the secretary and every member who was there. */
export const approvers = (m: Meeting) => m.participants.filter((p) => p.role === "chair" || p.role === "secretary" || (p.role === "member" && attended(p)));
export function approvalOf(m: Meeting, p: Participant): { state: "approved" | "changes" | "waiting"; signature: string | null; via: Via | null; at: string | null } {
  const signature = (p.role === "chair" ? m.chairSignature : p.role === "secretary" ? m.secretarySignature : p.minutesSignature) ?? null;
  const via = (p.role === "chair" ? m.chairSignedVia : p.role === "secretary" ? m.secretarySignedVia : "account") ?? null;
  const at = (p.role === "chair" ? m.chairSignedAt : p.role === "secretary" ? m.secretarySignedAt : p.minutesAt) ?? null;
  return signature ? { state: "approved", signature, via, at } : { state: p.minutesState === "changes" ? "changes" : "waiting", signature: null, via: null, at: p.minutesState === "changes" ? p.minutesAt ?? null : null };
}
/** Signed minutes never change until an admin removes the signatures. */
export const minutesSigned = (m: Meeting) => !!m.chairSignature || !!m.secretarySignature || m.participants.some((p) => p.minutesSignature);
export const hasSignatures = (m: Meeting) => minutesSigned(m) || m.participants.some((p) => p.signature);

/** Guests neither count towards the quorum nor vote. */
export const isVoter = (p: Participant) => p.role !== "guest";
export const voters = (m: Meeting) => m.participants.filter((p) => isVoter(p) && attended(p));
export function quorum(m: Meeting) {
  const members = m.participants.filter(isVoter).length;
  const here = voters(m).length;
  const need = m.quorum === "none" ? 0 : m.quorum === "majority" ? Math.floor(members / 2) + 1 : Math.max(1, Math.ceil((members * 2) / 3));
  return { members, here, need, met: here >= need };
}
export function tally(m: Meeting, item: Votable) {
  const votes = item.votes ?? [];
  const named = (choice: Ballot) => votes.filter((v) => v.choice === choice).flatMap((v) => person(m, v.personId) ?? []);
  return { for: named("for"), against: named("against"), abstain: named("abstain"), missing: voters(m).filter((p) => !votes.some((v) => v.personId === p.id)) };
}
export const ballotItems = (m: Meeting) => [...m.recs, ...m.proposals].filter((d) => d.voting);

export type NoticeState = "none" | "stale" | "sent";
export function noticeState(m: Meeting, p: Participant): NoticeState {
  const last = p.notices.at(-1);
  return !last ? "none" : last.rev < m.rev ? "stale" : "sent";
}

export function toParticipant(p: Person, role: Participant["role"] = "member"): Participant {
  const { id, name, title, dept, email, hasAccount } = p;
  return { id, name, title, dept, email, hasAccount, role, rsvp: "pending", notices: [], presence: null, arrivedAt: "", signature: null };
}

/** Topics that were left unfinished or never reached. */
export const unfinished = (a: AgendaItem) => a.outcome === "continue" || a.outcome === "skipped";

export interface CarryItem { meeting: Meeting; item: AgendaItem }
/** Topics left open in archived meetings and not yet placed on a later agenda. */
export function openTopics(data: Pick<Data, "meetings">, exceptId?: string): CarryItem[] {
  const placed = new Set(
    data.meetings.filter((m) => m.id !== exceptId).flatMap((m) => m.agenda.flatMap((a) => (a.carriedFrom ? [a.carriedFrom.itemId] : []))),
  );
  return data.meetings
    .filter((m) => m.archivedAt && m.id !== exceptId)
    .flatMap((meeting) => meeting.agenda.filter((a) => unfinished(a) && !placed.has(a.id)).map((item) => ({ meeting, item })));
}

export const isOverdue = (r: { status: string; due: string }) => r.status !== "done" && !!r.due && r.due < today();

export function nextRef(meetings: Meeting[], date: string) {
  const year = date.slice(0, 4);
  const max = Math.max(0, ...meetings.filter((m) => m.ref.startsWith(year)).map((m) => Number(m.ref.slice(5))));
  return `${year}-${String(max + 1).padStart(3, "0")}`;
}

export function blankMeeting(): Meeting {
  return {
    id: "", version: 0, canManage: true, ref: "", rev: 1, title: "", isPrivate: false, type: "committee", purpose: "", date: addDays(today(), 7), time: "10:00", duration: 60, quorum: "majority",
    mode: "inPerson", building: "", room: "", link: "", participants: [], agenda: [], docs: [], recs: [], proposals: [], dates: [],
    notes: "", nextDate: "", chairSignature: null, secretarySignature: null, archivedAt: null,
  };
}

/** Starts the next meeting from a finished one: same people and place, unfinished topics on the agenda. */
export function followUpMeeting(prev: Meeting, data: Pick<Data, "meetings">): Meeting {
  const carried = openTopics(data).filter((c) => c.meeting.id === prev.id);
  return {
    ...blankMeeting(),
    title: prev.title, isPrivate: prev.isPrivate, type: prev.type, quorum: prev.quorum, time: prev.time, duration: prev.duration, mode: prev.mode, building: prev.building,
    room: prev.room, link: prev.link, date: prev.nextDate >= today() ? prev.nextDate : addDays(today(), 7),
    participants: prev.participants.map((p) => toParticipant(p, p.role)),
    agenda: carried.map(carry),
  };
}
/** The same meeting again: people, topics and documents, without what happened in it. */
export function copyMeeting(prev: Meeting): Meeting {
  return {
    ...blankMeeting(),
    title: prev.title, isPrivate: prev.isPrivate, type: prev.type, purpose: prev.purpose, quorum: prev.quorum, time: prev.time, duration: prev.duration, mode: prev.mode,
    building: prev.building, room: prev.room, link: prev.link,
    participants: prev.participants.map((p) => toParticipant(p, p.role)),
    agenda: prev.agenda.map((a) => ({ id: crypto.randomUUID(), title: a.title, minutes: a.minutes, presenterId: a.presenterId, discussion: "", outcome: null })),
    docs: prev.docs.map((d) => ({ id: crypto.randomUUID(), title: d.title, ownerId: d.ownerId, required: d.required, ready: false, link: "" })),
  };
}

export type Repeat = "once" | "weekly" | "biweekly" | "monthly";
/** Dates of a repeating meeting. A month without that day uses its last day. */
export function repeatDates(first: string, every: Repeat, count: number): string[] {
  if (every === "once") return [first];
  return Array.from({ length: count }, (_, i) => {
    if (every !== "monthly") return addDays(first, i * (every === "weekly" ? 7 : 14));
    const [y, m, day] = first.split("-").map(Number);
    const last = new Date(y, m + i, 0).getDate();
    return toISO(new Date(y, m - 1 + i, Math.min(day, last)));
  });
}

export function carry({ meeting, item }: CarryItem): AgendaItem {
  return {
    ...item, id: crypto.randomUUID(), carriedFrom: { meetingId: meeting.id, itemId: item.id }, discussion: "", outcome: null,
  };
}

const same = (a: Txt, b: Txt) =>
  !isBlank(a) && !isBlank(b) && (["ar", "en"] as const).some((l) => pick(a, l).trim().toLowerCase() === pick(b, l).trim().toLowerCase());

/** The room is taken by a meeting this person cannot see. */
export function hiddenClash(m: Meeting, bookings: Booking[]) {
  const at = (x: { date: string; time: string }) => new Date(`${x.date}T${x.time || "00:00"}`).getTime();
  return m.mode !== "online" && bookings.some((b) => at(b) < at(m) + m.duration * 60000 && at(m) < at(b) + b.duration * 60000 && same(m.room, b.room) && same(m.building, b.building));
}

/** Meetings at an overlapping time that share the room or some participants. */
export function conflicts(m: Meeting, all: Meeting[]) {
  const span = (x: Meeting) => {
    const start = new Date(`${x.date}T${x.time || "00:00"}`).getTime();
    return [start, start + x.duration * 60000];
  };
  const [s, e] = span(m);
  return all.flatMap((o) => {
    if (o.id === m.id || o.archivedAt) return [];
    const [os, oe] = span(o);
    if (os >= e || oe <= s) return [];
    const room = m.mode !== "online" && o.mode !== "online" && same(m.room, o.room) && same(m.building, o.building);
    const people = m.participants.filter((p) => o.participants.some((q) => q.id === p.id));
    return room || people.length ? [{ meeting: o, room, people }] : [];
  });
}

interface Gap { ar: string; en: string; tab: "attendance" | "minutes" }
/** What the minutes still need before they are sent for approval. */
export function draftGaps(m: Meeting): Gap[] {
  const gaps: Gap[] = [];
  if (daysUntil(m.date) > 0) gaps.push({ ar: "لم يحن موعد الاجتماع بعد", en: "The meeting has not taken place yet", tab: "minutes" });
  if (m.participants.some((p) => !p.presence)) gaps.push({ ar: "سجّل حالة حضور جميع المشاركين", en: "Record attendance for every participant", tab: "attendance" });
  if (m.agenda.some((a) => !a.outcome)) gaps.push({ ar: "حدد نتيجة كل موضوع", en: "Set an outcome for every topic", tab: "minutes" });
  if (m.recs.some((r) => isBlank(r.text) || !r.ownerId || !r.due)) gaps.push({ ar: "أكمل نص كل توصية ومسؤولها وموعدها", en: "Give every recommendation a text, an owner and a due date", tab: "minutes" });
  if (m.proposals.some((p) => isBlank(p.text))) gaps.push({ ar: "اكتب نص كل مقترح أو احذفه", en: "Write each proposal or remove it", tab: "minutes" });
  if (m.dates.some((d) => isBlank(d.title) || (d.state === "decided" && !d.date))) gaps.push({ ar: "أكمل بيانات التواريخ", en: "Complete the dates", tab: "minutes" });
  if (ballotItems(m).length && !quorum(m).met) gaps.push({ ar: "لم يكتمل النصاب، فلا يصح التصويت. ألغِ التصويت أو صحّح الحضور", en: "There is no quorum, so the votes do not count. Cancel them or correct the attendance", tab: "attendance" });
  else if (ballotItems(m).some((d) => tally(m, d).missing.length)) gaps.push({ ar: "أكمل أصوات الأعضاء الحاضرين", en: "Collect a vote from every member present", tab: "minutes" });
  if (m.comments?.some((c) => c.state === "open")) gaps.push({ ar: "رد على ملاحظات الأعضاء", en: "Answer the members' comments", tab: "minutes" });
  return gaps;
}
/** What still blocks archiving. */
export function closingGaps(m: Meeting): Gap[] {
  const gaps = draftGaps(m);
  if (m.participants.some((p) => attended(p) && !p.signature)) gaps.push({ ar: "أكمل توقيعات الحاضرين", en: "Collect a signature from everyone present", tab: "attendance" });
  if (!m.chairSignature || !m.secretarySignature) gaps.push({ ar: "اعتماد المحضر بتوقيع الرئيس والمقرر", en: "Chair and secretary must sign the minutes", tab: "minutes" });
  return gaps;
}

export function searchText(m: Meeting) {
  const s = (v: Txt) => (typeof v === "string" ? v : `${v.ar} ${v.en}`);
  return [
    m.ref, s(m.title), s(m.purpose), s(m.room), s(m.building), s(m.notes),
    ...m.participants.map((p) => s(p.name)), ...m.agenda.flatMap((a) => [s(a.title), s(a.discussion)]),
    ...m.recs.map((r) => s(r.text)), ...m.proposals.map((p) => s(p.text)), ...m.dates.map((d) => s(d.title)), ...m.docs.map((d) => s(d.title)),
  ].join(" ").toLowerCase();
}
