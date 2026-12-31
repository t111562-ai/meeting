import { beforeAll, describe, expect, it } from "vitest";
import { toData, fromMeeting } from "@/lib/db-map";
import { addDays, today } from "@/lib/format";
import { blankMeeting, toParticipant } from "@/lib/meeting";
import type { Meeting, Person } from "@/lib/types";
import { openDatabase } from "./database";

type Db = Awaited<ReturnType<typeof openDatabase>>;
let d: Db;
let admin: string, chair: string, member: string, other: string, waiting: string;
const id = () => crypto.randomUUID();
const people: Record<string, Person> = Object.fromEntries(["chair", "secretary", "member"].map((n) => [n, { id: id(), name: n, title: "", dept: "", email: "" }]));
const ink = "M10 10L20 20 30 30 40 40";

const data = async (user: string) => toData(await d.call(user, "get_data"));
const read = async (user: string, meetingId: string) => (await data(user)).meetings.find((m) => m.id === meetingId)!;
const save = async (user: string, m: Meeting) => (await d.call(user, "save_meeting", fromMeeting(m), m.version)) as { version: number; ref: string };
const draft = (): Meeting => ({
  ...blankMeeting(), id: id(), ref: "2026-001", title: "Made up", building: "B", room: "R", date: today(),
  participants: [toParticipant(people.chair, "chair"), toParticipant(people.secretary, "secretary"), toParticipant(people.member)],
  agenda: [{ id: id(), title: "Topic", minutes: 10, presenterId: "", discussion: "", outcome: null }],
  docs: [{ id: id(), title: "Paper", ownerId: people.member.id, required: true, ready: false, link: "", file: null }],
  recs: [{ id: id(), text: "Do it", ownerId: people.member.id, due: addDays(today(), 5), priority: "normal", status: "open" }],
});
const created = async (user = admin) => {
  const m = draft();
  await save(user, m);
  return read(admin, m.id);
};
const finished = async () => {
  let m = await created();
  await save(admin, { ...m, agenda: m.agenda.map((a) => ({ ...a, outcome: "done" as const })) });
  m = await read(admin, m.id);
  await d.call(chair, "sign_attendance", m.id, people.chair.id, ink);
  await d.call(chair, "sign_attendance", m.id, people.secretary.id, ink);
  await d.call(member, "sign_attendance", m.id, people.member.id, ink);
  await signBoth(m);
  return m;
};
/** Sends the minutes for approval, then the chair and the secretary sign. */
const signBoth = async (m: Meeting) => {
  await d.call(chair, "send_for_approval", m.id, m.version);
  for (const role of ["chair", "secretary"]) await d.call(chair, "sign_minutes", m.id, role, ink, m.version);
};
const news = async (user: string, meetingId: string) => (await data(user)).notices.filter((n) => n.meetingId === meetingId).map((n) => n.kind);

beforeAll(async () => {
  d = await openDatabase();
  admin = await d.signUp("admin");
  [chair, member, other, waiting] = [await d.signUp("chairman"), await d.signUp("memberman"), await d.signUp("otherman"), await d.signUp("waiting")];
  // The chair and "other" are managers, the member is an employee.
  for (const u of [chair, other]) await d.call(admin, "set_role", u, "manager");
  await d.call(admin, "set_role", member, "employee");
  for (const p of Object.values(people)) await d.call(admin, "save_person", { id: p.id, name: p.name });
  await d.call(admin, "link_account", chair, people.chair.id, false);
  await d.call(admin, "link_account", member, people.member.id, false);
});

describe("accounts", () => {
  it("makes only the first account an admin", async () => {
    const rows = (await d.db.query("select full_name from profiles where is_admin")).rows;
    expect(rows).toEqual([{ full_name: "admin" }]);
  });
  it("shows nothing to a waiting account or a visitor", async () => {
    await created();
    expect((await data(waiting)).meetings).toEqual([]);
    await expect(d.call(null, "get_data")).rejects.toThrow();
    await expect(save(waiting, draft())).rejects.toThrow("not_allowed");
    await expect(d.call(waiting, "save_person", { id: id(), name: "x" })).rejects.toThrow("not_allowed");
  });
  it("lets nobody approve themselves or read other profiles", async () => {
    await expect(d.as(waiting, "update profiles set is_approved = true")).rejects.toThrow("permission denied");
    await expect(d.call(waiting, "set_account", waiting, true, true)).rejects.toThrow("not_admin");
    await expect(d.call(chair, "link_account", chair, people.member.id, false)).rejects.toThrow("not_admin");
    expect(await d.as(chair, "select id from profiles")).toHaveLength(1);
  });
  it("keeps the last admin", async () => {
    await expect(d.call(admin, "delete_my_account")).rejects.toThrow("last_admin");
  });
  it("links one account to one person", async () => {
    await expect(d.call(admin, "link_account", other, people.member.id, false)).rejects.toThrow("taken");
    expect((await data(member)).me).toEqual({ personId: people.member.id, isAdmin: false, canWrite: false });
  });
});

describe("tables", () => {
  it.each(["people", "meetings", "participants", "agenda_items", "documents", "decisions"])("%s cannot be changed directly", async (table) => {
    for (const user of [chair, admin]) await expect(d.as(user, `delete from ${table}`)).rejects.toThrow("permission denied");
  });
  it("hides the history table", async () => {
    await expect(d.as(admin, "select * from meeting_log")).rejects.toThrow("permission denied");
  });
});

