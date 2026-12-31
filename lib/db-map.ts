import type { AgendaItem, Comment, Data, KeyDate, Meeting, News, Notice, Participant, Person, Proposal, Recommendation, Txt, UnsignRequest, Via, Vote } from "./types";

/* Turns database rows into the site's meeting objects, and back. */

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const clock = (v: unknown) => str(v).slice(0, 5);
const rows = (v: unknown) => (Array.isArray(v) ? (v as Row[]) : []);
/** The database holds one language per text. */
const plain = (v: Txt) => (typeof v === "string" ? v : v.ar || v.en);
const orNull = (v: Txt | null) => (v && plain(v)) || null;

export function toPerson(r: Row): Person {
  return { id: str(r.id), name: str(r.name), title: str(r.job_title), dept: str(r.department), email: str(r.email), hasAccount: !!r.has_account };
}
export function fromPerson(p: Person) {
  return { id: p.id, name: plain(p.name), job_title: orNull(p.title), department: orNull(p.dept), email: orNull(p.email) };
}

function toMeeting(r: Row, people: Map<string, Person>, topicHome: Map<string, string>): Meeting {
  const decisions = rows(r.decisions);
  const votes = rows(r.votes);
  const ballots = (d: Row) => ({
    voting: !!d.voting,
    votes: votes.filter((v) => v.decision_id === d.id).map((v): Vote => ({ personId: str(v.person_id), choice: v.choice as Vote["choice"], via: v.cast_via as Vote["via"] })),
  });
  const kind = (k: string) => decisions.filter((d) => d.kind === k);
  return {
    id: str(r.id), version: Number(r.version), canManage: !!r.can_manage, isPrivate: !!r.is_private, ref: str(r.ref), rev: Number(r.revision), title: str(r.title), type: r.type as Meeting["type"], purpose: str(r.purpose),
    date: str(r.meeting_date), time: clock(r.start_time), duration: Number(r.duration_minutes), quorum: (r.quorum as Meeting["quorum"]) ?? "majority", mode: r.mode as Meeting["mode"],
    building: str(r.building), room: str(r.room), link: str(r.online_link), notes: str(r.notes), nextDate: str(r.next_meeting_date),
    chairSignature: (r.chair_signature as string) ?? null, secretarySignature: (r.secretary_signature as string) ?? null,
    chairSignedVia: (r.chair_signed_via as Via) ?? null, secretarySignedVia: (r.secretary_signed_via as Via) ?? null,
    chairSignedAt: (r.chair_signed_at as string) ?? null, secretarySignedAt: (r.secretary_signed_at as string) ?? null,
    reviewAt: (r.review_at as string) ?? null, archivedAt: (r.archived_at as string) ?? null,
    participants: rows(r.participants).map((p): Participant => ({
      id: str(p.person_id), name: str(p.name), title: str(p.job_title), dept: str(p.department), email: people.get(str(p.person_id))?.email ?? "",
      hasAccount: !!people.get(str(p.person_id))?.hasAccount,
      role: p.role as Participant["role"], rsvp: p.reply as Participant["rsvp"], rsvpNote: str(p.reply_note),
      notices: p.notice_at
        ? [{ kind: p.notice_kind as Notice["kind"], channel: p.notice_channel as Notice["channel"], at: str(p.notice_at), rev: Number(p.notice_revision) }]
        : [],
      presence: (p.presence as Participant["presence"]) ?? null, arrivedAt: clock(p.arrived_at), signature: (p.signature as string) ?? null,
      signedVia: (p.signed_via as Via) ?? null, signedAt: (p.signed_at as string) ?? null,
      minutesState: (p.minutes_state as Participant["minutesState"]) ?? null, minutesSignature: (p.minutes_signature as string) ?? null, minutesAt: (p.minutes_at as string) ?? null,
    })),
    agenda: rows(r.agenda_items).map((a): AgendaItem => {
      const from = str(a.carried_from_id);
      const home = topicHome.get(from);
      return {
        id: str(a.id), title: str(a.title), minutes: Number(a.minutes), presenterId: str(a.speaker_id), discussion: str(a.discussion),
        outcome: (a.outcome as AgendaItem["outcome"]) ?? null, ...(home ? { carriedFrom: { meetingId: home, itemId: from } } : {}),
      };
    }),
    docs: rows(r.documents).map((d) => ({
      id: str(d.id), title: str(d.title), ownerId: str(d.prepared_by_id), required: !!d.is_required, ready: !!d.is_ready, link: str(d.link),
      file: d.file_name ? { name: str(d.file_name), size: Number(d.file_size) } : null,
    })),
    recs: kind("recommendation").map((d): Recommendation => ({
      id: str(d.id), text: str(d.text), ownerId: str(d.person_id), due: str(d.due_date), status: d.status as Recommendation["status"],
      priority: d.priority === "high" ? "high" : "normal", ...ballots(d),
    })),
    proposals: kind("proposal").map((d): Proposal => ({ id: str(d.id), text: str(d.text), byId: str(d.person_id), state: d.status as Proposal["state"], ...ballots(d) })),
    dates: kind("date").map((d): KeyDate => ({ id: str(d.id), title: str(d.text), state: d.status as KeyDate["state"], date: str(d.due_date) })),
    comments: rows(r.comments).map((c): Comment => ({
      id: str(c.id), topicId: str(c.agenda_item_id), author: str(c.author_name), isMine: !!c.is_mine, body: str(c.body), state: c.state as Comment["state"], reply: str(c.reply), at: str(c.created_at),
    })),
  };
}

