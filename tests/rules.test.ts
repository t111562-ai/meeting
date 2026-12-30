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
  await d.call(chair, "sign_minutes", m.id, "chair", ink, m.version);
  await d.call(chair, "sign_minutes", m.id, "secretary", ink, m.version);
  return m;
};

beforeAll(async () => {
  d = await openDatabase();
  admin = await d.signUp("admin");
  [chair, member, other, waiting] = [await d.signUp("chairman"), await d.signUp("memberman"), await d.signUp("otherman"), await d.signUp("waiting")];
  for (const u of [chair, member, other]) await d.call(admin, "set_account", u, true, false);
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
    expect((await data(member)).me).toEqual({ personId: people.member.id, isAdmin: false });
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
  it("is for the admin, creator, chair and secretary", async () => {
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
    await expect(d.call(other, "set_reply", m.id, people.member.id, "yes")).rejects.toThrow("not_allowed");
  });
  it("lets nobody sign for a person who has an account", async () => {
    const m = await created();
    for (const user of [admin, chair, other]) await expect(d.call(user, "sign_attendance", m.id, people.member.id, ink)).rejects.toThrow("own_signature");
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
  it("clears the approval when the text or attendance changes", async () => {
    const m = await finished();
    await d.call(chair, "set_attendance", m.id, people.member.id, "late", "10:00");
    expect((await read(admin, m.id)).chairSignature).toBeNull();
    await d.call(chair, "sign_minutes", m.id, "chair", ink, m.version);
    await save(admin, { ...m, notes: "changed" });
    expect((await read(admin, m.id)).chairSignature).toBeNull();
    await expect(d.call(chair, "sign_minutes", m.id, "chair", ink, m.version)).rejects.toThrow("stale");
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
    await expect(d.call(other, "set_progress", m.recs[0].id, "open")).rejects.toThrow("not_allowed");
    await expect(d.call(member, "reopen_meeting", m.id, "a reason")).rejects.toThrow("not_allowed");
    await expect(d.call(chair, "reopen_meeting", m.id, " ")).rejects.toThrow("invalid");
    await d.call(chair, "reopen_meeting", m.id, "Wrong date");
    expect(await read(admin, m.id)).toMatchObject({ archivedAt: null, chairSignature: null });
    const log = (await d.call(chair, "get_history", m.id)) as { action: string; detail: string }[];
    expect(log[0]).toMatchObject({ action: "reopened", detail: "Wrong date" });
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
    expect((await read(other, m.id)).docs[0]).toMatchObject({ ready: true, file: { name: "تقرير.pdf", size: 10 } });
    expect(await d.call(waiting, "get_document_file", m.docs[0].id)).toBeNull();
    // An attached file stays; once detached it can be cleaned up.
    await d.as(admin, "delete from storage.objects where name = $1", [path]);
    expect(await d.as(other, "select name from storage.objects where name = $1", [path])).toHaveLength(1);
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
  it("tell others only that the room is taken", async () => {
    await hidden(other);
    const seen = (await data(admin)).bookings;
    expect(seen[0]).toEqual({ date: addDays(today(), 1), time: "10:00", duration: 60, building: "B", room: "R" });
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
    await d.call(chair, "archive_meeting", m.id);
    await d.call(chair, "set_privacy", m.id, true);
    expect(await read(other, m.id)).toBeUndefined();
    expect((await read(member, m.id)).archivedAt).toBeTruthy();
    await d.call(chair, "set_privacy", m.id, false);
    expect(await read(other, m.id)).toMatchObject({ isPrivate: false, chairSignature: ink });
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
    expect((await read(other, m.id)).recs[0].votes).toEqual([{ personId: people.member.id, choice: "for", via: "account" }]);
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
    await expect(d.call(other, "cast_vote", item, people.member.id, "for")).rejects.toThrow("not_allowed");
    await d.call(chair, "cast_vote", item, people.member.id, "for");
    await d.call(member, "cast_vote", item, people.member.id, "against");
    await expect(d.call(chair, "cast_vote", item, people.member.id, "for")).rejects.toThrow("own_vote");
    await expect(d.as(member, "update votes set choice = 'for'")).rejects.toThrow("permission denied");
  });
  it("clears the approval on a vote, and the vote on new words or absence", async () => {
    const { m, item } = await voting();
    await here(m, "chair", "member", "secretary");
    await d.call(chair, "sign_minutes", m.id, "chair", ink, m.version);
    await d.call(member, "cast_vote", item, people.member.id, "for");
    await d.call(chair, "cast_vote", item, people.chair.id, "for");
    expect((await read(admin, m.id)).chairSignature).toBeNull();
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
  it("holds back the archive until every present member voted", async () => {
    let m = await finished();
    await save(admin, { ...(await read(admin, m.id)), recs: m.recs.map((r) => ({ ...r, voting: true })) });
    m = await read(admin, m.id);
    const sign = async () => { for (const r of ["chair", "secretary"]) await d.call(chair, "sign_minutes", m.id, r, ink, m.version); };
    await sign();
    await expect(d.call(chair, "archive_meeting", m.id)).rejects.toThrow("incomplete");
    for (const p of Object.values(people)) await d.call(p.id === people.member.id ? member : chair, "cast_vote", m.recs[0].id, p.id, "for");
    await sign();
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
    await expect(d.call(other, "add_comment", id(), m.id, null, "x")).rejects.toThrow("not_allowed");
    await expect(d.call(member, "add_comment", id(), m.id, null, "  ")).rejects.toThrow("invalid");
    await d.call(member, "add_comment", item, m.id, m.agenda[0].id, "Please correct this");
    expect((await read(other, m.id)).comments).toEqual([]);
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