describe("changing a meeting", () => {
  it("is for the admin, and for a manager who made, chairs or records it", async () => {
    const m = await created();
    expect(m.canManage).toBe(true);
    expect((await read(chair, m.id)).canManage).toBe(true);
    expect((await read(member, m.id)).canManage).toBe(false);
    await expect(save(member, { ...m, title: "x" })).rejects.toThrow("not_allowed");
    await expect(d.call(member, "delete_meeting", m.id)).rejects.toThrow("not_allowed");
    await expect(d.call(member, "set_attendance", m.id, people.chair.id, "absent", null)).rejects.toThrow("not_allowed");
    await expect(d.call(member, "get_history", m.id)).rejects.toThrow("not_allowed");
    await save(chair, { ...m, title: "New title" });
    const own = await created(other);
    expect((await read(other, own.id)).canManage).toBe(true);
    expect(await read(other, m.id)).toBeUndefined();
  });
  it("shows an employee only the meetings they are named in, and no list of people", async () => {
    const m = await created();
    const without = { ...draft(), participants: m.participants.filter((p) => p.id !== people.member.id), docs: [], recs: [] };
    await save(admin, without);
    const mine = await data(member);
    expect(mine.meetings.every((x) => x.participants.some((p) => p.id === people.member.id))).toBe(true);
    expect(mine.meetings.map((x) => x.id)).toContain(m.id);
    expect(mine.people.map((p) => p.id)).toEqual([people.member.id]);
    expect(await d.as(member, "select 1 from meetings where id = $1", [without.id])).toEqual([]);
  });
  it("is closed to an employee, even one who chairs, but the chair still signs", async () => {
    await d.call(admin, "set_role", chair, "employee");
    try {
      await expect(save(chair, draft())).rejects.toThrow("not_allowed");
      await expect(d.call(chair, "save_person", { id: id(), name: "x" })).rejects.toThrow("not_allowed");
      let m = await created();
      await save(admin, { ...m, agenda: m.agenda.map((a) => ({ ...a, outcome: "done" as const })) });
      m = await read(chair, m.id);
      expect(m.canManage).toBe(false);
      await expect(save(chair, { ...m, title: "x" })).rejects.toThrow("not_allowed");
      for (const p of Object.values(people)) await d.call(admin, "set_attendance", m.id, p.id, "present", "10:00");
      await expect(d.call(chair, "send_for_approval", m.id, m.version)).rejects.toThrow("not_allowed");
      await d.call(admin, "send_for_approval", m.id, m.version);
      await expect(d.call(chair, "sign_minutes", m.id, "secretary", ink, m.version)).rejects.toThrow("not_allowed");
      await d.call(chair, "sign_minutes", m.id, "chair", ink, m.version);
      expect(await read(admin, m.id)).toMatchObject({ chairSignature: ink, chairSignedVia: "account", chairSignedAt: expect.any(String) });
    } finally {
      await d.call(admin, "set_role", chair, "manager");
    }
  });
  it("lets only an admin choose roles", async () => {
    await expect(d.call(other, "set_role", member, "manager")).rejects.toThrow("not_admin");
    await expect(d.call(admin, "set_role", admin, "employee")).rejects.toThrow("own_account");
    await expect(d.call(admin, "set_role", member, "king")).rejects.toThrow("invalid");
    await expect(d.as(member, "update profiles set is_manager = true")).rejects.toThrow("permission denied");
  });
  it("refuses a save based on an old copy, and accepts the same save twice", async () => {
    const m = await created();
    await save(admin, { ...m, title: "First" });
    await save(admin, { ...m, title: "First" });
    await expect(save(chair, { ...m, title: "Second" })).rejects.toThrow("stale");
    expect((await read(admin, m.id)).title).toBe("First");
    expect((await read(admin, m.id)).version).toBe(m.version + 1);
  });
  it("never overwrites replies, attendance or progress", async () => {
    const m = await created();
    await d.call(member, "set_reply", m.id, people.member.id, "yes");
    await d.call(chair, "set_attendance", m.id, people.member.id, "late", "10:05");
    await d.call(member, "set_progress", m.recs[0].id, "progress");
    await save(admin, { ...m, title: "Later" });
    const after = await read(admin, m.id);
    expect(after.participants.find((p) => p.id === people.member.id)).toMatchObject({ rsvp: "yes", presence: "late", arrivedAt: "10:05" });
    expect(after.recs[0].status).toBe("progress");
  });
  it("cannot reach rows of another meeting", async () => {
    const [a, b] = [await created(), await created(other)];
    await save(other, { ...b, agenda: [{ ...a.agenda[0], title: "Stolen" }], recs: [{ ...a.recs[0], text: "Stolen" }] });
    const after = await read(admin, a.id);
    expect([after.agenda[0].title, after.recs[0].text]).toEqual(["Topic", "Do it"]);
  });
  it("gives every meeting its own number", async () => {
    const refs = [await created(), await created(), await created()].map((m) => m.ref);
    expect(new Set(refs).size).toBe(3);
  });
  it("refuses unsafe links", async () => {
    const m = await created();
    await expect(save(admin, { ...m, docs: [{ ...m.docs[0], link: "javascript:alert(1)" }] })).rejects.toThrow("invalid");
  });
});

