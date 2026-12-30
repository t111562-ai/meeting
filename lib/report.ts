import { attended, isOverdue, openTopics } from "./meeting";
import type { AgendaItem, Data, Meeting, Txt } from "./types";

/** What the archived meetings of a period achieved. */
export function report(data: Pick<Data, "meetings">, from: string, to: string) {
  const held = data.meetings.filter((m) => m.archivedAt && m.date >= from && m.date <= to);
  const seats = held.flatMap((m) => m.participants);
  const recs = held.flatMap((m) => m.recs.map((rec) => ({ meeting: m, rec })));
  const people = new Map<string, { id: string; name: Txt; invited: number; came: number }>();
  for (const p of seats) {
    const row = people.get(p.id) ?? { id: p.id, name: p.name, invited: 0, came: 0 };
    people.set(p.id, { ...row, invited: row.invited + 1, came: row.came + Number(attended(p)) });
  }
  const homes = new Map(data.meetings.flatMap((m) => m.agenda.map((a) => [a.id, a] as const)));
  /** How many times a topic was moved to a later meeting. */
  const moves = (a: AgendaItem) => {
    const seen = new Set([a.id]);
    let from = a.carriedFrom?.itemId;
    while (from && homes.has(from) && !seen.has(from)) {
      seen.add(from);
      from = homes.get(from)?.carriedFrom?.itemId;
    }
    return seen.size;
  };
  const inPeriod = new Set(held.map((m) => m.id));
  return {
    held,
    hours: Math.round(held.reduce((s, m) => s + m.duration, 0) / 6) / 10,
    attendance: seats.length ? Math.round((seats.filter(attended).length / seats.length) * 100) : null,
    recs: { all: recs.length, done: recs.filter((r) => r.rec.status === "done").length, overdue: recs.filter((r) => isOverdue(r.rec)) as { meeting: Meeting; rec: Meeting["recs"][number] }[] },
    people: [...people.values()].sort((a, b) => a.came / a.invited - b.came / b.invited || b.invited - a.invited),
    postponed: openTopics(data).filter((x) => inPeriod.has(x.meeting.id)).map((x) => ({ ...x, times: moves(x.item) })).sort((a, b) => b.times - a.times),
  };
}
