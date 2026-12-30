-- A private meeting is seen only by its creator and its participants, and run only by its creator, chair and secretary.
-- Site admins are no exception.

alter table public.meetings add column is_private boolean not null default false;
alter table public.meeting_log add column is_private boolean not null default false;

create function private.can_see(meeting uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_approved() and exists (
    select 1 from public.meetings m where m.id = meeting and (
      not m.is_private or m.created_by = (select auth.uid())
      or exists (select 1 from public.participants p where p.meeting_id = m.id and p.person_id = private.my_person())));
$$;

create or replace function private.can_manage(meeting uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_approved() and exists (
    select 1 from public.meetings m where m.id = meeting and (
      (private.is_admin() and not m.is_private) or m.created_by = (select auth.uid())
      or exists (select 1 from public.participants p where p.meeting_id = m.id and p.role in ('chair', 'secretary') and p.person_id = private.my_person())));
$$;

create or replace function private.open_meeting(meeting uuid) returns public.meetings
language plpgsql set search_path = '' as $$
declare m public.meetings;
begin
  perform private.require_approved();
  select * into m from public.meetings where id = meeting for update;
  if not found or not private.can_see(meeting) then raise exception 'missing'; end if;
  if m.archived_at is not null then raise exception 'locked'; end if;
  return m;
end;
$$;

create or replace function private.can_prepare(document uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_approved() and exists (
    select 1 from public.documents d join public.meetings m on m.id = d.meeting_id
    where d.id = document and m.archived_at is null and private.can_see(m.id) and (d.prepared_by_id = private.my_person() or private.can_manage(m.id)));
$$;

create or replace function private.note(meeting uuid, what text, parts text[] default '{}', about text default null) returns void
language plpgsql set search_path = '' as $$
declare
  last public.meeting_log;
  label text;
  hidden boolean;
begin
  select ref, is_private into label, hidden from public.meetings where id = meeting;
  select * into last from public.meeting_log l where l.meeting_id = meeting order by l.id desc limit 1;
  if last.action = what and last.actor_id = auth.uid() and last.detail is not distinct from about and last.at > now() - interval '15 minutes' then
    update public.meeting_log set at = now(), sections = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(last.sections || parts) s) where id = last.id;
  else
    insert into public.meeting_log (meeting_id, meeting_ref, actor_id, actor_name, action, sections, detail, is_private)
    values (meeting, label, auth.uid(), coalesce((select full_name from public.profiles where id = auth.uid()), '-'), what, parts, about, hidden);
  end if;
end;
$$;

-- Who may read ---------------------------------------------------------------

drop policy "Approved accounts read" on public.meetings;
drop policy "Approved accounts read" on public.participants;
drop policy "Approved accounts read" on public.agenda_items;
drop policy "Approved accounts read" on public.documents;
drop policy "Approved accounts read" on public.decisions;
create policy "Read visible meetings" on public.meetings for select to authenticated using ((select private.is_approved()) and private.can_see(id));
create policy "Read visible meetings" on public.participants for select to authenticated using ((select private.is_approved()) and private.can_see(meeting_id));
create policy "Read visible meetings" on public.agenda_items for select to authenticated using ((select private.is_approved()) and private.can_see(meeting_id));
create policy "Read visible meetings" on public.documents for select to authenticated using ((select private.is_approved()) and private.can_see(meeting_id));
create policy "Read visible meetings" on public.decisions for select to authenticated using ((select private.is_approved()) and private.can_see(meeting_id));

-- Files of a deleted meeting may still be reached by the person who deleted it, only to remove them.
create table private.leftover_files (path text primary key, removed_by uuid not null, removed_at timestamptz not null default now());
alter table private.leftover_files enable row level security;

create function private.can_see_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z]{3,4}$' then
    private.can_see(split_part(path, '/', 1)::uuid)
    or exists (select 1 from private.leftover_files f where f.path = can_see_file.path and f.removed_by = (select auth.uid()))
  else false end;
$$;
drop policy "Read meeting files" on storage.objects;
drop policy "Remove unused files" on storage.objects;
create policy "Read visible meeting files" on storage.objects for select to authenticated using (bucket_id = 'documents' and private.can_see_file(name));
create policy "Remove unused files" on storage.objects for delete to authenticated using (bucket_id = 'documents' and private.can_see_file(name) and not private.is_attached(name));

-- Rooms taken by meetings this person cannot see. Only the place and time, so nobody books over them.
create function private.hidden_bookings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', m.meeting_date, 'time', m.start_time, 'duration', m.duration_minutes, 'building', m.building, 'room', m.room) order by m.meeting_date, m.start_time), '[]')
  from public.meetings m
  where private.is_approved() and m.is_private and m.archived_at is null and m.mode <> 'online' and m.meeting_date >= (now() at time zone 'Asia/Kuwait')::date and not private.can_see(m.id);
$$;

create or replace function public.get_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'me', jsonb_build_object('person_id', private.my_person(), 'is_admin', private.is_admin()),
    'bookings', private.hidden_bookings(),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job_title', p.job_title, 'department', p.department, 'email', p.email, 'has_account', p.profile_id is not null) order by p.name), '[]') from public.people p),
    'meetings', (select coalesce(jsonb_agg((to_jsonb(m) - 'created_by') || jsonb_build_object(
      'can_manage', private.can_manage(m.id),
      'participants', (select coalesce(jsonb_agg(to_jsonb(x) order by array_position(array['chair','secretary','member','guest'], x.role), x.name), '[]') from public.participants x where x.meeting_id = m.id),
      'agenda_items', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]') from public.agenda_items x where x.meeting_id = m.id),
      'documents', (select coalesce(jsonb_agg(to_jsonb(x) - 'file_path' order by x.title, x.id), '[]') from public.documents x where x.meeting_id = m.id),
      'decisions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]') from public.decisions x where x.meeting_id = m.id)
    ) order by m.meeting_date), '[]') from public.meetings m)
  );