describe("replies and signatures", () => {
  it("lets people reply only for themselves", async () => {
    const m = await created();
    await d.call(member, "set_reply", m.id, people.member.id, "no");
    await expect(d.call(member, "set_reply", m.id, people.chair.id, "no")).rejects.toThrow("not_allowed");
    await expect(d.call(other, "set_reply", m.id, people.member.id, "yes")).rejects.toThrow("missing");
    await d.call(member, "set_reply", m.id, people.member.id, "postpone", " Next week ");
    expect((await read(admin, m.id)).participants.find((p) => p.id === people.member.id)).toMatchObject({ rsvp: "postpone", rsvpNote: "Next week" });
    await d.call(member, "set_reply", m.id, people.member.id, "yes", "ignored");
    expect((await read(admin, m.id)).participants.find((p) => p.id === people.member.id)).toMatchObject({ rsvp: "yes", rsvpNote: "" });
    await expect(d.call(member, "set_reply", m.id, people.member.id, "maybe")).rejects.toThrow("participants_reply_check");
  });
  it("lets nobody sign for a person who has an account", async () => {
    const m = await created();
    for (const user of [admin, chair]) await expect(d.call(user, "sign_attendance", m.id, people.member.id, ink)).rejects.toThrow("own_signature");
    await expect(d.call(other, "sign_attendance", m.id, people.member.id, ink)).rejects.toThrow("missing");
    await expect(d.call(admin, "sign_minutes", m.id, "chair", ink, m.version)).rejects.toThrow("own_signature");
    await d.call(member, "sign_attendance", m.id, people.member.id, ink);
    await d.call(chair, "sign_attendance", m.id, people.secretary.id, ink);
    const after = await read(admin, m.id);
    expect(after.participants.find((p) => p.id === people.member.id)).toMatchObject({ signedVia: "account", presence: "present" });
    expect(after.participants.find((p) => p.id === people.secretary.id)).toMatchObject({ signedVia: "device" });
  });
  it("refuses drawings that are not a drawing, and signing before the day", async () => {
    const m = await created();
    await expect(d.call(member, "sign_attendance", m.id, people.member.id, "<script>alert(1)</script>")).rejects.toThrow("invalid");
    await expect(d.call(member, "sign_attendance", m.id, people.member.id, "paper")).rejects.toThrow("not_allowed");
    await save(admin, { ...m, date: addDays(today(), 3) });
    await expect(d.call(member, "sign_attendance", m.id, people.member.id, ink)).rejects.toThrow("invalid");
  });
});

describe("approving the minutes", () => {
  const sent = async () => {
    let m = await created();
    await save(admin, { ...m, agenda: m.agenda.map((a) => ({ ...a, outcome: "done" as const })) });
    m = await read(admin, m.id);
    for (const p of Object.values(people)) await d.call(admin, "set_attendance", m.id, p.id, "present", "10:00");
    await d.call(admin, "send_for_approval", m.id, m.version);
    return read(admin, m.id);
  };
  it("starts when the finished minutes are sent, and starts over when they change", async () => {
    const m = await created();
    await expect(d.call(chair, "send_for_approval", m.id, m.version)).rejects.toThrow("incomplete");
    await expect(d.call(chair, "sign_minutes", m.id, "chair", ink, m.version)).rejects.toThrow("not_sent");
    await expect(d.call(member, "approve_minutes", m.id, ink, m.version)).rejects.toThrow("not_allowed");
    const s = await sent();
    expect(s.reviewAt).toBeTruthy();
    await save(admin, { ...s, notes: "changed" });
    expect((await read(admin, s.id)).reviewAt).toBeNull();
    await expect(d.call(chair, "sign_minutes", s.id, "chair", ink, s.version)).rejects.toThrow("stale");
  });
  it("is done by each member from their own account", async () => {
    const m = await sent();
    await expect(d.call(admin, "approve_minutes", m.id, ink, m.version)).rejects.toThrow("not_allowed");
    await expect(d.call(chair, "approve_minutes", m.id, ink, m.version)).rejects.toThrow("not_allowed");
    await expect(d.call(member, "approve_minutes", m.id, "paper", m.version)).rejects.toThrow("not_allowed");
    await d.call(member, "approve_minutes", m.id, ink, m.version);
    await d.call(member, "approve_minutes", m.id, ink, m.version);
    expect((await read(admin, m.id)).participants.find((p) => p.id === people.member.id)).toMatchObject({ minutesState: "approved", minutesSignature: ink, minutesAt: expect.any(String) });
    await expect(d.call(member, "ask_changes", id(), m.id, null, "Too late", m.version)).rejects.toThrow("signed");
  });
  it("can be answered with a request for changes, which blocks the archive until it is answered", async () => {
    const m = await sent();
    const item = id();
    await expect(d.call(member, "ask_changes", item, m.id, null, " ", m.version)).rejects.toThrow("invalid");
    await expect(d.call(other, "ask_changes", item, m.id, null, "x", m.version)).rejects.toThrow("missing");
    await d.call(member, "ask_changes", item, m.id, m.agenda[0].id, "The date is wrong", m.version);
    await d.call(member, "ask_changes", item, m.id, m.agenda[0].id, "The date is wrong", m.version);
    const now = await read(admin, m.id);
    expect(now.participants.find((p) => p.id === people.member.id)!.minutesState).toBe("changes");
    expect(now.comments).toHaveLength(1);
    await save(admin, { ...now, notes: "Fixed" });
    const fixed = await read(admin, m.id);
    expect(fixed.participants.find((p) => p.id === people.member.id)!.minutesState).toBeNull();
    await expect(d.call(admin, "send_for_approval", m.id, fixed.version)).rejects.toThrow("incomplete");
    await d.call(admin, "answer_comment", item, "accepted", "Done");
    await d.call(admin, "send_for_approval", m.id, fixed.version);
  });
});

