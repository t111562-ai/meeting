import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/* A temporary Postgres with the site's real migrations, and stand-ins for the parts Supabase provides. */

const supabase = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, pw text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema auth, public, storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`;

export async function openDatabase() {
  const db = new PGlite();
  await db.exec(supabase);
  const folder = join(process.cwd(), "supabase", "migrations");
  for (const file of readdirSync(folder).sort()) await db.exec(readFileSync(join(folder, file), "utf8"));

  /** Runs one statement exactly as the signed-in person would. */
  const as = async (user: string | null, sql: string, values: unknown[] = []) =>
    db.transaction(async (t) => {
      await t.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(user ? { sub: user } : {})]);
      await t.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return (await t.query<Record<string, unknown>>(sql, values)).rows;
    });
  const call = async (user: string | null, name: string, ...values: unknown[]) =>
    (await as(user, `select public.${name}(${values.map((_, i) => `$${i + 1}`).join(", ")}) as r`, values.map((v) => (v && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(v) : v))))[0].r;
  const signUp = async (name: string) =>
    (await db.query<{ id: string }>("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [
      `${name}@example.com`, JSON.stringify({ full_name: name, department: "Made up", phone: "00000000", is_admin: true }),
    ])).rows[0].id;
  return { db, as, call, signUp };
}
