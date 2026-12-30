import "server-only";

import { database } from "./supabase";
import type { Account } from "./types";

type Row = Record<string, unknown>;
export const toAccount = (r: Row, email: string): Account => ({
  id: String(r.id), name: String(r.full_name), department: String(r.department), phone: String(r.phone), email,
  isAdmin: !!r.is_admin, isApproved: !!r.is_approved,
});

export async function listAccounts(): Promise<Account[]> {
  const db = await database();
  const { data } = (await db?.rpc("list_accounts")) ?? {};
  return Array.isArray(data) ? (data as Row[]).map((r) => toAccount(r, String(r.email))) : [];
}

/** The signed-in person, or null. */
export async function myAccount(): Promise<Account | null> {
  const db = await database();
  if (!db) return null;
  const claims = (await db.auth.getClaims()).data?.claims;
  if (!claims) return null;
  const { data, error } = await db.from("profiles").select("*").eq("id", claims.sub).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toAccount(data, String(claims.email ?? "")) : null;
}