describe("signatures are locked", () => {
  it("against edits, attendance, votes, signing again and deleting", async () => {
    const m = await finished();
    for (const user of [chair, admin]) {
      await expect(save(user, { ...m, notes: "changed" })).rejects.toThrow("signed");
      await expect(d.call(user, "set_attendance", m.id, people.member.id, "late", "10:00")).rejects.toThrow("signed");
      await expect(d.call(user, "set_attendance", m.id, people.member.id, "absent", null)).rejects.toThrow("signed");
    }
    await expect(d.call(chair, "sign_minutes", m.id, "chair", `${ink} 50 50`, m.version)).rejects.toThrow("signed");
    await expect(d.call(member, "sign_attendance", m.id, people.member.id, `${ink} 50 50`)).rejects.toThrow("signed");
    await expect(d.call(chair, "delete_meeting", m.id)).rejects.toThrow("signed");
    expect(await read(admin, m.id)).toMatchObject({ chairSignature: ink, secretarySignature: ink });
  });
  it("keep a signed person on the sheet, with the same name and date", async () => {
    const m = await created();
    await d.call(member, "sign_attendance", m.id, people.member.id, ink);
    await expect(d.call(admin, "set_attendance", m.id, people.member.id, "absent", null)).rejects.toThrow("signed");
    await d.call(chair, "set_attendance", m.id, people.member.id, "late", "10:10");
    const now = await read(admin, m.id);
    for (const change of [
      { participants: now.participants.filter((p) => p.id !== people.member.id), docs: [], recs: [] }, { date: addDays(today(), 1) },
      { participants: now.participants.map((p) => (p.id === people.member.id ? { ...p, name: "Someone else" } : p)) },
    ]) await expect(save(chair, { ...now, ...change })).rejects.toThrow("signed");
    await save(chair, { ...now, notes: "The minutes are still being written" });
    expect((await read(admin, m.id)).participants.find((p) => p.id === people.member.id)!.signature).toBe(ink);
  });
  it("and are removed only once an admin agrees", async () => {
    const m = await finished();
    const [first, second] = [id(), id()];
    await expect(d.call(chair, "ask_unsign", first, m.id, null, "x")).rejects.toThrow("invalid");
    await expect(d.call(other, "ask_unsign", first, m.id, null, "A reason")).rejects.toThrow("missing");
    await expect(d.call(member, "ask_unsign", first, m.id, null, "Not my signature")).rejects.toThrow("not_allowed");
    await expect(d.call(member, "ask_unsign", first, m.id, people.chair.id, "Not my signature")).rejects.toThrow("not_allowed");
    await d.call(chair, "ask_unsign", first, m.id, null, "Wrong date");
    await expect(d.call(chair, "ask_unsign", id(), m.id, null, "Again")).rejects.toThrow("already_asked");
    expect((await read(admin, m.id)).chairSignature).toBe(ink);
    expect((await data(admin)).requests.find((r) => r.id === first)).toMatchObject({ meetingId: m.id, personId: "", reason: "Wrong date", askedBy: "chairman" });
    expect((await data(other)).requests).toEqual([]);
    for (const user of [chair, member]) await expect(d.call(user, "answer_unsign", first, true)).rejects.toThrow("not_admin");
    await d.call(admin, "answer_unsign", first, false);
    expect((await read(admin, m.id)).chairSignature).toBe(ink);
    await d.call(chair, "ask_unsign", second, m.id, null, "Wrong date, really");
    await d.call(admin, "answer_unsign", second, true);
    await expect(d.call(admin, "answer_unsign", second, true)).rejects.toThrow("missing");
    const open = await read(admin, m.id);
    expect(open).toMatchObject({ chairSignature: null, secretarySignature: null, reviewAt: null });
    expect(open.participants.every((p) => p.signature)).toBe(true);
    await save(chair, { ...open, notes: "Corrected" });
    expect(await news(chair, m.id)).toEqual(expect.arrayContaining(["unsign_yes", "unsign_no", "unsigned"]));
    const log = ((await d.call(admin, "get_history", m.id)) as { action: string }[]).map((l) => l.action);
    expect(log).toEqual(expect.arrayContaining(["unsign_ask", "unsign_no", "unsigned"]));
  });
  it("one attendance signature at a time, and at once for an admin", async () => {
    const m = await created();
    await d.call(member, "sign_attendance", m.id, people.member.id, ink);
    const item = id();
    await d.call(member, "ask_unsign", item, m.id, people.member.id, "I left early");
    await d.call(admin, "answer_unsign", item, true);
    expect((await read(admin, m.id)).participants.find((p) => p.id === people.member.id)).toMatchObject({ signature: null, presence: "present" });
    await d.call(member, "sign_attendance", m.id, people.member.id, ink);
    await d.call(admin, "ask_unsign", id(), m.id, people.member.id, "Signed by mistake");
    expect((await read(admin, m.id)).participants.find((p) => p.id === people.member.id)!.signature).toBeNull();
    await d.call(chair, "set_attendance", m.id, people.member.id, "absent", null);
  });
  it("tell the admin nothing but the number of a private meeting", async () => {
    const m = { ...draft(), isPrivate: true };
    await save(chair, m);
    await d.call(member, "sign_attendance", m.id, people.member.id, ink);
    await d.call(chair, "ask_unsign", id(), m.id, people.member.id, "Not here");
    const request = (await data(admin)).requests.find((r) => r.meetingId === m.id)!;
    expect(request.title).toBe("");
    const notice = (await data(admin)).notices.find((n) => n.kind === "unsign_ask" && n.detail === "Not here")!;
    expect([notice.meetingId, notice.title]).toEqual(["", request.ref]);
    await d.call(admin, "answer_unsign", request.id, true);
    expect((await read(chair, m.id)).participants.find((p) => p.id === people.member.id)!.signature).toBeNull();
  });
});

