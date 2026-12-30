-- Quorum, votes on recommendations and proposals, and members' comments on draft minutes.

alter table public.meetings add column quorum text not null default 'majority' check (quorum in ('majority', 'two_thirds', 'none'));
alter table public.decisions add column voting boolean not null default false,
  add constraint decisions_no_vote_on_dates check (kind <> 'date' or not voting);

create table public.votes (
  decision_id uuid not null references public.decisions(id) on delete cascade,
  person_id uuid not null,
  meeting_id uuid not null,
  choice text not null check (choice in ('for', 'against', 'abstain')),
  -- Cast from the person's own account, or recorded by whoever runs the meeting.
  cast_via text not null check (cast_via in ('account', 'organiser')),
  primary key (decision_id, person_id),
  -- Someone taken off the meeting loses their votes.
  foreign key (meeting_id, person_id) references public.participants (meeting_id, person_id) on delete cascade
);
create index on public.votes (meeting_id, person_id);

create table public.minutes_comments (
  id uuid primary key,
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  agenda_item_id uuid references public.agenda_items(id) on delete set null,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 1000),
  state text not null default 'open' check (state in ('open', 'accepted', 'declined')),
  reply text check (char_length(reply) <= 1000),
  created_at timestamptz not null default now()
);
create index on public.minutes_comments (meeting_id);
create index on public.minutes_comments (agenda_item_id);
create index on public.minutes_comments (author_id);

