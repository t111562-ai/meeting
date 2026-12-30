-- Links accounts to participants, limits who may change a meeting, locks archived minutes and keeps a history.
-- From here on the tables are read-only to signed-in people. Every change goes through a function that checks it.

alter table public.people add column profile_id uuid unique references public.profiles(id) on delete set null;
alter table public.meetings
  add column version integer not null default 1,
  add column created_by uuid references public.profiles(id) on delete set null,
  add column chair_signed_via text check (chair_signed_via in ('account', 'device', 'paper')),
  add column secretary_signed_via text check (secretary_signed_via in ('account', 'device', 'paper'));
alter table public.participants add column signed_via text check (signed_via in ('account', 'device', 'paper'));
alter table public.documents
  add column file_path text unique,
  add column file_name text check (char_length(file_name) <= 200),
  add column file_size integer check (file_size > 0);
create index on public.meetings (created_by);

create table public.meeting_log (
  id bigint generated always as identity primary key,
  -- No foreign key: the history outlives a deleted meeting.
  meeting_id uuid not null,
  meeting_ref text not null,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null,
  action text not null check (action in ('created', 'edited', 'notified', 'replied', 'attendance', 'signed', 'approved', 'archived', 'reopened', 'deleted', 'document', 'followup', 'restored')),
  sections text[] not null default '{}',
  detail text
);
create index on public.meeting_log (meeting_id, at desc);
create index on public.meeting_log (at desc);
alter table public.meeting_log enable row level security;
revoke all on public.meeting_log from anon, authenticated;

revoke insert, update, delete, truncate on public.people, public.meetings, public.participants, public.agenda_items, public.documents, public.decisions from authenticated;
drop policy "Approved accounts" on public.people;
drop policy "Approved accounts" on public.meetings;
drop policy "Approved accounts" on public.participants;
drop policy "Approved accounts" on public.agenda_items;
drop policy "Approved accounts" on public.documents;
drop policy "Approved accounts" on public.decisions;
create policy "Approved accounts read" on public.people for select to authenticated using ((select private.is_approved()));
create policy "Approved accounts read" on public.meetings for select to authenticated using ((select private.is_approved()));
create policy "Approved accounts read" on public.participants for select to authenticated using ((select private.is_approved()));
create policy "Approved accounts read" on public.agenda_items for select to authenticated using ((select private.is_approved()));
create policy "Approved accounts read" on public.documents for select to authenticated using ((select private.is_approved()));
create policy "Approved accounts read" on public.decisions for select to authenticated using ((select private.is_approved()));

-- Checks ------------------------------------------------------------------

create function private.my_person() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.people p where p.profile_id = (select auth.uid()) and private.is_approved();
$$;

-- An admin, the creator, the chair and the secretary run a meeting.
create function private.can_manage(meeting uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or (private.is_approved() and (
    exists (select 1 from public.meetings m where m.id = meeting and m.created_by = (select auth.uid()))
    or exists (select 1 from public.participants p where p.meeting_id = meeting and p.role in ('chair', 'secretary') and p.person_id = private.my_person())
  ));
$$;

create function private.require_approved() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not private.is_approved() then raise exception 'not_allowed' using errcode = '42501'; end if;
end;
$$;

-- Locks the meeting row, so two changes at once are applied one after the other.
create function private.open_meeting(meeting uuid) returns public.meetings
language plpgsql set search_path = '' as $$
declare m public.meetings;
begin
  perform private.require_approved();
  select * into m from public.meetings where id = meeting for update;
  if not found then raise exception 'missing'; end if;
  if m.archived_at is not null then raise exception 'locked'; end if;
  return m;
end;
$$;

create function private.managed_meeting(meeting uuid) returns public.meetings
language plpgsql set search_path = '' as $$
declare m public.meetings := private.open_meeting(meeting);
begin
  if not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return m;
end;
$$;

-- Several edits in a row by one person become one line in the history.
create function private.note(meeting uuid, what text, parts text[] default '{}', about text default null) returns void
language plpgsql set search_path = '' as $$
declare
  last public.meeting_log;
  label text;
begin
  select ref into label from public.meetings where id = meeting;
  select * into last from public.meeting_log l where l.meeting_id = meeting order by l.id desc limit 1;
  if last.action = what and last.actor_id = auth.uid() and last.detail is not distinct from about and last.at > now() - interval '15 minutes' then
    update public.meeting_log set at = now(), sections = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(last.sections || parts) s) where id = last.id;
  else
    insert into public.meeting_log (meeting_id, meeting_ref, actor_id, actor_name, action, sections, detail)
    values (meeting, label, auth.uid(), coalesce((select full_name from public.profiles where id = auth.uid()), '-'), what, parts, about);
  end if;
