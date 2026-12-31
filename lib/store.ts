"use client";

import { useSyncExternalStore } from "react";
import { applyChange, loadData, restoreMeeting, storeMeeting, storePerson, type Change, type Problem, type Result } from "@/app/actions";
import { today } from "./format";
import type { Ballot, Channel, Comment, Data, Doc, Meeting, NoticeKind, Participant, Person, Presence, RecStatus, Rsvp, Txt, UnsignRequest, Votable } from "./types";

/* The screen changes at once; each change is then saved to the database in order. */

export interface Status {
  loadProblem: Problem | null;
  /** The database did not answer. The changes are kept and can be sent again. */
  saveFailed: boolean;
  /** The database refused a change, so the screen went back to what is saved. */
  refused: Problem | null;
  /** Someone else saved this meeting first. This is the copy that was not saved. */
  conflict: Meeting | null;
  /** Accounts waiting for this admin's approval. */
  requests: number;
}

const idle: Status = { loadProblem: null, saveFailed: false, refused: null, conflict: null, requests: 0 };
let state: Data | null = null;
let status: Status = idle;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const setStatus = (patch: Partial<Status>) => {
  status = { ...status, ...patch };
  emit();
};

interface Job {
  key: string;
  meeting: string;
  run: () => Promise<Result<unknown>>;
}
let jobs: Job[] = [];
let flushing: Promise<void> | null = null;
let loading = false;
let edits = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Versions this page created, so a form opened during a save still knows its copy is current. */
const ours = new Map<string, number>();
const unsaved = () => !!flushing || jobs.length > 0;

export async function reload() {
  // Nobody is signed in on this page, so there is nothing to load.
  if (loading || unsaved() || ["/login", "/reset"].includes(window.location.pathname)) return;
  loading = true;
  const before = edits;
  const result = await loadData().catch(() => ({ ok: false as const, problem: "failed" as const }));
  loading = false;
  // Anything typed while loading is newer than what arrived.
  if (edits !== before) return;
  if (result.ok) {
    state = result.value.data;
    setStatus({ loadProblem: null, requests: result.value.requests });
  } else if (result.problem === "signedOut") window.location.assign("/login");
  else {
    // A blocked account must not keep seeing meetings.
    if (result.problem === "waiting") state = null;
    if (!state) setStatus({ loadProblem: result.problem });
  }
}

async function flush() {
  let refused = false;
  while (jobs.length) {
    const job = jobs.shift()!;
    const r = await job.run().catch((): Result<unknown> => ({ ok: false, problem: "failed" }));
    if (r.ok) continue;
    if (r.problem === "failed" || r.problem === "setup") {
      jobs.unshift(job);
      setStatus({ saveFailed: true });
      return refused;
    }
    refused = true;
    const mine = state?.meetings.find((m) => m.id === job.meeting) ?? null;
    jobs = jobs.filter((j) => j.meeting !== job.meeting);
    setStatus(r.problem === "stale" && job.key.startsWith("save:") ? { conflict: mine } : { refused: r.problem });
  }
  if (status.saveFailed) setStatus({ saveFailed: false });
  return refused;
}
/** Sends everything that is waiting, and finishes when it is saved. */
export function saveNow(): Promise<void> {
  clearTimeout(timer);
  flushing ??= flush().then((refused) => {
    flushing = null;
    if (refused) return reload();
  });
  return flushing;
}

function change(next: Data, job: Job, wait = 0) {
  state = next;
  edits++;
  // Typing in one meeting is one save, unless something else was changed in between.
  if (jobs.at(-1)?.key === job.key) jobs[jobs.length - 1] = job;
  else jobs.push(job);
  clearTimeout(timer);
  timer = setTimeout(() => void saveNow(), wait);
  emit();
}

const onFocus = () => void reload();
const onLeave = (e: BeforeUnloadEvent) => {
  if (unsaved()) e.preventDefault();
};
let clock: ReturnType<typeof setInterval> | undefined;
function subscribe(fn: () => void) {
  if (!listeners.size) {
    window.addEventListener("focus", onFocus);
    window.addEventListener("beforeunload", onLeave);
    // Replies and signatures come from other devices while the page is open.
    clock = setInterval(() => { if (status.saveFailed) void saveNow(); else if (document.visibilityState === "visible") void reload(); }, 30000);
    if (!state) void reload();
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", onLeave);
      clearInterval(clock);
    }
  };
}

/** Null until the database answers. */
export const getData = () => state;
export const getStatus = () => status;
export const useData = () => useSyncExternalStore<Data | null>(subscribe, getData, () => null);
export const useStatus = () => useSyncExternalStore(subscribe, getStatus, () => idle);
export const dismissRefusal = () => setStatus({ refused: null });

