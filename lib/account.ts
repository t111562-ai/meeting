import "server-only";

import { cache } from "react";
import { database } from "./supabase";
import type { Account, LinkChoice } from "./types";

type Row = Record<string, unknown>;
export const toAccount = (r: Row, email: string): Account => ({
  id: String(r.id), photo: String(r.photo ?? ""), name: String(r.full_name), department: String(r.department), phone: String(r.phone), email,
  isAdmin: !!r.is_admin, isManager: !!r.is_manager, isApproved: !!r.is_approved, personId: String(r.person_id ?? ""),
});

/** Every account, and the participants an account can be linked to. Admins only. */
export async function listAccounts(): Promise<{ accounts: Account[]; people: LinkChoice[] }> {
  const db = await database();
  const { data } = (await db?.rpc("list_accounts")) ?? {};
  const found = data as { accounts: Row[]; people: Row[] } | null | undefined;
  return {
    accounts: (found?.accounts ?? []).map((r) => toAccount(r, String(r.email))),
    people: (found?.people ?? []).map((r) => ({ id: String(r.id), name: String(r.name), email: String(r.email ?? ""), taken: !!r.profile_id })),
  };
}

/** The signed-in person, or null. */
export const myAccount = cache(async (): Promise<Account | null> => {
  const db = await database();
  if (!db) return null;
  const claims = (await db.auth.getClaims()).data?.claims;
  if (!claims) return null;
  const { data, error } = await db.from("profiles").select("*").eq("id", claims.sub).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toAccount(data, String(claims.email ?? "")) : null;
});