describe("notifications", () => {
  it("reach the people a change concerns, and not the one who made it", async () => {
    const m = await created();
    expect([await news(member, m.id), await news(admin, m.id), await news(other, m.id)]).toEqual([["invited"], [], []]);
    expect((await read(admin, m.id)).participants.find((p) => p.id === people.member.id)!.notices).toMatchObject([{ kind: "invite", channel: "site" }]);
    await save(admin, { ...m, room: "Other", rev: m.rev + 1 });
    expect((await news(member, m.id))[0]).toBe("changed");
    await d.call(member, "set_reply", m.id, people.member.id, "no", "Busy");
    await d.call(member, "set_reply", m.id, people.member.id, "postpone", "Next week");
    const replies = (await data(chair)).notices.filter((n) => n.meetingId === m.id && n.kind === "replied");
    expect(replies).toMatchObject([{ detail: "postpone\nNext week", actor: "memberman", isRead: false }]);
    await d.call(chair, "read_notices", [replies[0].id]);
    expect((await data(chair)).notices.find((n) => n.id === replies[0].id)!.isRead).toBe(true);
    await d.call(chair, "log_notice", m.id, [people.member.id], "reminder", "site");
    expect((await news(member, m.id))[0]).toBe("reminder");
    await d.call(member, "read_notices", null);
    expect((await data(member)).notices.every((n) => n.isRead)).toBe(true);
    await expect(d.as(member, "select * from notifications")).rejects.toThrow("permission denied");
    await expect(d.as(admin, "select * from signature_requests")).rejects.toThrow("permission denied");
  });
  it("follow the minutes to the archive", async () => {
    const m = await finished();
    expect(await news(member, m.id)).toContain("review");
    expect(await news(admin, m.id)).toContain("approved");
    await d.call(chair, "archive_meeting", m.id);
    expect(await news(member, m.id)).toEqual(expect.arrayContaining(["archived", "task"]));
    await d.call(member, "set_progress", m.recs[0].id, "done");
    expect((await data(chair)).notices[0]).toMatchObject({ kind: "progress", detail: "done\nDo it" });
  });
  it("say when a coming meeting is cancelled, and nothing more about one the person left", async () => {
    const m = await created();
    await save(admin, { ...m, participants: m.participants.filter((p) => p.id !== people.member.id), docs: [], recs: [] });
    expect(await news(member, m.id)).toEqual([]);
    const next = await created();
    await d.call(admin, "delete_meeting", next.id);
    expect((await data(member)).notices[0]).toMatchObject({ kind: "cancelled", detail: "Made up", meetingId: "" });
  });
});

describe("the archive", () => {
  it("refuses unfinished minutes", async () => {
    const m = await created();
    await expect(d.call(admin, "archive_meeting", m.id)).rejects.toThrow("incomplete");
  });
  it("locks archived minutes for everyone, but progress continues", async () => {
    const m = await finished();
    await d.call(chair, "archive_meeting", m.id);
    const locked = await read(admin, m.id);
    expect(locked.archivedAt).toBeTruthy();
    await expect(save(admin, { ...locked, title: "x" })).rejects.toThrow("locked");
    await expect(d.call(admin, "delete_meeting", m.id)).rejects.toThrow("locked");
    await expect(d.call(admin, "set_attendance", m.id, people.member.id, "absent", null)).rejects.toThrow("locked");
    await expect(d.call(member, "set_reply", m.id, people.member.id, "no")).rejects.toThrow("locked");
    await expect(d.call(member, "set_document_ready", m.docs[0].id, true)).rejects.toThrow("not_allowed");
    await d.call(member, "set_progress", m.recs[0].id, "done");
    await expect(d.call(other, "set_progress", m.recs[0].id, "open")).rejects.toThrow("missing");
    for (const user of [member, chair]) await expect(d.call(user, "reopen_meeting", m.id, "a reason")).rejects.toThrow("not_allowed");
    await expect(d.call(admin, "reopen_meeting", m.id, " ")).rejects.toThrow("invalid");
    await expect(d.call(admin, "ask_unsign", id(), m.id, people.member.id, "One signature")).rejects.toThrow("locked");
    const ask = id();
    await d.call(chair, "ask_unsign", ask, m.id, null, "Wrong date");
    expect((await read(admin, m.id)).archivedAt).toBeTruthy();
    await d.call(admin, "answer_unsign", ask, true);
    expect(await read(admin, m.id)).toMatchObject({ archivedAt: null, chairSignature: null });
    const log = (await d.call(chair, "get_history", m.id)) as { action: string; detail: string }[];
    expect(log[0]).toMatchObject({ action: "unsigned", detail: "Wrong date" });
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(["created", "edited", "signed", "approved", "archived"]));
  });
  it("keeps the history of a deleted meeting", async () => {
    const m = await created();
    await d.call(chair, "delete_meeting", m.id);
    const log = (await d.call(admin, "get_history", null)) as { action: string; meeting_id: string }[];
    expect(log[0]).toMatchObject({ action: "deleted", meeting_id: m.id });
    await expect(d.call(chair, "get_history", null)).rejects.toThrow("not_allowed");
  });
});

