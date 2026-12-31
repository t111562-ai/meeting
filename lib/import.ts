"use client";

import { pick } from "./pick";
import { byDate, nextRef } from "./meeting";
import { addPerson, importMeeting, reload, saveNow } from "./store";
import type { Content, Lang, Meeting, Person, Txt, Votable } from "./types";

const OLD_KEY = "mahdar.v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isData(value: unknown): value is Content {
  const d = value as Content;
  const lists = ["participants", "agenda", "docs", "recs", "proposals", "dates"] as const;
  return (
    !!d && Array.isArray(d.meetings) && Array.isArray(d.people) &&
    d.meetings.every((m) => m && typeof m.id === "string" && typeof m.ref === "string" && typeof m.date === "string" && lists.every((k) => Array.isArray(m[k])))
  );
}

/** Meetings saved in this browser before the database was connected. */
export function browserMeetings(): Content | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(OLD_KEY) ?? "null");
    return isData(parsed) && parsed.meetings.length ? parsed : null;
  } catch {
    return null;
  }
}

/** Older ids become database ids. The same old id always gives the same result, so importing twice adds nothing twice. */
async function toUuid(id: string) {
  if (UUID.test(id)) return id;
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mahdar:${id}`)));
  const hex = Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}

/** Adds meetings to the database, replacing only those that are already there under the same id. */
export async function importData(source: Content, into: Content, lang: Lang) {
  const ids = new Map<string, string>([["", ""]]);
  const everyId = [
    ...source.people, ...source.meetings,
    ...source.meetings.flatMap((m) => [...m.participants, ...m.agenda, ...m.docs, ...m.recs, ...m.proposals, ...m.dates, ...(m.comments ?? [])]),
  ].map((x) => x.id);
  await Promise.all(everyId.map(async (id) => ids.set(id, await toUuid(id))));
  const id = (old: string) => ids.get(old) ?? "";
  const text = (v: Txt) => pick(v, lang);
  const human = <T extends Person>(p: T): T => ({ ...p, id: id(p.id), name: text(p.name), title: text(p.title), dept: text(p.dept) });

  const votes = (d: Votable) => d.votes?.map((v) => ({ ...v, personId: id(v.personId) }));

  const people = new Map([...source.meetings.flatMap((m) => m.participants), ...source.people].map((p) => [id(p.id), human(p)]));
  for (const p of people.values()) addPerson({ id: p.id, name: p.name, title: p.title, dept: p.dept, email: p.email });

  const placed: Meeting[] = [...into.meetings];
  // Oldest first, so a topic exists before the meeting that continues it.
  for (const m of [...source.meetings].sort(byDate)) {
    const newId = id(m.id);
    const taken = placed.some((x) => x.ref === m.ref && x.id !== newId);
    const saved: Meeting = {
      ...m, id: newId, quorum: m.quorum ?? "majority", ref: taken ? nextRef(placed, m.date) : m.ref,
      title: text(m.title), purpose: text(m.purpose), building: text(m.building), room: text(m.room), notes: text(m.notes),
      participants: m.participants.map(human),
      agenda: m.agenda.map((a) => ({
        ...a, id: id(a.id), title: text(a.title), discussion: text(a.discussion), presenterId: id(a.presenterId),
        carriedFrom: a.carriedFrom && id(a.carriedFrom.itemId) ? { meetingId: id(a.carriedFrom.meetingId), itemId: id(a.carriedFrom.itemId) } : undefined,
      })),
      docs: m.docs.map((d) => ({ ...d, id: id(d.id), title: text(d.title), ownerId: id(d.ownerId) })),
      recs: m.recs.map((r) => ({ ...r, id: id(r.id), text: text(r.text), ownerId: id(r.ownerId), votes: votes(r) })),
      proposals: m.proposals.map((p) => ({ ...p, id: id(p.id), text: text(p.text), byId: id(p.byId), votes: votes(p) })),
      dates: m.dates.map((d) => ({ ...d, id: id(d.id), title: text(d.title) })),
      comments: m.comments?.map((c) => ({ ...c, id: id(c.id), topicId: id(c.topicId), body: text(c.body), reply: text(c.reply) })),
    };
    const at = placed.findIndex((x) => x.id === newId);
    if (at < 0) placed.push(saved);
    else placed[at] = saved;
    importMeeting(saved);
  }
  await saveNow();
  await reload();
}
