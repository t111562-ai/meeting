"use server";

import { codeMissing, hasAccess, openWith } from "@/lib/access";
import { fromMeeting, fromPerson, toData } from "@/lib/db-map";
import { database } from "@/lib/supabase";
import type { Data, Meeting, Person } from "@/lib/types";

export type Problem = "setup" | "host" | "code" | "failed";
type Result<T = null> = { ok: true; value: T } | { ok: false; problem: Problem };

type Database = NonNullable<ReturnType<typeof database>>;
type Reply = PromiseLike<{ data: unknown; error: { message: string } | null }>;

async function run(work: (db: Database) => Reply): Promise<Result<unknown>> {
  const db = database();
  if (!db || codeMissing()) return { ok: false, problem: process.env.NODE_ENV === "production" ? "host" : "setup" };
  if (!(await hasAccess())) return { ok: false, problem: "code" };
  try {
    const { data, error } = await work(db);
    if (!error) return { ok: true, value: data };
    console.error("Database:", error.message);
  } catch (error) {
    console.error("Database:", error);
  }
  return { ok: false, problem: "failed" };
}
const done = (r: Result<unknown>): Result => (r.ok ? { ok: true, value: null } : r);

export async function enterCode(code: string): Promise<boolean> {
  return typeof code === "string" && openWith(code);
}
export async function loadData(): Promise<Result<Data>> {
  const r = await run((db) => db.rpc("get_data"));
  return r.ok ? { ok: true, value: toData(r.value) } : r;
}
export async function storeMeeting(meeting: Meeting): Promise<Result> {
  return done(await run((db) => db.rpc("save_meeting", { payload: fromMeeting(meeting) })));
}
export async function storePerson(person: Person): Promise<Result> {
  return done(await run((db) => db.from("people").upsert(fromPerson(person))));
}
export async function deleteMeeting(id: string): Promise<Result> {
  return done(await run((db) => db.from("meetings").delete().eq("id", id)));
}