describe("profile photos", () => {
  const add = (user: string, path: string) => d.as(user, "insert into storage.objects (bucket_id, name) values ('avatars', $1)", [path]);
  const seen = async (user: string | null, path: string) => (await d.as(user, "select 1 from storage.objects where name = $1", [path])).length;
  const set = (user: string, owner: string, path: string | null) => d.as(user, "update public.profiles set photo = $2 where id = $1 returning id", [owner, path]);
  it("are seen by their owner and the admins only", async () => {
    const path = `${member}/${id()}.jpg`;
    await expect(add(other, path)).rejects.toThrow("row-level security");
    await expect(add(admin, path)).rejects.toThrow("row-level security");
    await add(member, path);
    expect([await seen(member, path), await seen(admin, path), await seen(other, path), await seen(chair, path), await seen(waiting, path)]).toEqual([1, 1, 0, 0, 0]);
    expect(await set(member, member, path)).toHaveLength(1);
    expect(await set(other, member, null)).toHaveLength(0);
    await expect(set(other, other, path)).rejects.toThrow("profiles_own_photo");
    const { accounts } = await d.call(admin, "list_accounts") as { accounts: { id: string; photo: string | null }[] };
    expect(accounts.find((a) => a.id === member)!.photo).toBe(path);
    expect(JSON.stringify(await d.call(other, "get_data"))).not.toContain(path);
    for (const user of [other, admin]) await d.as(user, "delete from storage.objects where name = $1", [path]);
    expect(await seen(member, path)).toBe(1);
    await set(member, member, null);
    await d.as(member, "delete from storage.objects where name = $1", [path]);
    expect(await seen(admin, path)).toBe(0);
  });
  it("cannot pile up or use other names", async () => {
    await expect(add(waiting, `${waiting}/a.html`)).rejects.toThrow("row-level security");
    for (let i = 0; i < 5; i++) await add(waiting, `${waiting}/${id()}.jpg`);
    await expect(add(waiting, `${waiting}/${id()}.jpg`)).rejects.toThrow("row-level security");
  });
});

describe("files", () => {
  const upload = (user: string, path: string) => d.as(user, "insert into storage.objects (bucket_id, name) values ('documents', $1)", [path]);
  it("are added by the preparer or an organiser only", async () => {
    const m = await created();
    const path = `${m.id}/${m.docs[0].id}/${id()}.pdf`;
    await expect(upload(other, path)).rejects.toThrow("row-level security");
    await upload(member, path);
    await expect(d.call(other, "set_document_file", m.docs[0].id, path, "a.pdf", 10)).rejects.toThrow("not_allowed");
    await expect(d.call(member, "set_document_file", m.docs[0].id, `${m.id}/${m.docs[0].id}/${id()}.pdf`, "a.pdf", 10)).rejects.toThrow("invalid");
    await d.call(member, "set_document_file", m.docs[0].id, path, "تقرير.pdf", 10);
    expect((await read(chair, m.id)).docs[0]).toMatchObject({ ready: true, file: { name: "تقرير.pdf", size: 10 } });
    expect(await d.call(waiting, "get_document_file", m.docs[0].id)).toBeNull();
    // An attached file stays; once detached it can be cleaned up.
    await d.as(admin, "delete from storage.objects where name = $1", [path]);
    expect(await d.as(chair, "select name from storage.objects where name = $1", [path])).toHaveLength(1);
    expect(await d.as(other, "select name from storage.objects where name = $1", [path])).toHaveLength(0);
    await save(admin, await read(admin, m.id));
    expect((await read(admin, m.id)).docs[0].file).not.toBeNull();
    expect(await d.call(member, "set_document_file", m.docs[0].id, null, null, null)).toBe(path);
    await d.as(member, "delete from storage.objects where name = $1", [path]);
    expect(await d.as(other, "select name from storage.objects where name = $1", [path])).toHaveLength(0);
  });
});

describe("restoring a backup", () => {
  it("is for the admin, and brings archived meetings back signed", async () => {
    const m = await finished();
    await d.call(chair, "archive_meeting", m.id);
    const copy = { ...(await read(admin, m.id)), id: id(), agenda: [], docs: [], recs: [] };
    await expect(d.call(chair, "import_meeting", fromMeeting(copy))).rejects.toThrow("not_allowed");
    await d.call(admin, "import_meeting", fromMeeting(copy));
    const back = await read(admin, copy.id);
    expect(back).toMatchObject({ chairSignature: ink, archivedAt: expect.any(String) });
    expect(back.participants.every((p) => p.signature)).toBe(true);
  });
});

