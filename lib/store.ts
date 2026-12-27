"use client";

import { useSyncExternalStore } from "react";
import { seed } from "./seed";
import type { Data, Meeting, Person } from "./types";

const KEY = "mahdar.v1";
let state: Data | null = null;
let saveFailed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function isData(value: unknown): value is Data {
  const d = value as Data;
  const lists = ["participants", "agenda", "docs", "recs", "proposals", "dates"] as const;
  return (
    !!d && Array.isArray(d.meetings) && Array.isArray(d.people) &&
    d.meetings.every((m) => m && typeof m.id === "string" && typeof m.ref === "string" && typeof m.date === "string" && lists.every((k) => Array.isArray(m[k])))
  );
}

function read(): Data {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw && JSON.parse(raw);
    if (isData(parsed)) return (state = parsed);
  } catch {
    // Unreadable storage falls back to the sample data.
  }
  return (state = seed());
}

function write(next: Data) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  emit();
}

function onStorage(e: StorageEvent) {
  if (e.key !== KEY) return;
  state = null;
  emit();
}
function subscribe(fn: () => void) {
  if (!listeners.size) window.addEventListener("storage", onStorage);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

/** Null during server rendering and the first paint, then the saved data. */
export const useData = () => useSyncExternalStore<Data | null>(subscribe, read, () => null);
export const useSaveFailed = () => useSyncExternalStore(subscribe, () => saveFailed, () => false);

export const saveMeeting = (m: Meeting) => {
  const d = read();
  const exists = d.meetings.some((x) => x.id === m.id);
  write({ ...d, meetings: exists ? d.meetings.map((x) => (x.id === m.id ? m : x)) : [...d.meetings, m] });
};
export const updateMeeting = (id: string, change: (m: Meeting) => Partial<Meeting>) => {
  const d = read();
  write({ ...d, meetings: d.meetings.map((m) => (m.id === id ? { ...m, ...change(m) } : m)) });
};
export const removeMeeting = (id: string) => {
  const d = read();
  write({ ...d, meetings: d.meetings.filter((m) => m.id !== id) });
};
export const addPerson = (p: Person) => {
  const d = read();
  write({ ...d, people: [...d.people, p] });
};
export const replaceData = (d: Data) => write(d);