$$;

create or replace function public.get_document_file(document uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('path', file_path, 'name', file_name) from public.documents where id = document and file_path is not null and private.can_see(meeting_id);
$$;

-- An admin sees the activity of the whole site, except private meetings. A deleted meeting stays hidden if it was ever private.
create or replace function public.get_history(meeting uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_admin() or (meeting is not null and private.can_manage(meeting))) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(l) - 'actor_id' - 'is_private' order by l.at desc, l.id desc), '[]')
    from (
      select * from public.meeting_log g where (meeting is null or g.meeting_id = meeting)
        and case when exists (select 1 from public.meetings m where m.id = g.meeting_id) then private.can_see(g.meeting_id)
          else not exists (select 1 from public.meeting_log p where p.meeting_id = g.meeting_id and p.is_private) end
      order by g.at desc, g.id desc limit 100) l);
end;
$$;

-- Changes --------------------------------------------------------------------

-- Privacy is chosen when the meeting is made, and changed later with set_privacy only.
create or replace function public.save_meeting(payload jsonb, base integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := (payload->'meeting'->>'id')::uuid;
  current public.meetings;
  before jsonb;
  after jsonb;
  changed text[];
  gone text[];
  result public.meetings;
begin
  perform private.require_approved();
  if not exists (select 1 from public.meetings where id = mid) then
    if base <> 0 then raise exception 'missing'; end if;
    insert into public.meetings (id, ref, title, type, meeting_date, start_time, duration_minutes, mode, building, room, online_link, is_private, created_by)
    select mid, private.free_ref(r.ref, r.meeting_date), r.title, r.type, r.meeting_date, r.start_time, r.duration_minutes, r.mode, r.building, r.room, r.online_link, coalesce(r.is_private, false), auth.uid()
    from jsonb_populate_record(null::public.meetings, payload->'meeting') r;
    perform private.write_meeting(payload);
    perform private.note(mid, 'created');
  else
    current := private.managed_meeting(mid);
    if current.version not in (base, base + 1) then raise exception 'stale'; end if;
    before := private.parts(mid);
    select coalesce(array_agg(file_path), '{}') into gone from public.documents d where d.meeting_id = mid and d.file_path is not null
      and not exists (select 1 from jsonb_array_elements(payload->'documents') e where (e->>'id')::uuid = d.id);
    perform private.write_meeting(payload);
    after := private.parts(mid);
    select coalesce(array_agg(k order by k), '{}') into changed from jsonb_object_keys(after) k where after->k is distinct from before->k;
    if current.version = base + 1 then
      -- The same save sent twice, because the first answer was lost, changes nothing. Anything else is someone else's edit.
      if cardinality(changed) > 0 then raise exception 'stale'; end if;
      return jsonb_build_object('version', current.version, 'ref', current.ref, 'removed_files', '[]'::jsonb);
    end if;
    if cardinality(changed) > 0 then
      perform private.clear_approval(mid);
      perform private.note(mid, 'edited', changed);
    end if;
    update public.meetings set version = version + 1 where id = mid;
  end if;
  select * into result from public.meetings where id = mid;
  return jsonb_build_object('version', result.version, 'ref', result.ref, 'removed_files', coalesce(gone, '{}'));
end;
$$;

alter table public.meeting_log drop constraint meeting_log_action_check;
alter table public.meeting_log add constraint meeting_log_action_check check (action in
  ('created', 'edited', 'notified', 'replied', 'attendance', 'signed', 'approved', 'archived', 'reopened', 'deleted', 'document', 'followup', 'restored', 'hidden', 'shown'));

-- Works on archived meetings too: it changes who reads the minutes, not what they say.
create function public.set_privacy(meeting uuid, hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if hidden is null then raise exception 'invalid'; end if;
  if not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.meetings set is_private = hidden where id = meeting and is_private <> hidden;
  if found then perform private.note(meeting, case when hidden then 'hidden' else 'shown' end); end if;
end;
$$;

create or replace function public.delete_meeting(meeting uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.managed_meeting(meeting);
  files text[] := (select coalesce(array_agg(file_path), '{}') from public.documents where meeting_id = meeting and file_path is not null);
begin
  perform private.note(meeting, 'deleted', '{}', m.title);
  insert into private.leftover_files (path, removed_by) select f, auth.uid() from unnest(files) f on conflict (path) do nothing;
  delete from public.meetings where id = meeting;
  return files;
end;
$$;

create or replace function public.set_progress(recommendation uuid, state text) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.decisions;
begin
  perform private.require_approved();
  select * into d from public.decisions where id = recommendation and kind = 'recommendation';
  if not found or not private.can_see(d.meeting_id) then raise exception 'missing'; end if;
  if d.person_id is distinct from private.my_person() and not private.can_manage(d.meeting_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.decisions set status = state where id = d.id;
  perform private.note(d.meeting_id, 'followup', '{}', left(d.text, 120) || ': ' || state);
end;
$$;

create or replace function public.import_meeting(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.meetings := jsonb_populate_record(null::public.meetings, payload->'meeting');
begin
  if not private.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if r.chair_signature is not null then perform private.check_drawing(r.chair_signature); end if;
  if r.secretary_signature is not null then perform private.check_drawing(r.secretary_signature); end if;
  perform private.check_drawing(p->>'signature') from jsonb_array_elements(payload->'participants') p where p->>'signature' is not null;
  if not exists (select 1 from public.meetings where id = r.id) then
    insert into public.meetings (id, ref, title, type, meeting_date, start_time, duration_minutes, mode, building, room, online_link, is_private, created_by)
    values (r.id, private.free_ref(r.ref, r.meeting_date), r.title, r.type, r.meeting_date, r.start_time, r.duration_minutes, r.mode, r.building, r.room, r.online_link, coalesce(r.is_private, false), auth.uid());
  elsif not private.can_manage(r.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.write_meeting(payload);
  update public.decisions t set status = e->>'status' from jsonb_array_elements(payload->'decisions') e where t.id = (e->>'id')::uuid and t.meeting_id = r.id;
  update public.documents t set is_ready = (e->>'is_ready')::boolean from jsonb_array_elements(payload->'documents') e where t.id = (e->>'id')::uuid and t.meeting_id = r.id;
  update public.participants t set reply = p.reply, notice_kind = p.notice_kind, notice_channel = p.notice_channel, notice_at = p.notice_at, notice_revision = p.notice_revision,
    presence = p.presence, arrived_at = p.arrived_at, signature = p.signature, signed_via = p.signed_via
  from jsonb_populate_recordset(null::public.participants, payload->'participants') p where t.meeting_id = r.id and t.person_id = p.person_id;
  update public.meetings set chair_signature = r.chair_signature, secretary_signature = r.secretary_signature, chair_signed_via = r.chair_signed_via,
    secretary_signed_via = r.secretary_signed_via, archived_at = r.archived_at, version = version + 1 where id = r.id;
  perform private.note(r.id, 'restored');
end;
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.can_see(uuid), private.can_see_file(text), private.hidden_bookings() to authenticated;
revoke execute on function public.set_privacy(uuid, boolean) from public, anon;
grant execute on function public.set_privacy(uuid, boolean) to authenticated;
