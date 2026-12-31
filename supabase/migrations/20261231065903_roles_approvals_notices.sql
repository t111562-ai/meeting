-- Roles, approval by members, locked signatures and notifications inside the site.
-- Employees see the meetings they are named in. Only admins and managers write.

alter table public.profiles add column is_manager boolean not null default false,
  add constraint profiles_manager_is_approved check (is_approved or not is_manager);

alter table public.meetings
  -- When the minutes were sent for approval. Empty again as soon as they change.
  add column review_at timestamptz,
  add column chair_signed_at timestamptz,
  add column secretary_signed_at timestamptz;

alter table public.participants drop constraint participants_reply_check;
alter table public.participants drop constraint participants_notice_channel_check;
alter table public.participants
  add constraint participants_reply_check check (reply in ('pending', 'yes', 'no', 'postpone')),
  add constraint participants_notice_channel_check check (notice_channel in ('email', 'whatsapp', 'copy', 'site')),
  add column reply_note text check (char_length(reply_note) <= 300),
  add column signed_at timestamptz,
  -- A member's answer on the minutes. The chair and the secretary sign on the meeting itself.
  add column minutes_state text check (minutes_state in ('approved', 'changes')),
  add column minutes_signature text,
  add column minutes_at timestamptz,
  add constraint participants_approval_is_signed check (coalesce(minutes_state = 'approved', false) = (minutes_signature is not null));

create table public.signature_requests (
  id uuid primary key,
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  -- One person's attendance signature, or every signature on the minutes when empty.
  person_id uuid,
  person_name text,
  reason text not null check (char_length(reason) between 3 and 500),
  state text not null default 'open' check (state in ('open', 'accepted', 'declined')),
  asked_by uuid references public.profiles(id) on delete set null,
  asked_name text not null,
  asked_at timestamptz not null default now(),
  answered_name text,
  answered_at timestamptz
);
create unique index signature_requests_one_open on public.signature_requests (meeting_id, person_id) nulls not distinct where state = 'open';
create index on public.signature_requests (asked_by);

create table public.notifications (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  meeting_id uuid references public.meetings(id) on delete cascade,
  kind text not null check (kind in ('invited', 'changed', 'cancelled', 'reminder', 'replied', 'review', 'approved', 'changes', 'comment', 'answered', 'archived', 'task', 'progress', 'unsign_ask', 'unsign_yes', 'unsign_no', 'unsigned')),
  actor_id uuid,
  actor_name text not null,
  detail text,
  at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.notifications (profile_id, id desc);
create index on public.notifications (meeting_id);

-- Both are reached through functions only.
alter table public.signature_requests enable row level security;
alter table public.notifications enable row level security;
revoke all on public.signature_requests, public.notifications from anon, authenticated;

alter table public.meeting_log drop constraint meeting_log_action_check;
alter table public.meeting_log add constraint meeting_log_action_check check (action in
  ('created', 'edited', 'notified', 'replied', 'attendance', 'signed', 'approved', 'archived', 'reopened', 'deleted', 'document', 'followup', 'restored', 'hidden', 'shown', 'voted', 'comment',
   'review', 'changes', 'unsign_ask', 'unsign_no', 'unsigned'));

-- Who may do what --------------------------------------------------------------

create function private.is_writer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and is_approved and (is_admin or is_manager));
$$;