const current = (): Data => state ?? { meetings: [], people: [], bookings: [], notices: [], requests: [], me: { personId: "", isAdmin: false, canWrite: false } };
const patched = (id: string, patch: (m: Meeting) => Partial<Meeting>): Data => {
  const d = current();
  return { ...d, meetings: d.meetings.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)) };
};
const placed = (m: Meeting): Data => {
  const d = current();
  return { ...d, meetings: d.meetings.some((x) => x.id === m.id) ? d.meetings.map((x) => (x.id === m.id ? m : x)) : [...d.meetings, m] };
};

/* Text of a meeting ------------------------------------------------------- */

/** The newest version of a copy this page made itself. */
function currentVersion(id: string, version: number) {
  while (ours.has(`${id}:${version}`)) version = ours.get(`${id}:${version}`)!;
  return version;
}

export function saveMeeting(m: Meeting) {
  const old = current().meetings.find((x) => x.id === m.id);
  /** A vote is on the words people read, so new words or closing the vote remove it. */
  const ballots = <T extends Votable & { id: string; text: Txt }>(items: T[], saved: T[] = []) => items.map((x) => {
    const now = saved.find((s) => s.id === x.id);
    return { ...x, votes: x.voting && now?.voting && now.text === x.text ? now.votes : [] };
  });
  /** The database tells people with an account about a coming meeting, or a new time or place. */
  const told = (p: Participant, isNew: boolean): Participant["notices"] =>
    p.hasAccount && m.date >= today() && (isNew || (!!old && old.rev < m.rev)) ? [{ kind: isNew ? "invite" : "update", channel: "site", at: new Date().toISOString(), rev: m.rev }] : [];
  const next: Meeting = {
    ...m, reviewAt: null, recs: ballots(m.recs, old?.recs), proposals: ballots(m.proposals, old?.proposals), comments: old?.comments ?? [], version: currentVersion(m.id, m.version), chairSignature: null, secretarySignature: null,
    // Replies, attendance and signatures are saved on their own, so the newest ones win over a form's older copy.
    participants: m.participants.map((p) => {
      const now = old?.participants.find((x) => x.id === p.id);
      return now
        ? { ...p, rsvp: now.rsvp, rsvpNote: now.rsvpNote, notices: [...now.notices, ...told(p, false)], presence: now.presence, arrivedAt: now.arrivedAt, signature: now.signature, signedVia: now.signedVia, signedAt: now.signedAt, minutesState: null, minutesAt: null }
        : { ...p, notices: [...p.notices, ...told(p, true)] };
    }),
  };
  change(placed(next), {
    key: `save:${m.id}`, meeting: m.id,
    run: async () => {
      // Sends the text as it was here, so a signature given next never covers words typed after it.
      const version = currentVersion(m.id, next.version);
      const r = await storeMeeting({ ...next, version });
      if (r.ok) {
        if (r.value.version !== version) ours.set(`${m.id}:${version}`, r.value.version);
        state = patched(m.id, () => r.value);
        emit();
      }
      return r;
    },
  }, 500);
}
export const updateMeeting = (id: string, patch: (m: Meeting) => Partial<Meeting>) => {
  const m = current().meetings.find((x) => x.id === id);
  if (m) saveMeeting({ ...m, ...patch(m) });
};
/** After someone else saved first: keep their copy, or save this one over it. */
export function settleConflict(keepMine: boolean) {
  const mine = status.conflict;
  setStatus({ conflict: null });
  const theirs = current().meetings.find((m) => m.id === mine?.id);
  if (keepMine && mine && theirs) saveMeeting({ ...mine, version: theirs.version });
}
export const importMeeting = (m: Meeting) => change(placed(m), { key: `import:${m.id}`, meeting: m.id, run: () => restoreMeeting(m) });
export const addPerson = (p: Person) => {
  const d = current();
  change({ ...d, people: d.people.some((x) => x.id === p.id) ? d.people.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...d.people, p] }, { key: `person:${p.id}`, meeting: "", run: () => storePerson(p) });
};

/* Small changes ----------------------------------------------------------- */

const send = (meeting: string, next: Data, what: Change, key = "") =>
  change(next, { key: key || `${what.name}:${crypto.randomUUID()}`, meeting, run: () => applyChange(what) });
const withPerson = (id: string, person: string, patch: (p: Participant) => Partial<Participant>, extra: (m: Meeting) => Partial<Meeting> = () => ({})) =>
  patched(id, (m) => {
    const more = extra(m);
    return { ...more, participants: (more.participants ?? m.participants).map((p) => (p.id === person ? { ...p, ...patch(p) } : p)) };
  });
