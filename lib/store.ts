"use client";

import { useSyncExternalStore } from "react";
import { deleteMeeting, loadData, storeMeeting, storePerson, type Problem } from "@/app/actions";
import type { Data, Meeting, Person } from "./types";

/* The screen changes at once; each change is then saved to the database in order. */

export interface Status {
  loadProblem: Problem | null;
  saveFailed: boolean;
  /** Accounts waiting for this admin's approval. */
  requests: number;
}

let state: Data | null = null;
let status: Status = { loadProblem: null, saveFailed: false, requests: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const setStatus = (patch: Partial<Status>) => {
  status = { ...status, ...patch };
  emit();
};

const waiting = { people: new Map<string, Person>(), meetings: new Set<string>(), removed: new Set<string>() };
let saving = false;
let loading = false;
let edits = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const unsaved = () => saving || waiting.people.size + waiting.meetings.size + waiting.removed.size > 0;

export async function reload() {
  // Nobody is signed in on this page, so there is nothing to load.
  if (loading || unsaved() || window.location.pathname === "/login") return;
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

async function saveNext(): Promise<boolean> {
  const attempt = async (work: Promise<{ ok: boolean }>) => (await work.catch(() => ({ ok: false }))).ok;
  for (const [id, person] of waiting.people) {
    if (!(await attempt(storePerson(person)))) return false;
    waiting.people.delete(id);
  }
  for (const id of waiting.removed) {
    if (!(await attempt(deleteMeeting(id)))) return false;
    waiting.removed.delete(id);
  }
  for (const id of waiting.meetings) {
    waiting.meetings.delete(id);
    const meeting = state?.meetings.find((m) => m.id === id);
    if (meeting && !(await attempt(storeMeeting(meeting)))) {
      if (!waiting.removed.has(id)) waiting.meetings.add(id);
      return false;
    }
  }
  return true;
}

export async function saveNow() {
  clearTimeout(timer);
  if (saving) return;
  saving = true;
  let ok = true;
  while (ok && waiting.people.size + waiting.meetings.size + waiting.removed.size > 0) ok = await saveNext();
  saving = false;
  if (status.saveFailed === ok) setStatus({ saveFailed: !ok });
}

function change(next: Data) {
  state = next;
  edits++;
  clearTimeout(timer);
  timer = setTimeout(saveNow, 500);
  emit();
}

const onFocus = () => void reload();
const onLeave = (e: BeforeUnloadEvent) => {
  if (unsaved()) e.preventDefault();
};
function subscribe(fn: () => void) {
  if (!listeners.size) {
    window.addEventListener("focus", onFocus);
    window.addEventListener("beforeunload", onLeave);
    if (!state) void reload();
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", onLeave);
    }
  };
}

const idle: Status = { loadProblem: null, saveFailed: false, requests: 0 };
/** Null until the database answers. */
export const useData = () => useSyncExternalStore<Data | null>(subscribe, () => state, () => null);
export const useStatus = () => useSyncExternalStore(subscribe, () => status, () => idle);

const current = (): Data => state ?? { meetings: [], people: [] };

export const saveMeeting = (m: Meeting) => {
  const d = current();
  const exists = d.meetings.some((x) => x.id === m.id);
  waiting.meetings.add(m.id);
  change({ ...d, meetings: exists ? d.meetings.map((x) => (x.id === m.id ? m : x)) : [...d.meetings, m] });
};
export const updateMeeting = (id: string, patch: (m: Meeting) => Partial<Meeting>) => {
  const m = current().meetings.find((x) => x.id === id);
  if (m) saveMeeting({ ...m, ...patch(m) });
};
export const removeMeeting = (id: string) => {
  const d = current();
  waiting.meetings.delete(id);
  waiting.removed.add(id);
  change({ ...d, meetings: d.meetings.filter((m) => m.id !== id) });
};
export const addPerson = (p: Person) => {
  const d = current();
  waiting.people.set(p.id, p);
  change({ ...d, people: d.people.some((x) => x.id === p.id) ? d.people.map((x) => (x.id === p.id ? p : x)) : [...d.people, p] });
};