-- Comments are between the participants and those who run the meeting.
create function private.can_comment(meeting uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_manage(meeting) or exists (select 1 from public.participants p where p.meeting_id = meeting and p.person_id = private.my_person());
$$;

alter table public.votes enable row level security;
alter table public.minutes_comments enable row level security;
revoke all on public.votes, public.minutes_comments from anon, authenticated;
grant select on public.votes, public.minutes_comments to authenticated;
create policy "Read visible meetings" on public.votes for select to authenticated using ((select private.is_approved()) and private.can_see(meeting_id));
create policy "Read visible meetings" on public.minutes_comments for select to authenticated using ((select private.is_approved()) and private.can_comment(meeting_id));

alter table public.meeting_log drop constraint meeting_log_action_check;
alter table public.meeting_log add constraint meeting_log_action_check check (action in
  ('created', 'edited', 'notified', 'replied', 'attendance', 'signed', 'approved', 'archived', 'reopened', 'deleted', 'document', 'followup', 'restored', 'hidden', 'shown', 'voted', 'comment'));

-- Checks ---------------------------------------------------------------------

-- Guests neither count nor vote.
create function private.has_quorum(meeting uuid) returns boolean
language sql stable set search_path = '' as $$
  select case m.quorum when 'none' then true when 'majority' then c.here * 2 > c.members else c.members > 0 and c.here * 3 >= c.members * 2 end
  from public.meetings m,
    (select count(*) as members, count(*) filter (where p.presence in ('present', 'late')) as here from public.participants p where p.meeting_id = meeting and p.role <> 'guest') c
  where m.id = meeting;
$$;

-- A vote is on the words people read. New words, or closing the vote, remove it.
create function private.drop_votes() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.votes where decision_id = new.id;
  return null;
end;
$$;
create trigger drop_votes after update on public.decisions for each row
  when (old.text is distinct from new.text or (old.voting and not new.voting)) execute function private.drop_votes();

create or replace function private.parts(meeting uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'details', (select jsonb_build_array(m.title, m.type, m.purpose, m.meeting_date, m.start_time, m.duration_minutes, m.mode, m.building, m.room, m.online_link, m.quorum) from public.meetings m where m.id = meeting),
    'participants', (select jsonb_agg(jsonb_build_array(x.person_id, x.name, x.role) order by x.person_id) from public.participants x where x.meeting_id = meeting),
    'agenda', (select jsonb_agg(jsonb_build_array(x.id, x.position, x.title, x.minutes, x.speaker_id) order by x.position, x.id) from public.agenda_items x where x.meeting_id = meeting),
    'documents', (select jsonb_agg(jsonb_build_array(x.id, x.title, x.prepared_by_id, x.is_required, x.link) order by x.id) from public.documents x where x.meeting_id = meeting),
    'minutes', jsonb_build_array(
      (select jsonb_build_array(m.notes, m.next_meeting_date) from public.meetings m where m.id = meeting),
      (select jsonb_agg(jsonb_build_array(x.id, x.discussion, x.outcome) order by x.id) from public.agenda_items x where x.meeting_id = meeting and (x.discussion is not null or x.outcome is not null)),
      (select jsonb_agg(jsonb_build_array(x.id, x.position, x.text, x.person_id, x.due_date, x.status, x.priority, x.voting) order by x.id) from public.decisions x where x.meeting_id = meeting))
  );
$$;

-- Writes the text of a meeting. Replies, attendance, signatures, votes, comments and files have their own functions, so a save never overwrites them.
create or replace function private.write_meeting(payload jsonb) returns void
language plpgsql set search_path = '' as $$
declare m public.meetings := jsonb_populate_record(null::public.meetings, payload->'meeting');
begin
  if m.online_link is not null and m.online_link !~* '^https?://' then raise exception 'invalid'; end if;
  if exists (select 1 from jsonb_array_elements(payload->'documents') d where coalesce(d->>'link', 'https://') !~* '^https?://') then raise exception 'invalid'; end if;
  if (select count(*) from jsonb_array_elements(payload->'participants') p where p->>'role' = 'chair') > 1
    or (select count(*) from jsonb_array_elements(payload->'participants') p where p->>'role' = 'secretary') > 1 then raise exception 'invalid'; end if;

  update public.meetings t set
    title = m.title, type = m.type, purpose = m.purpose, meeting_date = m.meeting_date, start_time = m.start_time, duration_minutes = m.duration_minutes,
    mode = m.mode, building = m.building, room = m.room, online_link = m.online_link, revision = m.revision, notes = m.notes, next_meeting_date = m.next_meeting_date,
    quorum = coalesce(m.quorum, t.quorum)
  where t.id = m.id;

  delete from public.participants t where t.meeting_id = m.id
    and not exists (select 1 from jsonb_array_elements(payload->'participants') e where (e->>'person_id')::uuid = t.person_id);
  insert into public.participants (meeting_id, person_id, name, job_title, department, role)
  select m.id, r.person_id, r.name, r.job_title, r.department, r.role from jsonb_populate_recordset(null::public.participants, payload->'participants') r
  on conflict (meeting_id, person_id) do update set name = excluded.name, job_title = excluded.job_title, department = excluded.department, role = excluded.role;
  delete from public.votes v using public.participants p where v.meeting_id = m.id and p.meeting_id = m.id and p.person_id = v.person_id and p.role = 'guest';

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
  insert into public.decisions as t (id, meeting_id, kind, position, text, person_id, due_date, status, priority, voting)
  select r.id, m.id, r.kind, r.position, r.text, r.person_id, r.due_date, r.status, r.priority, coalesce(r.voting, (select x.voting from public.decisions x where x.id = r.id), false)
  from jsonb_populate_recordset(null::public.decisions, payload->'decisions') r
  on conflict (id) do update set
    position = excluded.position, text = excluded.text, person_id = excluded.person_id, due_date = excluded.due_date, priority = excluded.priority, voting = excluded.voting,
    -- The progress of a recommendation is set by its owner.
    status = case when t.kind = 'recommendation' then t.status else excluded.status end
  where t.meeting_id = m.id;
end;
$$;

-- Used by the site -----------------------------------------------------------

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
      'decisions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]') from public.decisions x where x.meeting_id = m.id),
      'votes', (select coalesce(jsonb_agg(to_jsonb(x) order by x.decision_id, x.person_id), '[]') from public.votes x where x.meeting_id = m.id),
      'comments', (select coalesce(jsonb_agg((to_jsonb(x) - 'author_id') || jsonb_build_object('is_mine', x.author_id is not distinct from (select auth.uid())) order by x.created_at, x.id), '[]') from public.minutes_comments x where x.meeting_id = m.id)
    ) order by m.meeting_date), '[]') from public.meetings m)
  );
$$;

-- Only members who are present vote, and only with a quorum. The organiser may record a show of hands, but never over a vote cast from an account.
create function public.cast_vote(decision uuid, person uuid, answer text) returns void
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
  insert into public.votes (decision_id, person_id, meeting_id, choice, cast_via) values (decision, person, mid, answer, case when mine then 'account' else 'organiser' end)
  on conflict (decision_id, person_id) do update set choice = excluded.choice, cast_via = excluded.cast_via;
  perform private.clear_approval(mid);
  perform private.note(mid, 'voted', '{}', left(d.text, 80) || ' · ' || p.name || ': ' || answer);
end;
$$;

create function public.add_comment(item uuid, meeting uuid, topic uuid, words text) returns void
language plpgsql security definer set search_path = '' as $$
declare said text := btrim(coalesce(words, ''));
begin
  perform private.open_meeting(meeting);
  if not private.can_comment(meeting) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(said) not between 1 and 1000 or (topic is not null and not exists (select 1 from public.agenda_items a where a.id = topic and a.meeting_id = meeting)) then raise exception 'invalid'; end if;
  insert into public.minutes_comments (id, meeting_id, agenda_item_id, author_id, author_name, body)
  values (item, meeting, topic, auth.uid(), (select full_name from public.profiles where id = auth.uid()), said) on conflict (id) do nothing;
  if found then perform private.note(meeting, 'comment', '{}', left(said, 120)); end if;