describe("private meetings", () => {
  const hidden = async (user: string) => {
    const m = { ...draft(), isPrivate: true, date: addDays(today(), 1) };
    await save(user, m);
    return read(user, m.id);
  };
  it("are seen only by the creator and the participants, not by an admin", async () => {
    const m = await hidden(other);
    for (const user of [other, chair, member]) expect((await read(user, m.id)).isPrivate).toBe(true);
    expect(await read(admin, m.id)).toBeUndefined();
    for (const table of ["meetings", "participants", "agenda_items", "documents", "decisions"]) {
      const key = table === "meetings" ? "id" : "meeting_id";
      expect(await d.as(admin, `select 1 from ${table} where ${key} = $1`, [m.id])).toEqual([]);
      expect((await d.as(member, `select 1 from ${table} where ${key} = $1`, [m.id])).length).toBeGreaterThan(0);
    }
  });
  it("cannot be changed by an admin who is not in them", async () => {
    const m = await hidden(other);
    await expect(save(admin, { ...m, title: "x" })).rejects.toThrow("missing");
    await expect(d.call(admin, "delete_meeting", m.id)).rejects.toThrow("missing");
    await expect(d.call(admin, "set_privacy", m.id, false)).rejects.toThrow("not_allowed");
    await expect(d.call(admin, "import_meeting", fromMeeting({ ...m, isPrivate: false }))).rejects.toThrow("not_allowed");
    await expect(d.call(admin, "set_progress", m.recs[0].id, "done")).rejects.toThrow("missing");
    await expect(d.call(admin, "reopen_meeting", m.id, "a reason")).rejects.toThrow("not_allowed");
    await expect(d.call(admin, "set_document_ready", m.docs[0].id, true)).rejects.toThrow("not_allowed");
    await expect(d.call(member, "set_privacy", m.id, false)).rejects.toThrow("not_allowed");
    await d.call(member, "set_reply", m.id, people.member.id, "yes");
  });
  it("tell other writers only that the room is taken", async () => {
    await hidden(other);
    const seen = (await data(admin)).bookings;
    expect(seen).toContainEqual({ date: addDays(today(), 1), time: "10:00", duration: 60, building: "B", room: "R" });
    expect((await data(member)).bookings).toEqual([]);
    expect((await data(waiting)).bookings).toEqual([]);
  });
  it("keep their files and history to themselves, even after deletion", async () => {
    const m = await hidden(other);
    const path = `${m.id}/${m.docs[0].id}/${id()}.pdf`;
    await d.as(member, "insert into storage.objects (bucket_id, name) values ('documents', $1)", [path]);
    await d.call(member, "set_document_file", m.docs[0].id, path, "a.pdf", 10);
    const files = (user: string) => d.as(user, "select 1 from storage.objects where name = $1", [path]);
    expect([(await files(member)).length, (await files(admin)).length]).toEqual([1, 0]);
    expect(await d.call(admin, "get_document_file", m.docs[0].id)).toBeNull();
    const log = async () => ((await d.call(admin, "get_history", null)) as { meeting_id: string }[]).filter((l) => l.meeting_id === m.id);
    expect(await log()).toEqual([]);
    expect(((await d.call(chair, "get_history", m.id)) as unknown[]).length).toBeGreaterThan(0);
    await d.call(chair, "delete_meeting", m.id);
    expect(await log()).toEqual([]);
    expect([(await files(member)).length, (await files(admin)).length]).toEqual([0, 0]);
    await d.as(chair, "delete from storage.objects where name = $1", [path]);
    expect((await d.db.query("select 1 from storage.objects where name = $1", [path])).rows).toEqual([]);
  });
  it("can be opened and hidden again by those who run them, even when archived", async () => {
    const m = await finished();
    await d.db.query("update meetings set created_by = $2 where id = $1", [m.id, chair]);
    await d.call(chair, "archive_meeting", m.id);
    await d.call(chair, "set_privacy", m.id, true);
    expect(await read(admin, m.id)).toBeUndefined();
    expect((await read(member, m.id)).archivedAt).toBeTruthy();
    await d.call(chair, "set_privacy", m.id, false);
    expect(await read(admin, m.id)).toMatchObject({ isPrivate: false, chairSignature: ink });
  });
  it("stay private when a save says otherwise", async () => {
    const m = await hidden(other);
    await save(chair, { ...m, isPrivate: false, title: "New" });
    expect(await read(other, m.id)).toMatchObject({ isPrivate: true, title: "New" });
  });
});

