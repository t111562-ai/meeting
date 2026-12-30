-- One row per account. The email and password stay in Supabase's own auth.users table.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (btrim(full_name) <> '' and char_length(full_name) <= 120),
  department text not null check (btrim(department) <> '' and char_length(department) <= 120),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  is_admin boolean not null default false,
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_admin_is_approved check (is_approved or not is_admin)
);

-- Helpers kept outside the public API.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and is_approved);
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and is_admin);
$$;

-- Every new account gets a profile. The first one runs the site; the rest wait for approval.
create function private.add_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  is_first boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(724001);
  is_first := not exists (select 1 from public.profiles);
  insert into public.profiles (id, full_name, department, phone, is_admin, is_approved)
  values (new.id, btrim(new.raw_user_meta_data->>'full_name'), btrim(new.raw_user_meta_data->>'department'), new.raw_user_meta_data->>'phone', is_first, is_first);
  return new;
end;
$$;
create trigger add_profile after insert on auth.users for each row execute function private.add_profile();

revoke execute on all functions in schema private from public;
grant execute on function private.is_approved(), private.is_admin() to authenticated;

-- People see and edit their own profile, but can never approve themselves.
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, department, phone) on public.profiles to authenticated;
create policy "Read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Edit own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Meetings are shared between approved accounts only.
revoke all on public.people, public.meetings, public.participants, public.agenda_items, public.documents, public.decisions from anon, authenticated;
grant select, insert, update, delete on public.people, public.meetings, public.participants, public.agenda_items, public.documents, public.decisions to authenticated;
create policy "Approved accounts" on public.people for all to authenticated using ((select private.is_approved())) with check ((select private.is_approved()));
create policy "Approved accounts" on public.meetings for all to authenticated using ((select private.is_approved())) with check ((select private.is_approved()));
create policy "Approved accounts" on public.participants for all to authenticated using ((select private.is_approved())) with check ((select private.is_approved()));
create policy "Approved accounts" on public.agenda_items for all to authenticated using ((select private.is_approved())) with check ((select private.is_approved()));
create policy "Approved accounts" on public.documents for all to authenticated using ((select private.is_approved())) with check ((select private.is_approved()));
create policy "Approved accounts" on public.decisions for all to authenticated using ((select private.is_approved())) with check ((select private.is_approved()));
grant execute on function public.get_data(), public.save_meeting(jsonb) to authenticated;

create function public.list_accounts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('email', u.email) order by p.is_approved, p.created_at), '[]')
    from public.profiles p join auth.users u on u.id = p.id);
end;
$$;

create function public.set_account(account uuid, approved boolean, admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if account = auth.uid() then raise exception 'own_account' using errcode = '42501'; end if;
  update public.profiles set is_approved = approved or admin, is_admin = admin where id = account;
end;
$$;

-- Meetings stay; only the account and its profile go.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(724001);
  if private.is_admin()
    and not exists (select 1 from public.profiles where is_admin and id <> auth.uid())
    and exists (select 1 from public.profiles where id <> auth.uid())
  then raise exception 'last_admin'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.list_accounts(), public.set_account(uuid, boolean, boolean), public.delete_my_account() from public, anon;
grant execute on function public.list_accounts(), public.set_account(uuid, boolean, boolean), public.delete_my_account() to authenticated;
