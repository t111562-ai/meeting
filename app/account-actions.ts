"use server";

import { myAccount } from "@/lib/account";
import { cleanPhone, MIN_PASSWORD, validEmail, validPhone, validText } from "@/lib/account-rules";
import { database } from "@/lib/supabase";

export type AccountProblem = "setup" | "invalid" | "wrong" | "taken" | "weak" | "confirm" | "busy" | "lastAdmin" | "failed";
export type Outcome = AccountProblem | "ok";

interface Details { name: string; department: string; phone: string }
const text = (v: unknown) => (typeof v === "string" ? v : "");
function details(d: Details) {
  const row = { full_name: text(d?.name).trim(), department: text(d?.department).trim(), phone: cleanPhone(text(d?.phone)) };
  return validText(row.full_name) && validText(row.department) && validPhone(row.phone) ? row : null;
}

function problem(error: { code?: string; status?: number; message: string }): AccountProblem {
  if (error.code === "invalid_credentials") return "wrong";
  if (error.code === "user_already_exists" || error.code === "email_exists") return "taken";
  if (error.code === "weak_password" || error.code === "same_password") return "weak";
  if (error.code === "email_not_confirmed") return "confirm";
  if (error.code === "email_address_invalid" || error.code === "validation_failed") return "invalid";
  if (error.status === 429) return "busy";
  console.error("Account:", error.code, error.message);
  return "failed";
}

export async function signUp(input: Details & { email: string; password: string }): Promise<Outcome> {
  const db = await database();
  if (!db) return "setup";
  const row = details(input);
  const email = text(input?.email).trim();
  const password = text(input?.password);
  if (!row || !validEmail(email)) return "invalid";
  if (password.length < MIN_PASSWORD) return "weak";
  const { data, error } = await db.auth.signUp({ email, password, options: { data: row } });
  if (error) return problem(error);
  return data.session ? "ok" : "confirm";
}

export async function signIn(email: string, password: string): Promise<Outcome> {
  const db = await database();
  if (!db) return "setup";
  const { error } = await db.auth.signInWithPassword({ email: text(email).trim(), password: text(password) });
  return error ? problem(error) : "ok";
}

export async function signOut(): Promise<void> {
  await (await database())?.auth.signOut({ scope: "local" });
}

export async function saveProfile(input: Details): Promise<Outcome> {
  const [db, me, row] = [await database(), await myAccount(), details(input)];
  if (!db || !me) return "failed";
  if (!row) return "invalid";
  const { error } = await db.from("profiles").update(row).eq("id", me.id);
  return error ? problem(error) : "ok";
}

export async function changePassword(current: string, next: string): Promise<Outcome> {
  const [db, me] = [await database(), await myAccount()];
  if (!db || !me) return "failed";
  if (text(next).length < MIN_PASSWORD) return "weak";
  const check = await db.auth.signInWithPassword({ email: me.email, password: text(current) });
  if (check.error) return problem(check.error);
  const { error } = await db.auth.updateUser({ password: next });
  return error ? problem(error) : "ok";
}

export async function deleteMyAccount(): Promise<Outcome> {
  const db = await database();
  if (!db) return "failed";
  const { error } = await db.rpc("delete_my_account");
  if (error) return error.message.includes("last_admin") ? "lastAdmin" : problem(error);
  await db.auth.signOut({ scope: "local" });
  return "ok";
}

/** Links an account to a participant. "new" makes one from the account, and "" removes the link. */
export async function linkAccount(id: string, person: string): Promise<Outcome> {
  const db = await database();
  if (!db) return "failed";
  const { error } = await db.rpc("link_account", { account: id, person: person && person !== "new" ? person : null, add_new: person === "new" });
  return error ? problem(error) : "ok";
}

export async function setAccount(id: string, approved: boolean, admin: boolean): Promise<Outcome> {
  const db = await database();
  if (!db) return "failed";
  const { error } = await db.rpc("set_account", { account: id, approved, admin });
  return error ? problem(error) : "ok";
}