-- Everyone sees the meetings they are named in. A manager also sees those they made, and an admin every meeting that is not private.
create or replace function private.can_see(meeting uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_approved() and exists (
    select 1 from public.meetings m where m.id = meeting and (
      (private.is_admin() and not m.is_private)
      or (m.created_by = (select auth.uid()) and private.is_writer())
      or exists (select 1 from public.participants p where p.meeting_id = m.id and p.person_id = private.my_person())));
$$;

-- An admin runs every meeting that is not private. A manager runs those they made, chair or keep the minutes of.
create or replace function private.can_manage(meeting uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_writer() and exists (
    select 1 from public.meetings m where m.id = meeting and (
      (private.is_admin() and not m.is_private) or m.created_by = (select auth.uid())
      or exists (select 1 from public.participants p where p.meeting_id = m.id and p.role in ('chair', 'secretary') and p.person_id = private.my_person())));
$$;

-- The list of people, with their addresses, is for those who invite them.
drop policy "Approved accounts read" on public.people;
create policy "Writers read, others only themselves" on public.people for select to authenticated using ((select private.is_writer()) or profile_id = (select auth.uid()));

-- Rooms taken by meetings a writer cannot see. Only the place and time, so nobody books over them.
create or replace function private.hidden_bookings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', m.meeting_date, 'time', m.start_time, 'duration', m.duration_minutes, 'building', m.building, 'room', m.room) order by m.meeting_date, m.start_time), '[]')
  from public.meetings m
  where private.is_writer() and m.archived_at is null and m.mode <> 'online' and m.meeting_date >= (now() at time zone 'Asia/Kuwait')::date and not private.can_see(m.id);
$$;

-- Notifications ------------------------------------------------------------------

-- Nobody is told about what they did themselves. The same news twice stays one line until it is read.
create function private.tell(meeting uuid, who uuid[], what text, words text default null) returns void
language plpgsql set search_path = '' as $$
declare me uuid := auth.uid();
begin
  delete from public.notifications n where n.profile_id = any(who) and (
    (n.read_at is null and n.meeting_id = meeting and n.kind = what and n.actor_id is not distinct from me and (what = 'replied' or n.detail is not distinct from words))
    or n.at < now() - interval '180 days');
  insert into public.notifications (profile_id, meeting_id, kind, actor_id, actor_name, detail)
  select distinct w, meeting, what, me, coalesce((select full_name from public.profiles where id = me), '-'), left(words, 400)
  from unnest(who) w where w is not null and w is distinct from me;
end;
$$;

-- The accounts of a meeting's people: all of them, or only those given.
create function private.accounts_of(meeting uuid, persons uuid[] default null) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct a.id), '{}') from public.participants p join public.people x on x.id = p.person_id join public.profiles a on a.id = x.profile_id
  where p.meeting_id = meeting and a.is_approved and (persons is null or p.person_id = any(persons));
$$;

create function private.admins() returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.profiles where is_admin;
$$;

-- Those who run a meeting. An open meeting without anyone falls to the admins.
create function private.crew(meeting uuid) returns uuid[]
language plpgsql stable set search_path = '' as $$
declare
  found_ids uuid[];
begin
  select array_agg(distinct a.id) into found_ids from public.meetings m join public.profiles a on a.is_approved and (a.is_admin or a.is_manager)
  where m.id = meeting and (a.id = m.created_by or exists (
    select 1 from public.participants p join public.people x on x.id = p.person_id where p.meeting_id = m.id and p.role in ('chair', 'secretary') and x.profile_id = a.id));
  if found_ids is null and not (select is_private from public.meetings where id = meeting) then return private.admins(); end if;
  return coalesce(found_ids, '{}');
end;
$$;

-- Tells people with an account inside the site, and records that they were told.
create function private.tell_date(meeting uuid, persons uuid[], how text) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.tell(meeting, private.accounts_of(meeting, persons), case how when 'invite' then 'invited' when 'update' then 'changed' else 'reminder' end);
  update public.participants p set notice_kind = how, notice_channel = 'site', notice_at = now(), notice_revision = m.revision
  from public.meetings m where m.id = tell_date.meeting and p.meeting_id = m.id and p.person_id = any(persons)
    and exists (select 1 from public.people x join public.profiles a on a.id = x.profile_id where x.id = p.person_id and a.is_approved);
end;
$$;

create function private.my_notices() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc), '[]') from (
    select n.id, n.kind, n.actor_name, n.detail, n.at, n.read_at is not null as is_read, case when private.can_see(n.meeting_id) then n.meeting_id end as meeting_id,
      -- The admin who answers for a private meeting learns its number only.
      case when n.meeting_id is null then null when private.can_see(n.meeting_id) then m.title else m.ref end as title
    from public.notifications n left join public.meetings m on m.id = n.meeting_id
    where private.is_approved() and n.profile_id = (select auth.uid()) and (n.meeting_id is null or n.kind = 'unsign_ask' or private.can_see(n.meeting_id))
    order by n.id desc limit 40) r;
$$;

-- Marks the given ones as read, or all of them.
create function public.read_notices(items bigint[]) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where profile_id = (select auth.uid()) and read_at is null and (items is null or id = any(items));
$$;

-- Signatures ----------------------------------------------------------------------

create function private.minutes_signed(meeting uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.meetings m where m.id = meeting and (m.chair_signature is not null or m.secretary_signature is not null))
    or exists (select 1 from public.participants p where p.meeting_id = meeting and p.minutes_signature is not null);
$$;

