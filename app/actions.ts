"use server";

import { myAccount } from "@/lib/account";
import { fromMeeting, fromPerson, toData } from "@/lib/db-map";
import { database } from "@/lib/supabase";
import type { Ballot, Channel, Data, HistoryEntry, Meeting, NoticeKind, Person, Presence, RecStatus, Rsvp } from "@/lib/types";

/* The database checks every request itself; these actions only pass it on as the signed-in person. */

export type Problem =
  | "setup" | "signedOut" | "waiting" | "failed"
  | "stale" | "locked" | "signed" | "notSent" | "asked" | "denied" | "ownSignature" | "ownVote" | "noQuorum" | "invalid" | "missing" | "incomplete";
export type Result<T = null> = { ok: true; value: T } | { ok: false; problem: Problem };

type Database = NonNullable<Awaited<ReturnType<typeof database>>>;
type Reply = PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;

const refusals: Record<string, Problem> = {
  stale: "stale", locked: "locked", not_allowed: "denied", own_signature: "ownSignature", own_vote: "ownVote", no_quorum: "noQuorum", invalid: "invalid", missing: "missing", incomplete: "incomplete",
  signed: "signed", not_sent: "notSent", already_asked: "asked", not_admin: "denied",
};

async function run(work: (db: Database) => Reply): Promise<Result<unknown>> {
  const db = await database();
  if (!db) return { ok: false, problem: "setup" };
  try {
    const { data, error } = await work(db);
    if (!error) return { ok: true, value: data };
    if (refusals[error.message]) return { ok: false, problem: refusals[error.message] };
    console.error("Database:", error.code, error.message);
    // Classes 22 and 23 mean the values break a rule of the table, so trying again cannot help.
    if (/^2[23]/.test(error.code ?? "")) return { ok: false, problem: "invalid" };
  } catch (error) {
    console.error("Database:", error);
  }
  return { ok: false, problem: "failed" };
}

export async function loadData(): Promise<Result<{ data: Data; requests: number; account: string }>> {
  const db = await database();
  if (!db) return { ok: false, problem: "setup" };
  const me = await myAccount();
  if (!me) {
    // The account may have been deleted from another device: clear what is left of its session here.
    await db.auth.signOut({ scope: "local" });
    return { ok: false, problem: "signedOut" };
  }
  if (!me.isApproved) return { ok: false, problem: "waiting" };
  const [r, requests] = await Promise.all([run((d) => d.rpc("get_data")), me.isAdmin ? run((d) => d.rpc("count_requests")) : null]);
  return r.ok ? { ok: true, value: { data: toData(r.value), requests: requests?.ok ? Number(requests.value) : 0, account: me.id } } : r;
}

async function removeFiles(paths: unknown) {
  if (!Array.isArray(paths) || !paths.length) return;
  const db = await database();
  const { error } = (await db?.storage.from("documents").remove(paths as string[])) ?? {};
  if (error) console.error("Files:", error.message);
}

export async function storeMeeting(meeting: Meeting): Promise<Result<{ version: number; ref: string }>> {
  const r = await run((db) => db.rpc("save_meeting", { payload: fromMeeting(meeting), base: meeting.version }));
  if (!r.ok) return r;
  const saved = r.value as { version: number; ref: string; removed_files: string[] };
  await removeFiles(saved.removed_files);
  return { ok: true, value: { version: saved.version, ref: saved.ref } };
}
export async function restoreMeeting(meeting: Meeting): Promise<Result<unknown>> {
  return run((db) => db.rpc("import_meeting", { payload: fromMeeting(meeting) }));
}
export async function storePerson(person: Person): Promise<Result<unknown>> {
  return run((db) => db.rpc("save_person", { payload: fromPerson(person) }));
}