describe("quorum and votes", () => {
  const voting = async () => {
    let m = await created();
    await save(admin, { ...m, recs: m.recs.map((r) => ({ ...r, voting: true })) });
    m = await read(admin, m.id);
    return { m, item: m.recs[0].id };
  };
  const here = (m: Meeting, ...names: string[]) => Promise.all(names.map((n) => d.call(admin, "set_attendance", m.id, people[n].id, "present", "10:00")));

  it("needs an open vote, a present member and a quorum", async () => {
    const { m, item } = await voting();
    await expect(d.call(member, "cast_vote", item, people.member.id, "for")).rejects.toThrow("invalid");
    await here(m, "member");
    await expect(d.call(member, "cast_vote", item, people.member.id, "for")).rejects.toThrow("no_quorum");
    await here(m, "chair");
    await d.call(member, "cast_vote", item, people.member.id, "for");
    expect((await read(chair, m.id)).recs[0].votes).toEqual([{ personId: people.member.id, choice: "for", via: "account" }]);
    const plain = await created();
    await here(plain, "chair", "member");
    await expect(d.call(member, "cast_vote", plain.recs[0].id, people.member.id, "for")).rejects.toThrow("invalid");
  });
  it("counts two thirds without guests", async () => {
    const { m, item } = await voting();
    await save(admin, { ...m, quorum: "two_thirds", participants: m.participants.map((p) => (p.id === people.member.id ? { ...p, role: "guest" as const } : p)) });
    await here(m, "chair", "member");
    await expect(d.call(chair, "cast_vote", item, people.chair.id, "for")).rejects.toThrow("no_quorum");
    await here(m, "secretary");
    await d.call(chair, "cast_vote", item, people.chair.id, "for");
    await expect(d.call(member, "cast_vote", item, people.member.id, "for")).rejects.toThrow("invalid");
  });
  it("lets nobody vote for others, or change a vote cast from an account", async () => {
    const { m, item } = await voting();
    await here(m, "chair", "member", "secretary");
    await expect(d.call(member, "cast_vote", item, people.chair.id, "for")).rejects.toThrow("not_allowed");
    await expect(d.call(other, "cast_vote", item, people.member.id, "for")).rejects.toThrow("missing");
    await d.call(chair, "cast_vote", item, people.member.id, "for");
    await d.call(member, "cast_vote", item, people.member.id, "against");
    await expect(d.call(chair, "cast_vote", item, people.member.id, "for")).rejects.toThrow("own_vote");
    await expect(d.as(member, "update votes set choice = 'for'")).rejects.toThrow("permission denied");
  });
  it("are cleared by new words or absence", async () => {
    const { m, item } = await voting();
    await here(m, "chair", "member", "secretary");
    await d.call(member, "cast_vote", item, people.member.id, "for");
    await d.call(chair, "cast_vote", item, people.chair.id, "for");
    await d.call(admin, "set_attendance", m.id, people.member.id, "absent", null);
    const now = await read(admin, m.id);
    expect(now.recs[0].votes).toHaveLength(1);
    await save(admin, { ...now, notes: "x" });
    expect((await read(admin, m.id)).recs[0].votes).toHaveLength(1);
    const again = await read(admin, m.id);
    await save(admin, { ...again, recs: again.recs.map((r) => ({ ...r, text: "Other words" })) });
    expect((await read(admin, m.id)).recs[0].votes).toEqual([]);
  });
  it("keeps the quorum and the open vote when an older page saves", async () => {
    const { m } = await voting();
    await save(admin, { ...m, quorum: "none" });
    const now = await read(admin, m.id);
    const old = JSON.parse(JSON.stringify(fromMeeting(now)));
    delete old.meeting.quorum;
    old.decisions.forEach((x: { voting?: boolean }) => delete x.voting);
    await d.call(admin, "save_meeting", old, now.version);
    expect(await read(admin, m.id)).toMatchObject({ quorum: "none", recs: [{ voting: true }] });
  });
  it("holds back the approval until every present member voted", async () => {
    let m = await finished();
    await d.call(admin, "ask_unsign", id(), m.id, null, "A vote is needed");
    m = await read(admin, m.id);
    await save(admin, { ...m, recs: m.recs.map((r) => ({ ...r, voting: true })) });
    m = await read(admin, m.id);
    await expect(d.call(chair, "send_for_approval", m.id, m.version)).rejects.toThrow("incomplete");
    for (const p of Object.values(people)) await d.call(p.id === people.member.id ? member : chair, "cast_vote", m.recs[0].id, p.id, "for");
    await signBoth(m);
    await expect(d.call(member, "cast_vote", m.recs[0].id, people.member.id, "against")).rejects.toThrow("signed");
    await d.call(chair, "archive_meeting", m.id);
    await expect(d.call(member, "cast_vote", m.recs[0].id, people.member.id, "against")).rejects.toThrow("locked");
  });
  it("comes back with a restored copy", async () => {
    const { m, item } = await voting();
    await here(m, "chair", "member");
    await d.call(member, "cast_vote", item, people.member.id, "against");
    await d.call(member, "add_comment", id(), m.id, m.agenda[0].id, "A remark");
    const copy = await read(admin, m.id);
    await d.call(admin, "delete_meeting", m.id);
    await d.call(admin, "import_meeting", fromMeeting(copy));
    const back = await read(admin, m.id);
    expect(back.recs).toEqual(copy.recs);
    expect(back.comments).toMatchObject([{ body: "A remark", topicId: m.agenda[0].id, isMine: false }]);
  });
});

describe("comments on the draft", () => {
  it("come from participants and are answered by those who run the meeting", async () => {
    const m = await finished();
    const item = id();
    await expect(d.call(other, "add_comment", id(), m.id, null, "x")).rejects.toThrow("missing");
    await expect(d.call(member, "add_comment", id(), m.id, null, "  ")).rejects.toThrow("invalid");
    await d.call(member, "add_comment", item, m.id, m.agenda[0].id, "Please correct this");
    await expect(d.call(member, "answer_comment", item, "accepted", "")).rejects.toThrow("not_allowed");
    await expect(d.call(chair, "archive_meeting", m.id)).rejects.toThrow("incomplete");
    await d.call(chair, "answer_comment", item, "declined", "It is right");
    await expect(d.call(member, "remove_comment", item)).rejects.toThrow("not_allowed");
    expect((await read(member, m.id)).comments).toMatchObject([{ state: "declined", reply: "It is right", isMine: true }]);
    await d.call(chair, "archive_meeting", m.id);
    await expect(d.call(member, "add_comment", id(), m.id, null, "Late")).rejects.toThrow("locked");
  });
  it("can be taken back only by the writer", async () => {
    const m = await created();
    const item = id();
    await d.call(member, "add_comment", item, m.id, null, "Mine");
    await expect(d.call(chair, "remove_comment", item)).rejects.toThrow("not_allowed");
    await d.call(member, "remove_comment", item);
    expect((await read(member, m.id)).comments).toEqual([]);
  });
  it("and votes stay hidden in a private meeting", async () => {
    const m = draft();
    await save(chair, { ...m, isPrivate: true });
    await d.call(member, "add_comment", id(), m.id, null, "Secret remark");
    expect(await d.as(other, "select id from minutes_comments where meeting_id = $1", [m.id])).toEqual([]);
    expect(await d.as(admin, "select id from minutes_comments where meeting_id = $1", [m.id])).toEqual([]);
    expect(await d.as(member, "select id from minutes_comments where meeting_id = $1", [m.id])).toHaveLength(1);
  });
});