end;
$$;

create function public.answer_comment(item uuid, verdict text, words text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := (select meeting_id from public.minutes_comments where id = item);
  c public.minutes_comments;
begin
  perform private.managed_meeting(mid);
  if verdict is null then raise exception 'invalid'; end if;
  update public.minutes_comments set state = verdict, reply = nullif(btrim(coalesce(words, '')), '') where id = item returning * into c;
  if not found then raise exception 'missing'; end if;
  perform private.note(mid, 'comment', '{}', left(c.body, 120) || ': ' || verdict);
end;
$$;

-- The writer may take a comment back until it is answered.
create function public.remove_comment(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare mid uuid := (select meeting_id from public.minutes_comments where id = item);
begin
  perform private.open_meeting(mid);
  delete from public.minutes_comments where id = item and author_id = auth.uid() and state = 'open';
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end;
$$;

create or replace function public.set_attendance(meeting uuid, person uuid, state text, arrived time) returns void
language plpgsql security definer set search_path = '' as $$
declare here boolean := state in ('present', 'late');
begin
  perform private.managed_meeting(meeting);
  update public.participants set presence = state, arrived_at = case when here then arrived end,
    signature = case when here then signature end, signed_via = case when here then signed_via end
  where meeting_id = meeting and person_id = person;
  if not found then raise exception 'missing'; end if;
  if not here then delete from public.votes where meeting_id = meeting and person_id = person; end if;
  perform private.clear_approval(meeting);
  perform private.note(meeting, 'attendance');
end;
$$;

create or replace function public.archive_meeting(meeting uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.meetings := private.managed_meeting(meeting);
begin
  if m.meeting_date > (now() at time zone 'Asia/Kuwait')::date or m.chair_signature is null or m.secretary_signature is null
    or exists (select 1 from public.participants x where x.meeting_id = meeting and (x.presence is null or (x.presence in ('present', 'late') and x.signature is null)))
    or exists (select 1 from public.agenda_items x where x.meeting_id = meeting and x.outcome is null)
    or exists (select 1 from public.decisions x where x.meeting_id = meeting and (btrim(x.text) = ''
      or (x.kind = 'recommendation' and (x.person_id is null or x.due_date is null)) or (x.kind = 'date' and x.status = 'decided' and x.due_date is null)))
    or exists (select 1 from public.minutes_comments x where x.meeting_id = meeting and x.state = 'open')
    or exists (select 1 from public.decisions x where x.meeting_id = meeting and x.voting and (not private.has_quorum(meeting)
      or exists (select 1 from public.participants p where p.meeting_id = meeting and p.role <> 'guest' and p.presence in ('present', 'late')
        and not exists (select 1 from public.votes v where v.decision_id = x.id and v.person_id = p.person_id))))
  then raise exception 'incomplete'; end if;
  update public.meetings set archived_at = now() where id = meeting;
  perform private.note(meeting, 'archived');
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
  delete from public.votes where meeting_id = r.id;
  insert into public.votes (decision_id, person_id, meeting_id, choice, cast_via)
  select v.decision_id, v.person_id, r.id, v.choice, v.cast_via from jsonb_populate_recordset(null::public.votes, payload->'votes') v
  join public.decisions d on d.id = v.decision_id and d.meeting_id = r.id and d.voting;
  insert into public.minutes_comments (id, meeting_id, agenda_item_id, author_name, body, state, reply, created_at)
  select c.id, r.id, (select a.id from public.agenda_items a where a.id = c.agenda_item_id and a.meeting_id = r.id), c.author_name, c.body, c.state, c.reply, coalesce(c.created_at, now())
  from jsonb_populate_recordset(null::public.minutes_comments, payload->'comments') c on conflict (id) do nothing;
  update public.meetings set chair_signature = r.chair_signature, secretary_signature = r.secretary_signature, chair_signed_via = r.chair_signed_via,
    secretary_signed_via = r.secretary_signed_via, archived_at = r.archived_at, version = version + 1 where id = r.id;
  perform private.note(r.id, 'restored');
end;
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.can_comment(uuid) to authenticated;
revoke execute on function public.cast_vote(uuid, uuid, text), public.add_comment(uuid, uuid, uuid, text), public.answer_comment(uuid, text, text), public.remove_comment(uuid) from public, anon;
grant execute on function public.cast_vote(uuid, uuid, text), public.add_comment(uuid, uuid, uuid, text), public.answer_comment(uuid, text, text), public.remove_comment(uuid) to authenticated;