/** Small changes, named after the database function that checks them. */
export type Change =
  | { name: "set_reply"; args: { meeting: string; person: string; answer: Rsvp; words: string } }
  | { name: "log_notice"; args: { meeting: string; persons: string[]; kind: NoticeKind; channel: Channel } }
  | { name: "set_attendance"; args: { meeting: string; person: string; state: Presence; arrived: string | null } }
  | { name: "sign_attendance"; args: { meeting: string; person: string; drawing: string } }
  | { name: "send_for_approval"; args: { meeting: string; base: number } }
  | { name: "approve_minutes"; args: { meeting: string; drawing: string; base: number } }
  | { name: "ask_changes"; args: { item: string; meeting: string; topic: string | null; words: string; base: number } }
  | { name: "ask_unsign"; args: { item: string; meeting: string; person: string | null; reason: string } }
  | { name: "answer_unsign"; args: { item: string; accept: boolean } }
  | { name: "read_notices"; args: { items: number[] | null } }
  | { name: "sign_minutes"; args: { meeting: string; as_role: "chair" | "secretary"; drawing: string; base: number } }
  | { name: "set_document_ready"; args: { document: string; ready: boolean } }
  | { name: "set_progress"; args: { recommendation: string; state: RecStatus } }
  | { name: "settle_date"; args: { item: string; day: string } }
  | { name: "archive_meeting" | "delete_meeting"; args: { meeting: string } }
  | { name: "set_privacy"; args: { meeting: string; hidden: boolean } }
  | { name: "cast_vote"; args: { decision: string; person: string; answer: Ballot } }
  | { name: "add_comment"; args: { item: string; meeting: string; topic: string | null; words: string } }
  | { name: "answer_comment"; args: { item: string; verdict: "accepted" | "declined"; words: string } }
  | { name: "remove_comment"; args: { item: string } };
const known = new Set<Change["name"]>([
  "set_reply", "log_notice", "set_attendance", "sign_attendance", "sign_minutes", "set_document_ready", "set_progress", "settle_date", "archive_meeting", "delete_meeting", "set_privacy",
  "send_for_approval", "approve_minutes", "ask_changes", "ask_unsign", "answer_unsign", "read_notices",
  "cast_vote", "add_comment", "answer_comment", "remove_comment",
]);

export async function applyChange(change: Change): Promise<Result<unknown>> {
  if (!known.has(change?.name)) return { ok: false, problem: "invalid" };
  const r = await run((db) => db.rpc(change.name, change.args));
  if (r.ok && change.name === "delete_meeting") await removeFiles(r.value);
  return r;
}

export async function loadHistory(meeting: string | null): Promise<Result<HistoryEntry[]>> {
  const r = await run((db) => db.rpc("get_history", { meeting }));
  return r.ok ? { ok: true, value: r.value as HistoryEntry[] } : r;
}

/* Files go straight from the browser to storage, with a link that works once and only for that file. */

const kinds = ["pdf", "png", "jpg", "jpeg", "docx", "xlsx", "pptx"];
export async function startUpload(meeting: string, document: string, fileName: string): Promise<Result<{ path: string; url: string }>> {
  const kind = String(fileName).split(".").pop()?.toLowerCase() ?? "";
  const db = await database();
  if (!db) return { ok: false, problem: "setup" };
  if (!kinds.includes(kind)) return { ok: false, problem: "invalid" };
  const { data, error } = await db.storage.from("documents").createSignedUploadUrl(`${meeting}/${document}/${crypto.randomUUID()}.${kind}`);
  if (data) return { ok: true, value: { path: data.path, url: data.signedUrl } };
  console.error("Files:", error?.message);
  return { ok: false, problem: "denied" };
}
export async function attachFile(document: string, path: string | null, name: string | null, size: number | null): Promise<Result<null>> {
  const r = await run((db) => db.rpc("set_document_file", { document, path, name, size }));
  if (!r.ok) {
    if (path) await removeFiles([path]);
    return r;
  }
  if (r.value) await removeFiles([r.value]);
  return { ok: true, value: null };
}
export async function fileLink(document: string): Promise<Result<string>> {
  const r = await run((db) => db.rpc("get_document_file", { document }));
  if (!r.ok) return r;
  const file = r.value as { path: string; name: string } | null;
  const db = await database();
  if (!file || !db) return { ok: false, problem: "missing" };
  const { data } = await db.storage.from("documents").createSignedUrl(file.path, 60, { download: file.name });
  return data ? { ok: true, value: data.signedUrl } : { ok: false, problem: "failed" };
}