end;
$$;

create function private.clear_approval(meeting uuid) returns void
language sql set search_path = '' as $$
  update public.meetings set chair_signature = null, secretary_signature = null, chair_signed_via = null, secretary_signed_via = null where id = meeting;
$$;

create function private.check_drawing(value text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if value <> 'paper' and (char_length(value) not between 20 and 20000 or value !~ '^M[MLQ0-9 .-]+$') then raise exception 'invalid'; end if;
end;
$$;

-- A person with an account signs only from that account. Others may sign on the organiser's device. Paper is recorded as paper.
create function private.signed_how(meeting uuid, person uuid, value text) returns text
language plpgsql stable set search_path = '' as $$
declare owner uuid;
begin
  perform private.check_drawing(value);
  select profile_id into owner from public.people where id = person;
  if value = 'paper' then
    if not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
    return 'paper';
  end if;
  if owner is not null then
    if owner <> auth.uid() then raise exception 'own_signature' using errcode = '42501'; end if;
    return 'account';
  end if;
  if not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return 'device';
end;
$$;

create function private.parts(meeting uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'details', (select jsonb_build_array(m.title, m.type, m.purpose, m.meeting_date, m.start_time, m.duration_minutes, m.mode, m.building, m.room, m.online_link) from public.meetings m where m.id = meeting),
    'participants', (select jsonb_agg(jsonb_build_array(x.person_id, x.name, x.role) order by x.person_id) from public.participants x where x.meeting_id = meeting),
    'agenda', (select jsonb_agg(jsonb_build_array(x.id, x.position, x.title, x.minutes, x.speaker_id) order by x.position, x.id) from public.agenda_items x where x.meeting_id = meeting),
    'documents', (select jsonb_agg(jsonb_build_array(x.id, x.title, x.prepared_by_id, x.is_required, x.link) order by x.id) from public.documents x where x.meeting_id = meeting),
    'minutes', jsonb_build_array(
      (select jsonb_build_array(m.notes, m.next_meeting_date) from public.meetings m where m.id = meeting),
      (select jsonb_agg(jsonb_build_array(x.id, x.discussion, x.outcome) order by x.id) from public.agenda_items x where x.meeting_id = meeting and (x.discussion is not null or x.outcome is not null)),
      (select jsonb_agg(jsonb_build_array(x.id, x.position, x.text, x.person_id, x.due_date, x.status, x.priority) order by x.id) from public.decisions x where x.meeting_id = meeting))
  );
$$;

-- Writes the text of a meeting. Replies, attendance, signatures and files have their own functions, so a save never overwrites them.
create function private.write_meeting(payload jsonb) returns void
language plpgsql set search_path = '' as $$
declare m public.meetings := jsonb_populate_record(null::public.meetings, payload->'meeting');
begin
  if m.online_link is not null and m.online_link !~* '^https?://' then raise exception 'invalid'; end if;
  if exists (select 1 from jsonb_array_elements(payload->'documents') d where coalesce(d->>'link', 'https://') !~* '^https?://') then raise exception 'invalid'; end if;
  if (select count(*) from jsonb_array_elements(payload->'participants') p where p->>'role' = 'chair') > 1
    or (select count(*) from jsonb_array_elements(payload->'participants') p where p->>'role' = 'secretary') > 1 then raise exception 'invalid'; end if;

  update public.meetings t set
    title = m.title, type = m.type, purpose = m.purpose, meeting_date = m.meeting_date, start_time = m.start_time, duration_minutes = m.duration_minutes,
    mode = m.mode, building = m.building, room = m.room, online_link = m.online_link, revision = m.revision, notes = m.notes, next_meeting_date = m.next_meeting_date
  where t.id = m.id;

  delete from public.participants t where t.meeting_id = m.id
    and not exists (select 1 from jsonb_array_elements(payload->'participants') e where (e->>'person_id')::uuid = t.person_id);
  insert into public.participants (meeting_id, person_id, name, job_title, department, role)
  select m.id, r.person_id, r.name, r.job_title, r.department, r.role from jsonb_populate_recordset(null::public.participants, payload->'participants') r
  on conflict (meeting_id, person_id) do update set name = excluded.name, job_title = excluded.job_title, department = excluded.department, role = excluded.role;

  -- Rows are updated in place so a later meeting can keep pointing at the topic it continues.
  delete from public.agenda_items t where t.meeting_id = m.id
    and not exists (select 1 from jsonb_array_elements(payload->'agenda_items') e where (e->>'id')::uuid = t.id);
  insert into public.agenda_items as t (id, meeting_id, position, title, minutes, speaker_id, discussion, outcome, carried_from_id)
  select r.id, m.id, r.position, r.title, r.minutes, r.speaker_id, r.discussion, r.outcome, (select a.id from public.agenda_items a where a.id = r.carried_from_id)
  from jsonb_populate_recordset(null::public.agenda_items, payload->'agenda_items') r
  on conflict (id) do update set
    position = excluded.position, title = excluded.title, minutes = excluded.minutes, speaker_id = excluded.speaker_id,
    discussion = excluded.discussion, outcome = excluded.outcome, carried_from_id = excluded.carried_from_id
  where t.meeting_id = m.id;

  delete from public.documents t where t.meeting_id = m.id
    and not exists (select 1 from jsonb_array_elements(payload->'documents') e where (e->>'id')::uuid = t.id);
  insert into public.documents as t (id, meeting_id, title, prepared_by_id, is_required, is_ready, link)
  select r.id, m.id, r.title, r.prepared_by_id, r.is_required, r.is_ready, r.link from jsonb_populate_recordset(null::public.documents, payload->'documents') r
  on conflict (id) do update set title = excluded.title, prepared_by_id = excluded.prepared_by_id, is_required = excluded.is_required, link = excluded.link
  where t.meeting_id = m.id;

  delete from public.decisions t where t.meeting_id = m.id
    and not exists (select 1 from jsonb_array_elements(payload->'decisions') e where (e->>'id')::uuid = t.id);
  insert into public.decisions as t (id, meeting_id, kind, position, text, person_id, due_date, status, priority)
  select r.id, m.id, r.kind, r.position, r.text, r.person_id, r.due_date, r.status, r.priority from jsonb_populate_recordset(null::public.decisions, payload->'decisions') r
  on conflict (id) do update set
    position = excluded.position, text = excluded.text, person_id = excluded.person_id, due_date = excluded.due_date, priority = excluded.priority,
    -- The progress of a recommendation is set by its owner.
    status = case when t.kind = 'recommendation' then t.status else excluded.status end
  where t.meeting_id = m.id;
end;
$$;

create function private.free_ref(wanted text, day date) returns text
language plpgsql set search_path = '' as $$
declare
  year text := to_char(day, 'YYYY');
begin
  perform pg_catalog.pg_advisory_xact_lock(724002);
  if wanted ~ '^\d{4}-\d{3,}$' and not exists (select 1 from public.meetings where ref = wanted) then return wanted; end if;
  return year || '-' || lpad((coalesce((select max(substr(ref, 6)::integer) from public.meetings where ref ~ ('^' || year || '-\d{1,8}$')), 0) + 1)::text, 3, '0');
end;
$$;

-- Used by the site ---------------------------------------------------------

create or replace function public.get_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'me', jsonb_build_object('person_id', private.my_person(), 'is_admin', private.is_admin()),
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

drop function public.save_meeting(jsonb);
-- base is the version the editor started from. A different version means someone else saved first.
create function public.save_meeting(payload jsonb, base integer) returns jsonb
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
    insert into public.meetings (id, ref, title, type, meeting_date, start_time, duration_minutes, mode, building, room, online_link, created_by)
    select mid, private.free_ref(r.ref, r.meeting_date), r.title, r.type, r.meeting_date, r.start_time, r.duration_minutes, r.mode, r.building, r.room, r.online_link, auth.uid()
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

-- Anyone approved may add a person. Only an admin may change one.
create function public.save_person(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.people := jsonb_populate_record(null::public.people, payload);
begin
  perform private.require_approved();
  insert into public.people (id, name, job_title, department, email) values (r.id, r.name, r.job_title, r.department, r.email) on conflict (id) do nothing;
  if not found and private.is_admin() then
    update public.people set name = r.name, job_title = r.job_title, department = r.department, email = r.email where id = r.id;
  end if;
end;
$$;

create function public.set_reply(meeting uuid, person uuid, answer text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.open_meeting(meeting);
  if person is distinct from private.my_person() and not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.participants set reply = answer where meeting_id = meeting and person_id = person;
  if not found then raise exception 'missing'; end if;
  perform private.note(meeting, 'replied', '{}', (select name || ': ' || reply from public.participants where meeting_id = meeting and person_id = person));
end;
$$;

create function public.log_notice(meeting uuid, persons uuid[], kind text, channel text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.meetings := private.managed_meeting(meeting);
begin
  update public.participants set notice_kind = kind, notice_channel = channel, notice_at = now(), notice_revision = m.revision where meeting_id = meeting and person_id = any(persons);
  perform private.note(meeting, 'notified', '{}', cardinality(persons)::text);
end;
$$;

create function public.set_attendance(meeting uuid, person uuid, state text, arrived time) returns void
language plpgsql security definer set search_path = '' as $$
declare here boolean := state in ('present', 'late');
begin
  perform private.managed_meeting(meeting);
  update public.participants set presence = state, arrived_at = case when here then arrived end,
    signature = case when here then signature end, signed_via = case when here then signed_via end
  where meeting_id = meeting and person_id = person;
  if not found then raise exception 'missing'; end if;
  perform private.clear_approval(meeting);
  perform private.note(meeting, 'attendance');
end;
$$;

create function public.sign_attendance(meeting uuid, person uuid, drawing text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.open_meeting(meeting);
  p public.participants;
  how text := private.signed_how(meeting, person, drawing);
  local_now timestamp := now() at time zone 'Asia/Kuwait';
begin
  select * into p from public.participants where meeting_id = meeting and person_id = person;
  if not found then raise exception 'missing'; end if;
  if m.meeting_date > local_now::date or p.presence in ('excused', 'absent') then raise exception 'invalid'; end if;
  update public.participants set signature = drawing, signed_via = how, presence = coalesce(presence, 'present'),
    arrived_at = coalesce(arrived_at, date_trunc('minute', local_now)::time)
  where id = p.id;
  perform private.clear_approval(meeting);
  perform private.note(meeting, 'signed', '{}', p.name || ': ' || how);
end;
$$;

create function public.sign_minutes(meeting uuid, as_role text, drawing text, base integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.managed_meeting(meeting);
  p public.participants;
  how text;
begin
  -- Nobody signs a text that changed after they read it.
  if m.version <> base then raise exception 'stale'; end if;
  if as_role not in ('chair', 'secretary') then raise exception 'invalid'; end if;
  select * into p from public.participants where meeting_id = meeting and role = as_role;
  if not found then raise exception 'missing'; end if;
  how := private.signed_how(meeting, p.person_id, drawing);
  if as_role = 'chair' then update public.meetings set chair_signature = drawing, chair_signed_via = how where id = meeting;
  else update public.meetings set secretary_signature = drawing, secretary_signed_via = how where id = meeting; end if;
  perform private.note(meeting, 'approved', '{}', p.name || ': ' || how);
end;
$$;

create function public.archive_meeting(meeting uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.meetings := private.managed_meeting(meeting);
begin
  if m.meeting_date > (now() at time zone 'Asia/Kuwait')::date or m.chair_signature is null or m.secretary_signature is null
    or exists (select 1 from public.participants x where x.meeting_id = meeting and (x.presence is null or (x.presence in ('present', 'late') and x.signature is null)))
    or exists (select 1 from public.agenda_items x where x.meeting_id = meeting and x.outcome is null)
    or exists (select 1 from public.decisions x where x.meeting_id = meeting and (btrim(x.text) = ''
      or (x.kind = 'recommendation' and (x.person_id is null or x.due_date is null)) or (x.kind = 'date' and x.status = 'decided' and x.due_date is null)))
  then raise exception 'incomplete'; end if;
  update public.meetings set archived_at = now() where id = meeting;
  perform private.note(meeting, 'archived');
end;
$$;

create function public.reopen_meeting(meeting uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_approved();
  if not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(reason, ''))) not between 3 and 500 then raise exception 'invalid'; end if;
  update public.meetings set archived_at = null, version = version + 1 where id = meeting and archived_at is not null;
  if not found then raise exception 'missing'; end if;
  perform private.clear_approval(meeting);
  perform private.note(meeting, 'reopened', '{}', btrim(reason));
end;
$$;

-- Returns the files to remove from storage. Archived meetings must be reopened first.
create function public.delete_meeting(meeting uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.managed_meeting(meeting);
  files text[] := (select coalesce(array_agg(file_path), '{}') from public.documents where meeting_id = meeting and file_path is not null);
begin
  perform private.note(meeting, 'deleted', '{}', m.title);
  delete from public.meetings where id = meeting;
  return files;
end;
$$;

-- Progress continues after the minutes are archived, and is the only thing that may change in them.
create function public.set_progress(recommendation uuid, state text) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.decisions;
begin
  perform private.require_approved();
  select * into d from public.decisions where id = recommendation and kind = 'recommendation';
  if not found then raise exception 'missing'; end if;
  if d.person_id is distinct from private.my_person() and not private.can_manage(d.meeting_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.decisions set status = state where id = d.id;
  perform private.note(d.meeting_id, 'followup', '{}', left(d.text, 120) || ': ' || state);
end;
$$;

create function public.settle_date(item uuid, day date) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.decisions;
begin
  perform private.require_approved();
  select * into d from public.decisions where id = item and kind = 'date' and status = 'pending';
  if not found or day is null then raise exception 'missing'; end if;
  if not private.can_manage(d.meeting_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.decisions set status = 'decided', due_date = day where id = d.id;
  perform private.note(d.meeting_id, 'followup', '{}', left(d.text, 120) || ': ' || day);
end;
$$;

create function private.can_prepare(document uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_approved() and exists (
    select 1 from public.documents d join public.meetings m on m.id = d.meeting_id
    where d.id = document and m.archived_at is null and (d.prepared_by_id = private.my_person() or private.can_manage(m.id)));
$$;

create function public.set_document_ready(document uuid, ready boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.documents;
begin
  if not private.can_prepare(document) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.documents set is_ready = ready where id = document returning * into d;
  perform private.note(d.meeting_id, 'document', '{}', d.title);
end;
$$;

-- Attaches an uploaded file, or detaches it when path is null. Returns the file it replaced.
create function public.set_document_file(document uuid, path text, name text, size integer) returns text
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents;
begin
  if not private.can_prepare(document) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into d from public.documents where id = document for update;
  if path is not null and (path !~ ('^' || d.meeting_id || '/' || d.id || '/[0-9a-f-]{36}\.[a-z]{3,4}$')
    or not exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = path)) then raise exception 'invalid'; end if;
  update public.documents set file_path = path, file_name = case when path is not null then left(name, 200) end, file_size = case when path is not null then size end,
    is_ready = path is not null or is_ready where id = document;
  perform private.note(d.meeting_id, 'document', '{}', d.title);
  return d.file_path;
end;
$$;

create function public.get_document_file(document uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('path', file_path, 'name', file_name) from public.documents where id = document and file_path is not null and private.is_approved();
$$;

-- One meeting for those who run it, or the latest activity on the whole site for an admin.
create function public.get_history(meeting uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_admin() or (meeting is not null and private.can_manage(meeting))) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(l) - 'actor_id' order by l.at desc, l.id desc), '[]')
    from (select * from public.meeting_log where meeting is null or meeting_id = meeting order by at desc, id desc limit 100) l);
end;
$$;

-- Restores a backup or the samples, signatures included. Admin only.
create function public.import_meeting(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.meetings := jsonb_populate_record(null::public.meetings, payload->'meeting');
begin
  if not private.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if r.chair_signature is not null then perform private.check_drawing(r.chair_signature); end if;
  if r.secretary_signature is not null then perform private.check_drawing(r.secretary_signature); end if;
  perform private.check_drawing(p->>'signature') from jsonb_array_elements(payload->'participants') p where p->>'signature' is not null;
  if not exists (select 1 from public.meetings where id = r.id) then
    insert into public.meetings (id, ref, title, type, meeting_date, start_time, duration_minutes, mode, building, room, online_link, created_by)
    values (r.id, private.free_ref(r.ref, r.meeting_date), r.title, r.type, r.meeting_date, r.start_time, r.duration_minutes, r.mode, r.building, r.room, r.online_link, auth.uid());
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

create or replace function public.list_accounts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  return jsonb_build_object(
    'accounts', (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('email', u.email, 'person_id', x.id) order by p.is_approved, p.created_at), '[]')
      from public.profiles p join auth.users u on u.id = p.id left join public.people x on x.profile_id = p.id),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'email', x.email, 'profile_id', x.profile_id) order by x.name), '[]') from public.people x));
end;
$$;

-- Says which participant an account belongs to. With add_new, the participant is made from the account.
create function public.link_account(account uuid, person uuid, add_new boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if person is not null and exists (select 1 from public.people where id = person and profile_id <> account) then raise exception 'taken'; end if;
  update public.people set profile_id = null where profile_id = account;
  if add_new then
    insert into public.people (name, department, email, profile_id) select p.full_name, p.department, u.email, p.id from public.profiles p join auth.users u on u.id = p.id where p.id = account;
  elsif person is not null then
    update public.people set profile_id = account where id = person;
  end if;
end;
$$;

-- Files --------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('documents', 'documents', false, 20971520, array[
  'application/pdf', 'image/png', 'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation']);

create function private.path_document(path text) returns uuid
language sql immutable set search_path = '' as $$
  select case when path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z]{3,4}$' then split_part(path, '/', 2)::uuid end;
$$;
create function private.is_attached(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents where file_path = path);
$$;
create policy "Read meeting files" on storage.objects for select to authenticated using (bucket_id = 'documents' and (select private.is_approved()));
create policy "Add files to own documents" on storage.objects for insert to authenticated with check (bucket_id = 'documents' and private.can_prepare(private.path_document(name)));
-- Only a file that no document uses may be removed.
create policy "Remove unused files" on storage.objects for delete to authenticated using (bucket_id = 'documents' and (select private.is_approved()) and not private.is_attached(name));

revoke execute on all functions in schema private from public;
grant execute on function private.is_approved(), private.is_admin(), private.my_person(), private.can_manage(uuid), private.can_prepare(uuid), private.path_document(text), private.is_attached(text) to authenticated;
revoke execute on function public.get_data(), public.save_meeting(jsonb, integer), public.save_person(jsonb), public.set_reply(uuid, uuid, text), public.log_notice(uuid, uuid[], text, text),
  public.set_attendance(uuid, uuid, text, time), public.sign_attendance(uuid, uuid, text), public.sign_minutes(uuid, text, text, integer), public.archive_meeting(uuid),
  public.reopen_meeting(uuid, text), public.delete_meeting(uuid), public.set_progress(uuid, text), public.settle_date(uuid, date), public.set_document_ready(uuid, boolean),
  public.set_document_file(uuid, text, text, integer), public.get_document_file(uuid), public.get_history(uuid), public.import_meeting(jsonb), public.list_accounts(), public.link_account(uuid, uuid, boolean) from public, anon;
grant execute on function public.get_data(), public.save_meeting(jsonb, integer), public.save_person(jsonb), public.set_reply(uuid, uuid, text), public.log_notice(uuid, uuid[], text, text),
  public.set_attendance(uuid, uuid, text, time), public.sign_attendance(uuid, uuid, text), public.sign_minutes(uuid, text, text, integer), public.archive_meeting(uuid),
  public.reopen_meeting(uuid, text), public.delete_meeting(uuid), public.set_progress(uuid, text), public.settle_date(uuid, date), public.set_document_ready(uuid, boolean),
  public.set_document_file(uuid, text, text, integer), public.get_document_file(uuid), public.get_history(uuid), public.import_meeting(jsonb), public.list_accounts(), public.link_account(uuid, uuid, boolean) to authenticated;

create function public.count_requests() returns integer
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then (select count(*)::integer from public.profiles where not is_approved) else 0 end;
$$;
revoke execute on function public.count_requests() from public, anon;
grant execute on function public.count_requests() to authenticated;