-- Called before any change to what the minutes say. Signed minutes never change. Others go back to being a draft.
create function private.change_minutes(meeting uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if private.minutes_signed(meeting) then raise exception 'signed' using errcode = '42501'; end if;
  update public.meetings set review_at = null where id = meeting and review_at is not null;
  update public.participants set minutes_state = null, minutes_at = null where meeting_id = meeting and minutes_state is not null;
end;
$$;

create or replace function private.clear_approval(meeting uuid) returns void
language sql set search_path = '' as $$
  update public.meetings set review_at = null, chair_signature = null, secretary_signature = null, chair_signed_via = null, secretary_signed_via = null, chair_signed_at = null, secretary_signed_at = null where id = meeting;
  update public.participants set minutes_state = null, minutes_signature = null, minutes_at = null where meeting_id = meeting;
$$;

create or replace function public.sign_attendance(meeting uuid, person uuid, drawing text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.open_meeting(meeting);
  p public.participants;
  how text := private.signed_how(meeting, person, drawing);
  local_now timestamp := now() at time zone 'Asia/Kuwait';
begin
  select * into p from public.participants where meeting_id = meeting and person_id = person;
  if not found then raise exception 'missing'; end if;
  if p.signature = drawing then return; end if;
  if p.signature is not null then raise exception 'signed' using errcode = '42501'; end if;
  if m.meeting_date > local_now::date or p.presence in ('excused', 'absent') then raise exception 'invalid'; end if;
  if p.presence is null then perform private.change_minutes(meeting); end if;
  update public.participants set signature = drawing, signed_via = how, signed_at = now(), presence = coalesce(presence, 'present'),
    arrived_at = coalesce(arrived_at, date_trunc('minute', local_now)::time)
  where id = p.id;
  perform private.note(meeting, 'signed', '{}', p.name || ': ' || how);
end;
$$;

create or replace function public.set_attendance(meeting uuid, person uuid, state text, arrived time) returns void
language plpgsql security definer set search_path = '' as $$
declare here boolean := state in ('present', 'late');
begin
  perform private.managed_meeting(meeting);
  if not coalesce(here, false) and exists (select 1 from public.participants where meeting_id = meeting and person_id = person and signature is not null) then
    raise exception 'signed' using errcode = '42501';
  end if;
  perform private.change_minutes(meeting);
  update public.participants set presence = state, arrived_at = case when here then arrived end where meeting_id = meeting and person_id = person;
  if not found then raise exception 'missing'; end if;
  if not here then delete from public.votes where meeting_id = meeting and person_id = person; end if;
  perform private.note(meeting, 'attendance');
end;
$$;

-- Everything the minutes need before anyone signs them.
create function private.is_complete(meeting uuid) returns boolean
language sql stable set search_path = '' as $$
  select (select m.meeting_date <= (now() at time zone 'Asia/Kuwait')::date from public.meetings m where m.id = meeting)
    and not exists (select 1 from public.participants x where x.meeting_id = meeting and x.presence is null)
    and not exists (select 1 from public.agenda_items x where x.meeting_id = meeting and x.outcome is null)
    and not exists (select 1 from public.decisions x where x.meeting_id = meeting and (btrim(x.text) = ''
      or (x.kind = 'recommendation' and (x.person_id is null or x.due_date is null)) or (x.kind = 'date' and x.status = 'decided' and x.due_date is null)))
    and not exists (select 1 from public.decisions x where x.meeting_id = meeting and x.voting and (not private.has_quorum(meeting)
      or exists (select 1 from public.participants p where p.meeting_id = meeting and p.role <> 'guest' and p.presence in ('present', 'late')
        and not exists (select 1 from public.votes v where v.decision_id = x.id and v.person_id = p.person_id))));
$$;

-- Those asked to approve: the chair, the secretary and every member who was there.
create function private.approvers(meeting uuid) returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(p.person_id), '{}') from public.participants p
  where p.meeting_id = meeting and (p.role in ('chair', 'secretary') or (p.role = 'member' and p.presence in ('present', 'late')));
$$;

create function public.send_for_approval(meeting uuid, base integer) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.meetings := private.managed_meeting(meeting);
begin
  if m.version <> base then raise exception 'stale'; end if;
  if m.review_at is not null then return; end if;
  if not private.is_complete(meeting) or exists (select 1 from public.minutes_comments x where x.meeting_id = meeting and x.state = 'open') then raise exception 'incomplete'; end if;
  perform private.clear_approval(meeting);
  update public.meetings set review_at = now() where id = meeting;
  perform private.note(meeting, 'review');
  perform private.tell(meeting, private.accounts_of(meeting, private.approvers(meeting)), 'review');
end;
$$;

-- The chair and the secretary. Someone with an account signs only from it.
create or replace function public.sign_minutes(meeting uuid, as_role text, drawing text, base integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.open_meeting(meeting);
  p public.participants;
  old text;
  how text;
begin
  if as_role not in ('chair', 'secretary') then raise exception 'invalid'; end if;
  select * into p from public.participants where meeting_id = meeting and role = as_role;
  if not found then raise exception 'missing'; end if;
  how := private.signed_how(meeting, p.person_id, drawing);
  old := case as_role when 'chair' then m.chair_signature else m.secretary_signature end;
  if old = drawing then return; end if;
  if old is not null then raise exception 'signed' using errcode = '42501'; end if;
  -- Nobody signs a draft, or a text that changed after they read it.
  if m.version <> base then raise exception 'stale'; end if;
  if m.review_at is null then raise exception 'not_sent'; end if;
  if as_role = 'chair' then update public.meetings set chair_signature = drawing, chair_signed_via = how, chair_signed_at = now() where id = meeting;
  else update public.meetings set secretary_signature = drawing, secretary_signed_via = how, secretary_signed_at = now() where id = meeting; end if;
  update public.participants set minutes_state = null, minutes_at = null where id = p.id;
  perform private.note(meeting, 'approved', '{}', p.name || ': ' || how);
  perform private.tell(meeting, private.crew(meeting), 'approved', p.name);
end;
$$;

-- A member approves from their own account only.
create function public.approve_minutes(meeting uuid, drawing text, base integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.open_meeting(meeting);
  p public.participants;
begin
  perform private.check_drawing(drawing);
  select * into p from public.participants where meeting_id = meeting and person_id = private.my_person();
  if not found or drawing = 'paper' or p.role in ('chair', 'secretary') or not p.person_id = any(private.approvers(meeting)) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p.minutes_signature = drawing then return; end if;
  if p.minutes_signature is not null then raise exception 'signed' using errcode = '42501'; end if;
  if m.version <> base then raise exception 'stale'; end if;
  if m.review_at is null then raise exception 'not_sent'; end if;
  update public.participants set minutes_state = 'approved', minutes_signature = drawing, minutes_at = now() where id = p.id;
  perform private.note(meeting, 'approved', '{}', p.name || ': account');
  perform private.tell(meeting, private.crew(meeting), 'approved', p.name);
end;
$$;

-- Sends the minutes back with a note, which stays open until those who run the meeting answer it.
create function public.ask_changes(item uuid, meeting uuid, topic uuid, words text, base integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.open_meeting(meeting);
  p public.participants;
  said text := btrim(coalesce(words, ''));
begin
  select * into p from public.participants where meeting_id = meeting and person_id = private.my_person();
  if not found or not p.person_id = any(private.approvers(meeting)) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.minutes_comments where id = item) then return; end if;
  if char_length(said) not between 1 and 1000 or (topic is not null and not exists (select 1 from public.agenda_items a where a.id = topic and a.meeting_id = meeting)) then raise exception 'invalid'; end if;
  if p.minutes_signature is not null or (p.role = 'chair' and m.chair_signature is not null) or (p.role = 'secretary' and m.secretary_signature is not null) then raise exception 'signed' using errcode = '42501'; end if;
  if m.version <> base then raise exception 'stale'; end if;
  if m.review_at is null then raise exception 'not_sent'; end if;
  insert into public.minutes_comments (id, meeting_id, agenda_item_id, author_id, author_name, body)
  values (item, meeting, topic, auth.uid(), (select full_name from public.profiles where id = auth.uid()), said);
  update public.participants set minutes_state = 'changes', minutes_at = now() where id = p.id;
  perform private.note(meeting, 'changes', '{}', left(said, 120));
  perform private.tell(meeting, private.crew(meeting), 'changes', said);
end;
$$;

create or replace function public.archive_meeting(meeting uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.managed_meeting(meeting);
  d public.decisions;
begin
  if m.chair_signature is null or m.secretary_signature is null or not private.is_complete(meeting)
    or exists (select 1 from public.participants x where x.meeting_id = meeting and x.presence in ('present', 'late') and x.signature is null)
    or exists (select 1 from public.minutes_comments x where x.meeting_id = meeting and x.state = 'open')
  then raise exception 'incomplete'; end if;
  update public.meetings set archived_at = now() where id = meeting;
  perform private.note(meeting, 'archived');
  perform private.tell(meeting, private.accounts_of(meeting), 'archived');
  for d in select * from public.decisions where meeting_id = meeting and kind = 'recommendation' and status <> 'done' loop
    perform private.tell(meeting, private.accounts_of(meeting, array[d.person_id]), 'task', d.text);
  end loop;
end;
$$;

-- Takes signatures away. Only the functions below call it, once an admin has agreed.
create function private.unsign(meeting uuid, person uuid, reason text) returns void
language plpgsql set search_path = '' as $$
declare
  told uuid[];
  who text := (select name from public.participants where meeting_id = meeting and person_id = person);
begin
  if person is not null then
    told := private.accounts_of(meeting, array[person]);
    update public.participants set signature = null, signed_via = null, signed_at = null where meeting_id = meeting and person_id = person;
  else
    select private.accounts_of(meeting, array_agg(p.person_id)) into told from public.participants p join public.meetings m on m.id = p.meeting_id
    where m.id = meeting and (p.minutes_signature is not null or (p.role = 'chair' and m.chair_signature is not null) or (p.role = 'secretary' and m.secretary_signature is not null));
    perform private.clear_approval(meeting);
    update public.meetings set archived_at = null, version = version + 1 where id = meeting;
  end if;
  perform private.note(meeting, 'unsigned', '{}', concat_ws(': ', who, reason));
  perform private.tell(meeting, coalesce(told, '{}'), 'unsigned', reason);
end;
$$;

-- Asked by those who run the meeting or by the signer. From an admin it takes effect at once.
create function public.ask_unsign(item uuid, meeting uuid, person uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings;
  p public.participants;
  why text := btrim(coalesce(reason, ''));
  me uuid := private.my_person();
  mine boolean;
  my_name text := (select full_name from public.profiles where id = auth.uid());
begin
  perform private.require_approved();
  if exists (select 1 from public.signature_requests where id = item) then return; end if;
  select * into m from public.meetings where id = meeting for update;
  if not found or not private.can_see(meeting) then raise exception 'missing'; end if;
  if char_length(why) not between 3 and 500 then raise exception 'invalid'; end if;
  if person is not null then
    if m.archived_at is not null then raise exception 'locked'; end if;
    select * into p from public.participants where meeting_id = meeting and person_id = person;
    if p.signature is null then raise exception 'missing'; end if;
    mine := person is not distinct from me;
  else
    if not private.minutes_signed(meeting) then raise exception 'missing'; end if;
    mine := exists (select 1 from public.participants x where x.meeting_id = meeting and x.person_id = me
      and (x.minutes_signature is not null or (x.role = 'chair' and m.chair_signature is not null) or (x.role = 'secretary' and m.secretary_signature is not null)));
  end if;
  if not mine and not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if private.is_admin() then
    update public.signature_requests r set state = 'accepted', answered_name = my_name, answered_at = now() where r.meeting_id = m.id and r.person_id is not distinct from person and r.state = 'open';
    insert into public.signature_requests (id, meeting_id, person_id, person_name, reason, state, asked_by, asked_name, answered_name, answered_at)
    values (item, meeting, person, p.name, why, 'accepted', auth.uid(), my_name, my_name, now());
    perform private.unsign(meeting, person, why);
    return;
  end if;
  insert into public.signature_requests (id, meeting_id, person_id, person_name, reason, asked_by, asked_name) values (item, meeting, person, p.name, why, auth.uid(), my_name) on conflict do nothing;
  if not found then raise exception 'already_asked'; end if;
  perform private.note(meeting, 'unsign_ask', '{}', concat_ws(': ', p.name, why));
  perform private.tell(meeting, private.admins(), 'unsign_ask', why);
end;
$$;

create function public.answer_unsign(item uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.signature_requests;
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if accept is null then raise exception 'invalid'; end if;
  perform 1 from public.meetings m where m.id = (select meeting_id from public.signature_requests where id = item) for update;
  update public.signature_requests set state = case when accept then 'accepted' else 'declined' end, answered_name = (select full_name from public.profiles where id = auth.uid()), answered_at = now()
  where id = item and state = 'open' returning * into r;
  if not found then raise exception 'missing'; end if;
  -- Archived meanwhile: one attendance signature cannot leave a finished record.
  if accept and r.person_id is not null and (select archived_at from public.meetings where id = r.meeting_id) is not null then raise exception 'locked'; end if;
  if accept then perform private.unsign(r.meeting_id, r.person_id, r.reason);
  else perform private.note(r.meeting_id, 'unsign_no', '{}', concat_ws(': ', r.person_name, r.reason)); end if;
  perform private.tell(r.meeting_id, array[r.asked_by], case when accept then 'unsign_yes' else 'unsign_no' end, r.reason);
end;
$$;

-- Requests waiting for an answer: all of them for an admin, and those of a meeting for the people who can see it.
create function private.open_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'meeting_id', r.meeting_id, 'title', case when private.can_see(m.id) then m.title end, 'ref', m.ref, 'person_id', r.person_id,
    'person_name', r.person_name, 'reason', r.reason, 'asked_name', r.asked_name, 'asked_at', r.asked_at) order by r.asked_at), '[]')
  from public.signature_requests r join public.meetings m on m.id = r.meeting_id
  where r.state = 'open' and private.is_approved() and (private.is_admin() or private.can_see(m.id));
$$;

-- Reopening takes signatures away, so it is for an admin. Others ask with ask_unsign.
create or replace function public.reopen_meeting(meeting uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_approved();
  if not private.is_admin() or not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(reason, ''))) not between 3 and 500 then raise exception 'invalid'; end if;
  if not exists (select 1 from public.meetings where id = meeting and archived_at is not null) then raise exception 'missing'; end if;
  perform private.unsign(meeting, null, btrim(reason));
end;
$$;

-- Changes -------------------------------------------------------------------------

create or replace function public.save_meeting(payload jsonb, base integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := (payload->'meeting'->>'id')::uuid;
  current public.meetings;
  before jsonb;
  after jsonb;
  signed_before jsonb;
  named uuid[];
  changed text[];
  gone text[];
  result public.meetings;
begin
  if not private.is_writer() then raise exception 'not_allowed' using errcode = '42501'; end if;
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
    named := (select array_agg(person_id) from public.participants where meeting_id = mid);
    signed_before := private.signed_sheet(mid);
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
      perform private.change_minutes(mid);
      -- People who signed the attendance sheet stay on it, under the same name and date.
      if signed_before is not null and private.signed_sheet(mid) is distinct from signed_before then raise exception 'signed' using errcode = '42501'; end if;
      perform private.note(mid, 'edited', changed);
    end if;
    update public.meetings set version = version + 1 where id = mid;
  end if;
  select * into result from public.meetings where id = mid;
  if result.meeting_date >= (now() at time zone 'Asia/Kuwait')::date then
    perform private.tell_date(mid, (select coalesce(array_agg(person_id), '{}') from public.participants where meeting_id = mid and not person_id = any(coalesce(named, '{}'))), 'invite');
    if named is not null and (result.meeting_date, result.start_time, result.mode, result.building, result.room, result.online_link)
      is distinct from (current.meeting_date, current.start_time, current.mode, current.building, current.room, current.online_link) then
      perform private.tell_date(mid, named, 'update');
    end if;
  end if;
  return jsonb_build_object('version', result.version, 'ref', result.ref, 'removed_files', coalesce(gone, '{}'));
end;
$$;

create function private.signed_sheet(meeting uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_agg(jsonb_build_array(p.person_id, p.name, p.role, m.meeting_date) order by p.person_id)
  from public.participants p join public.meetings m on m.id = p.meeting_id where m.id = meeting and p.signature is not null;
$$;

create or replace function public.delete_meeting(meeting uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  m public.meetings := private.managed_meeting(meeting);
  files text[] := (select coalesce(array_agg(file_path), '{}') from public.documents where meeting_id = meeting and file_path is not null);
  told uuid[] := private.accounts_of(meeting);
begin
  if not private.is_admin() and (private.minutes_signed(meeting) or exists (select 1 from public.participants p where p.meeting_id = meeting and p.signature is not null)) then
    raise exception 'signed' using errcode = '42501';
  end if;
  perform private.note(meeting, 'deleted', '{}', m.title);
  insert into private.leftover_files (path, removed_by) select f, auth.uid() from unnest(files) f on conflict (path) do nothing;
  delete from public.meetings where id = meeting;
  if m.meeting_date >= (now() at time zone 'Asia/Kuwait')::date then perform private.tell(null, told, 'cancelled', m.title); end if;
  return files;
end;
$$;

create or replace function public.save_person(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.people := jsonb_populate_record(null::public.people, payload);
begin
  if not private.is_writer() then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into public.people (id, name, job_title, department, email) values (r.id, r.name, r.job_title, r.department, r.email) on conflict (id) do nothing;
  if not found and private.is_admin() then
    update public.people set name = r.name, job_title = r.job_title, department = r.department, email = r.email where id = r.id;
  end if;
end;
$$;

drop function public.set_reply(uuid, uuid, text);
create function public.set_reply(meeting uuid, person uuid, answer text, words text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.participants;
begin
  perform private.open_meeting(meeting);
  if person is distinct from private.my_person() and not private.can_manage(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.participants set reply = answer, reply_note = case when answer in ('no', 'postpone') then nullif(btrim(words), '') end where meeting_id = meeting and person_id = person returning * into p;
  if not found then raise exception 'missing'; end if;
  perform private.note(meeting, 'replied', '{}', p.name || ': ' || p.reply);
  if person is not distinct from private.my_person() and answer <> 'pending' then perform private.tell(meeting, private.crew(meeting), 'replied', concat_ws(E'\n', p.reply, p.reply_note)); end if;
end;
$$;

create or replace function public.log_notice(meeting uuid, persons uuid[], kind text, channel text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.meetings := private.managed_meeting(meeting);
begin
  if channel = 'site' then perform private.tell_date(meeting, persons, kind);
  else update public.participants set notice_kind = kind, notice_channel = channel, notice_at = now(), notice_revision = m.revision where meeting_id = meeting and person_id = any(persons); end if;
  perform private.note(meeting, 'notified', '{}', cardinality(persons)::text);
end;
$$;

create or replace function public.cast_vote(decision uuid, person uuid, answer text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := (select meeting_id from public.decisions where id = decision);
  d public.decisions;
  p public.participants;
  old public.votes;
  mine boolean := person is not distinct from private.my_person();
begin
  perform private.open_meeting(mid);
  select * into d from public.decisions where id = decision;
  select * into p from public.participants where meeting_id = mid and person_id = person;
  if d.id is null or p.id is null then raise exception 'missing'; end if;
  if not mine and not private.can_manage(mid) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if answer is null or not d.voting or p.role = 'guest' or p.presence is null or p.presence not in ('present', 'late') then raise exception 'invalid'; end if;
  if not private.has_quorum(mid) then raise exception 'no_quorum'; end if;
  select * into old from public.votes where decision_id = decision and person_id = person;
  if not mine and old.cast_via = 'account' then raise exception 'own_vote' using errcode = '42501'; end if;
  if old.choice = answer and (old.cast_via = 'account' or not mine) then return; end if;
  perform private.change_minutes(mid);
  insert into public.votes (decision_id, person_id, meeting_id, choice, cast_via) values (decision, person, mid, answer, case when mine then 'account' else 'organiser' end)
  on conflict (decision_id, person_id) do update set choice = excluded.choice, cast_via = excluded.cast_via;
  perform private.note(mid, 'voted', '{}', left(d.text, 80) || ' · ' || p.name || ': ' || answer);
end;
$$;

create or replace function public.add_comment(item uuid, meeting uuid, topic uuid, words text) returns void
language plpgsql security definer set search_path = '' as $$
declare said text := btrim(coalesce(words, ''));
begin
  perform private.open_meeting(meeting);
  if not private.can_comment(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(said) not between 1 and 1000 or (topic is not null and not exists (select 1 from public.agenda_items a where a.id = topic and a.meeting_id = meeting)) then raise exception 'invalid'; end if;
  insert into public.minutes_comments (id, meeting_id, agenda_item_id, author_id, author_name, body)
  values (item, meeting, topic, auth.uid(), (select full_name from public.profiles where id = auth.uid()), said) on conflict (id) do nothing;
  if found then
    perform private.note(meeting, 'comment', '{}', left(said, 120));
    perform private.tell(meeting, private.crew(meeting), 'comment', said);
  end if;
end;
$$;

create or replace function public.answer_comment(item uuid, verdict text, words text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := (select meeting_id from public.minutes_comments where id = item);
  c public.minutes_comments;
begin
  perform private.managed_meeting(mid);
  if verdict is null or verdict = 'open' then raise exception 'invalid'; end if;
  update public.minutes_comments set state = verdict, reply = nullif(btrim(coalesce(words, '')), '') where id = item returning * into c;
  if not found then raise exception 'missing'; end if;
  perform private.note(mid, 'comment', '{}', left(c.body, 120) || ': ' || verdict);
  perform private.tell(mid, array[c.author_id], 'answered', concat_ws(E'\n', verdict, c.reply));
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
  perform private.tell(d.meeting_id, private.crew(d.meeting_id), 'progress', concat_ws(E'\n', state, d.text));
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
  perform private.check_drawing(s) from jsonb_array_elements(payload->'participants') p, unnest(array[p->>'signature', p->>'minutes_signature']) s where s is not null;
  if not exists (select 1 from public.meetings where id = r.id) then
    insert into public.meetings (id, ref, title, type, meeting_date, start_time, duration_minutes, mode, building, room, online_link, is_private, created_by)
    values (r.id, private.free_ref(r.ref, r.meeting_date), r.title, r.type, r.meeting_date, r.start_time, r.duration_minutes, r.mode, r.building, r.room, r.online_link, coalesce(r.is_private, false), auth.uid());
  elsif not private.can_manage(r.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.write_meeting(payload);
  update public.decisions t set status = e->>'status' from jsonb_array_elements(payload->'decisions') e where t.id = (e->>'id')::uuid and t.meeting_id = r.id;
  update public.documents t set is_ready = (e->>'is_ready')::boolean from jsonb_array_elements(payload->'documents') e where t.id = (e->>'id')::uuid and t.meeting_id = r.id;
  update public.participants t set reply = p.reply, reply_note = p.reply_note, notice_kind = p.notice_kind, notice_channel = p.notice_channel, notice_at = p.notice_at, notice_revision = p.notice_revision,
    presence = p.presence, arrived_at = p.arrived_at, signature = p.signature, signed_via = p.signed_via, signed_at = p.signed_at,
    minutes_state = p.minutes_state, minutes_signature = p.minutes_signature, minutes_at = p.minutes_at
  from jsonb_populate_recordset(null::public.participants, payload->'participants') p where t.meeting_id = r.id and t.person_id = p.person_id;
  delete from public.votes where meeting_id = r.id;
  insert into public.votes (decision_id, person_id, meeting_id, choice, cast_via)
  select v.decision_id, v.person_id, r.id, v.choice, v.cast_via from jsonb_populate_recordset(null::public.votes, payload->'votes') v
  join public.decisions d on d.id = v.decision_id and d.meeting_id = r.id and d.voting;
  insert into public.minutes_comments (id, meeting_id, agenda_item_id, author_name, body, state, reply, created_at)
  select c.id, r.id, (select a.id from public.agenda_items a where a.id = c.agenda_item_id and a.meeting_id = r.id), c.author_name, c.body, c.state, c.reply, coalesce(c.created_at, now())
  from jsonb_populate_recordset(null::public.minutes_comments, payload->'comments') c on conflict (id) do nothing;
  update public.meetings set chair_signature = r.chair_signature, secretary_signature = r.secretary_signature, chair_signed_via = r.chair_signed_via,
    secretary_signed_via = r.secretary_signed_via, chair_signed_at = r.chair_signed_at, secretary_signed_at = r.secretary_signed_at,
    -- A copy from before approvals were sent keeps its signatures.
    review_at = coalesce(r.review_at, case when coalesce(r.chair_signature, r.secretary_signature) is not null then now() end), archived_at = r.archived_at, version = version + 1 where id = r.id;
  perform private.note(r.id, 'restored');
end;
$$;

create or replace function public.get_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'me', jsonb_build_object('person_id', private.my_person(), 'is_admin', private.is_admin(), 'can_write', private.is_writer()),
    'bookings', private.hidden_bookings(),
    'notices', private.my_notices(),
    'requests', private.open_requests(),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'job_title', p.job_title, 'department', p.department, 'email', p.email, 'has_account', p.profile_id is not null) order by p.name), '[]') from public.people p),
    'meetings', (select coalesce(jsonb_agg((to_jsonb(m) - 'created_by') || jsonb_build_object(
      'can_manage', private.can_manage(m.id),
      'participants', (select coalesce(jsonb_agg(to_jsonb(x) order by array_position(array['chair','secretary','member','guest'], x.role), x.name), '[]') from public.participants x where x.meeting_id = m.id),
      'agenda_items', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]') from public.agenda_items x where x.meeting_id = m.id),
      'documents', (select coalesce(jsonb_agg(to_jsonb(x) - 'file_path' order by x.title, x.id), '[]') from public.documents x where x.meeting_id = m.id),
      'decisions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]') from public.decisions x where x.meeting_id = m.id),
      'votes', (select coalesce(jsonb_agg(to_jsonb(x) order by x.decision_id, x.person_id), '[]') from public.votes x where x.meeting_id = m.id),
      'comments', (select coalesce(jsonb_agg((to_jsonb(x) - 'author_id') || jsonb_build_object('is_mine', x.author_id is not distinct from (select auth.uid())) order by x.created_at, x.id), '[]') from public.minutes_comments x where x.meeting_id = m.id)
    ) order by m.meeting_date), '[]') from public.meetings m)
  );
$$;

-- Accounts --------------------------------------------------------------------------

create function public.set_role(account uuid, role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if account = auth.uid() then raise exception 'own_account' using errcode = '42501'; end if;
  if role is null or role not in ('blocked', 'employee', 'manager', 'admin') then raise exception 'invalid'; end if;
  update public.profiles set is_approved = role <> 'blocked', is_manager = role = 'manager', is_admin = role = 'admin' where id = account;
end;
$$;

-- Still called by pages opened before this change.
create or replace function public.set_account(account uuid, approved boolean, admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.set_role(account, case when admin then 'admin' when approved then 'employee' else 'blocked' end);
end;
$$;

-- Minutes signed before this change were, in effect, already sent for approval.
update public.meetings set review_at = now() where review_at is null and (chair_signature is not null or secretary_signature is not null or archived_at is not null);

revoke execute on all functions in schema private from public;
grant execute on function private.is_writer(), private.my_notices(), private.open_requests() to authenticated;
revoke execute on function public.read_notices(bigint[]), public.send_for_approval(uuid, integer), public.approve_minutes(uuid, text, integer), public.ask_changes(uuid, uuid, uuid, text, integer),
  public.ask_unsign(uuid, uuid, uuid, text), public.answer_unsign(uuid, boolean), public.set_reply(uuid, uuid, text, text), public.set_role(uuid, text) from public, anon;
grant execute on function public.read_notices(bigint[]), public.send_for_approval(uuid, integer), public.approve_minutes(uuid, text, integer), public.ask_changes(uuid, uuid, uuid, text, integer),
  public.ask_unsign(uuid, uuid, uuid, text), public.answer_unsign(uuid, boolean), public.set_reply(uuid, uuid, text, text), public.set_role(uuid, text) to authenticated;
