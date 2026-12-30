"use server";

import { listAccounts, myAccount } from "@/lib/account";
import { fromMeeting, fromPerson, toData } from "@/lib/db-map";
import { database } from "@/lib/supabase";
import type { Data, Meeting, Person } from "@/lib/types";

export type Problem = "setup" | "signedOut" | "waiting" | "failed";
type Result<T = null> = { ok: true; value: T } | { ok: false; problem: Problem };

type Database = NonNullable<Awaited<ReturnType<typeof database>>>;
type Reply = PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** Runs as the signed-in person; the database refuses anyone who is not approved. */
async function run(work: (db: Database) => Reply): Promise<Result<unknown>> {
  const db = await database();
  if (!db) return { ok: false, problem: "setup" };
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

export async function loadData(): Promise<Result<{ data: Data; requests: number }>> {
  const db = await database();
  if (!db) return { ok: false, problem: "setup" };
  const me = await myAccount();
  if (!me) {
    // The account may have been deleted from another device: clear what is left of its session here.
    await db.auth.signOut({ scope: "local" });
    return { ok: false, problem: "signedOut" };
  }
  if (!me.isApproved) return { ok: false, problem: "waiting" };
  const [r, accounts] = await Promise.all([run((db) => db.rpc("get_data")), me.isAdmin ? listAccounts() : []]);
  return r.ok ? { ok: true, value: { data: toData(r.value), requests: accounts.filter((a) => !a.isApproved).length } } : r;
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