export function toData(raw: unknown): Data {
  const source = raw as Row;
  const people = rows(source.people).map(toPerson);
  const meetings = rows(source.meetings);
  const byId = new Map(people.map((p) => [p.id, p]));
  const me = (source.me ?? {}) as Row;
  const topicHome = new Map(meetings.flatMap((m) => rows(m.agenda_items).map((a) => [str(a.id), str(m.id)] as const)));
  const bookings = rows(source.bookings).map((b) => ({ date: str(b.date), time: clock(b.time), duration: Number(b.duration), building: str(b.building), room: str(b.room) }));
  const notices = rows(source.notices).map((n): News => ({
    id: Number(n.id), kind: n.kind as News["kind"], meetingId: str(n.meeting_id), title: str(n.title), actor: str(n.actor_name), detail: str(n.detail), at: str(n.at), isRead: !!n.is_read,
  }));
  const requests = rows(source.requests).map((q): UnsignRequest => ({
    id: str(q.id), meetingId: str(q.meeting_id), title: str(q.title), ref: str(q.ref), personId: str(q.person_id), personName: str(q.person_name), reason: str(q.reason), askedBy: str(q.asked_name), at: str(q.asked_at),
  }));
  return { people, bookings, notices, requests, meetings: meetings.map((m) => toMeeting(m, byId, topicHome)), me: { personId: str(me.person_id), isAdmin: !!me.is_admin, canWrite: !!me.can_write } };
}

export function fromMeeting(m: Meeting) {
  return {
    meeting: {
      id: m.id, ref: m.ref, revision: m.rev, title: plain(m.title), is_private: !!m.isPrivate, type: m.type, purpose: orNull(m.purpose), meeting_date: m.date, start_time: m.time,
      duration_minutes: m.duration, quorum: m.quorum, mode: m.mode, building: m.mode === "online" ? orNull(m.building) : plain(m.building),
      room: m.mode === "online" ? orNull(m.room) : plain(m.room), online_link: m.mode === "inPerson" ? orNull(m.link) : m.link, notes: orNull(m.notes),
      next_meeting_date: m.nextDate || null, chair_signature: m.chairSignature, secretary_signature: m.secretarySignature,
      chair_signed_via: m.chairSignedVia ?? null, secretary_signed_via: m.secretarySignedVia ?? null,
      chair_signed_at: m.chairSignedAt ?? null, secretary_signed_at: m.secretarySignedAt ?? null, review_at: m.reviewAt ?? null, archived_at: m.archivedAt,
    },
    participants: m.participants.map((p) => {
      const last = p.notices.at(-1);
      return {
        person_id: p.id, name: plain(p.name), job_title: orNull(p.title), department: orNull(p.dept), role: p.role, reply: p.rsvp, reply_note: orNull(p.rsvpNote ?? null),
        notice_kind: last?.kind ?? null, notice_channel: last ? (last.channel === "calendar" ? "copy" : last.channel) : null,
        notice_at: last?.at ?? null, notice_revision: last?.rev ?? null, presence: p.presence, arrived_at: p.arrivedAt || null, signature: p.signature,
        signed_via: p.signedVia ?? null, signed_at: p.signedAt ?? null, minutes_state: p.minutesState ?? null, minutes_signature: p.minutesSignature ?? null, minutes_at: p.minutesAt ?? null,
      };
    }),
    agenda_items: m.agenda.map((a, i) => ({
      id: a.id, position: i + 1, title: plain(a.title), minutes: Math.max(1, a.minutes), speaker_id: a.presenterId || null,
      discussion: orNull(a.discussion), outcome: a.outcome, carried_from_id: a.carriedFrom?.itemId ?? null,
    })),
    documents: m.docs.map((d) => ({
      id: d.id, title: plain(d.title), prepared_by_id: d.ownerId || null, is_required: d.required, is_ready: d.ready, link: d.link || null,
    })),
    decisions: [
      ...m.recs.map((r) => ({ id: r.id, kind: "recommendation", text: plain(r.text), person_id: r.ownerId || null, due_date: r.due || null, status: r.status, priority: r.priority, voting: !!r.voting })),
      ...m.proposals.map((p) => ({ id: p.id, kind: "proposal", text: plain(p.text), person_id: p.byId || null, due_date: null, status: p.state, priority: null, voting: !!p.voting })),
      ...m.dates.map((d) => ({ id: d.id, kind: "date", text: plain(d.title), person_id: null, due_date: d.date || null, status: d.state, priority: null, voting: false })),
    ].map((d, i) => ({ ...d, position: i + 1 })),
    // Read only when a copy is restored. A normal save leaves votes and comments as they are.
    votes: [...m.recs, ...m.proposals].flatMap((d) => (d.votes ?? []).map((v) => ({ decision_id: d.id, person_id: v.personId, choice: v.choice, cast_via: v.via }))),
    comments: (m.comments ?? []).map((c) => ({ id: c.id, agenda_item_id: c.topicId || null, author_name: c.author, body: plain(c.body), state: c.state, reply: orNull(c.reply), created_at: c.at })),
  };
}