/** Attendance and votes are part of the minutes, so changing them makes the minutes a draft again. Signed minutes never change. */
const drafted = (m: Meeting): Partial<Meeting> => ({ reviewAt: null, participants: m.participants.map((p) => ({ ...p, minutesState: null, minutesAt: null })) });
const versionOf = (id: string) => current().meetings.find((m) => m.id === id)?.version ?? 0;
const via = (person: string, drawing: string) => (drawing === "paper" ? "paper" as const : person === current().me.personId ? "account" as const : "device" as const);

const withoutVotes = (id: string, person: string): Partial<Meeting> => {
  const m = current().meetings.find((x) => x.id === id);
  const drop = <T extends Votable>(items: T[]) => items.map((d) => ({ ...d, votes: d.votes?.filter((v) => v.personId !== person) }));
  return m ? { recs: drop(m.recs), proposals: drop(m.proposals) } : {};
};

export const castVote = (meeting: string, decision: string, person: string, answer: Ballot) => {
  const vote = { personId: person, choice: answer, via: person === current().me.personId ? "account" as const : "organiser" as const };
  const put = <T extends Votable & { id: string }>(items: T[]) => items.map((d) => (d.id === decision ? { ...d, votes: [...(d.votes ?? []).filter((v) => v.personId !== person), vote] } : d));
  send(meeting, patched(meeting, (m) => ({ recs: put(m.recs), proposals: put(m.proposals), ...drafted(m) })), { name: "cast_vote", args: { decision, person, answer } }, `vote:${decision}:${person}`);
};
export const addComment = (meeting: string, topicId: string, words: string, author: string) => {
  const comment: Comment = { id: crypto.randomUUID(), topicId, author, isMine: true, body: words, state: "open", reply: "", at: new Date().toISOString() };
  send(meeting, patched(meeting, (m) => ({ comments: [...(m.comments ?? []), comment] })), { name: "add_comment", args: { item: comment.id, meeting, topic: topicId || null, words } });
};
export const answerComment = (meeting: string, item: string, verdict: "accepted" | "declined", words: string) =>
  send(meeting, patched(meeting, (m) => ({ comments: m.comments?.map((c) => (c.id === item ? { ...c, state: verdict, reply: words } : c)) })), { name: "answer_comment", args: { item, verdict, words } });
export const removeComment = (meeting: string, item: string) =>
  send(meeting, patched(meeting, (m) => ({ comments: m.comments?.filter((c) => c.id !== item) })), { name: "remove_comment", args: { item } });

export const setReply = (meeting: string, person: string, answer: Rsvp, words = "") =>
  send(meeting, withPerson(meeting, person, () => ({ rsvp: answer, rsvpNote: words })), { name: "set_reply", args: { meeting, person, answer, words } }, `reply:${meeting}:${person}`);
export const logNotice = (meeting: string, persons: string[], kind: NoticeKind, channel: Channel) => {
  const at = new Date().toISOString();
  send(meeting, patched(meeting, (m) => ({ participants: m.participants.map((p) => (persons.includes(p.id) ? { ...p, notices: [...p.notices, { kind, channel, at, rev: m.rev }] } : p)) })), { name: "log_notice", args: { meeting, persons, kind, channel } });
};
export const setAttendance = (meeting: string, person: string, state: Presence, arrivedAt: string) => {
  const here = state === "present" || state === "late";
  send(
    meeting, withPerson(meeting, person, () => ({ presence: state, arrivedAt: here ? arrivedAt : "" }), (m) => ({ ...drafted(m), ...(here ? {} : withoutVotes(meeting, person)) })),
    { name: "set_attendance", args: { meeting, person, state, arrived: (here && arrivedAt) || null } }, `attendance:${meeting}:${person}`,
  );
};
export const signAttendance = (meeting: string, person: string, drawing: string, now: string) =>
  send(meeting, withPerson(meeting, person, (p) => ({ signature: drawing, signedVia: via(person, drawing), signedAt: new Date().toISOString(), presence: p.presence ?? "present", arrivedAt: p.arrivedAt || now })), { name: "sign_attendance", args: { meeting, person, drawing } });
export function signMinutes(meeting: string, as_role: "chair" | "secretary", drawing: string) {
  const who = current().meetings.find((m) => m.id === meeting)?.participants.find((p) => p.role === as_role)?.id ?? "";
  change(patched(meeting, () => (as_role === "chair"
    ? { chairSignature: drawing, chairSignedVia: via(who, drawing), chairSignedAt: new Date().toISOString() }
    : { secretarySignature: drawing, secretarySignedVia: via(who, drawing), secretarySignedAt: new Date().toISOString() })), {
    key: `minutes:${as_role}:${meeting}`, meeting,
    // The version is read when sending, after any text still waiting has been saved.
    run: () => applyChange({ name: "sign_minutes", args: { meeting, as_role, drawing, base: versionOf(meeting) } }),
  });
}
/* The version is read when sending, after any text still waiting has been saved. */
export const sendForApproval = (meeting: string) =>
  change(patched(meeting, () => ({ reviewAt: new Date().toISOString() })), { key: `review:${meeting}`, meeting, run: () => applyChange({ name: "send_for_approval", args: { meeting, base: versionOf(meeting) } }) });
export const approveMinutes = (meeting: string, drawing: string) =>
  change(withPerson(meeting, current().me.personId, () => ({ minutesState: "approved", minutesSignature: drawing, minutesAt: new Date().toISOString() })), {
    key: `approve:${meeting}`, meeting, run: () => applyChange({ name: "approve_minutes", args: { meeting, drawing, base: versionOf(meeting) } }),
  });
export const askChanges = (meeting: string, topicId: string, words: string, author: string) => {
  const comment: Comment = { id: crypto.randomUUID(), topicId, author, isMine: true, body: words, state: "open", reply: "", at: new Date().toISOString() };
  change(withPerson(meeting, current().me.personId, () => ({ minutesState: "changes", minutesAt: comment.at }), (m) => ({ comments: [...(m.comments ?? []), comment] })), {
    key: `changes:${comment.id}`, meeting, run: () => applyChange({ name: "ask_changes", args: { item: comment.id, meeting, topic: topicId || null, words, base: versionOf(meeting) } }),
  });
};
/** Asks an admin to remove one attendance signature, or every signature on the minutes. From an admin it happens at once. */
export async function askUnsign(meeting: string, person: string, reason: string) {
  const d = current();
  const item = crypto.randomUUID();
  const m = d.meetings.find((x) => x.id === meeting);
  const request = { id: item, meetingId: meeting, title: m?.title ?? "", ref: m?.ref ?? "", personId: person, personName: m?.participants.find((p) => p.id === person)?.name ?? "", reason, askedBy: "", at: new Date().toISOString() };
  send(meeting, d.me.isAdmin ? d : { ...d, requests: [...d.requests, request] }, { name: "ask_unsign", args: { item, meeting, person: person || null, reason } });
  // The minutes get a new version when their signatures go, which the next edit needs.
  await saveNow();
  await reload();
}
export async function answerUnsign(request: UnsignRequest, accept: boolean) {
  const d = current();
  send(request.meetingId, { ...d, requests: d.requests.filter((r) => r.id !== request.id) }, { name: "answer_unsign", args: { item: request.id, accept } });
  await saveNow();
  await reload();
}
/** Marks one notification as read, or all of them. */
export const readNews = (id?: number) => {
  const d = current();
  const items = d.notices.filter((n) => !n.isRead && (!id || n.id === id)).map((n) => n.id);
  if (items.length) send("", { ...d, notices: d.notices.map((n) => (items.includes(n.id) ? { ...n, isRead: true } : n)) }, { name: "read_notices", args: { items } });
};
export const setDocReady = (meeting: string, document: string, ready: boolean) =>
  send(meeting, patched(meeting, (m) => ({ docs: m.docs.map((d: Doc) => (d.id === document ? { ...d, ready } : d)) })), { name: "set_document_ready", args: { document, ready } }, `ready:${document}`);
export const setProgress = (meeting: string, recommendation: string, status: RecStatus) =>
  send(meeting, patched(meeting, (m) => ({ recs: m.recs.map((r) => (r.id === recommendation ? { ...r, status } : r)) })), { name: "set_progress", args: { recommendation, state: status } }, `progress:${recommendation}`);
export const settleDate = (meeting: string, item: string, day: string) =>
  send(meeting, patched(meeting, (m) => ({ dates: m.dates.map((d) => (d.id === item ? { ...d, state: "decided", date: day } : d)) })), { name: "settle_date", args: { item, day } });
export const archiveMeeting = (meeting: string) =>
  send(meeting, patched(meeting, () => ({ archivedAt: new Date().toISOString() })), { name: "archive_meeting", args: { meeting } });
/** An admin who is not part of a private meeting stops seeing it, so the list is read again. */
export async function setPrivacy(meeting: string, hidden: boolean) {
  send(meeting, patched(meeting, () => ({ isPrivate: hidden })), { name: "set_privacy", args: { meeting, hidden } });
  await saveNow();
  await reload();
}
export const removeMeeting = (meeting: string) => {
  const d = current();
  send(meeting, { ...d, meetings: d.meetings.filter((m) => m.id !== meeting) }, { name: "delete_meeting", args: { meeting } });
};
