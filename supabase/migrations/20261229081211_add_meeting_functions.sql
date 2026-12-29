-- Everything the site needs in one read, with no row limit.
create function public.get_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'people', (select coalesce(jsonb_agg(to_jsonb(p) order by p.name), '[]') from public.people p),
    'meetings', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object(
      'participants', (select coalesce(jsonb_agg(to_jsonb(x) order by array_position(array['chair','secretary','member','guest'], x.role), x.name), '[]') from public.participants x where x.meeting_id = m.id),
      'agenda_items', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]') from public.agenda_items x where x.meeting_id = m.id),
      'documents', (select coalesce(jsonb_agg(to_jsonb(x) order by x.title, x.id), '[]') from public.documents x where x.meeting_id = m.id),
      'decisions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position), '[]') from public.decisions x where x.meeting_id = m.id)
    ) order by m.meeting_date), '[]') from public.meetings m)
  );
$$;

-- Saves one meeting with all its lists. Either everything is saved or nothing is.
create function public.save_meeting(payload jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  m public.meetings := jsonb_populate_record(null::public.meetings, payload->'meeting');
begin
  insert into public.meetings select m.*
  on conflict (id) do update set
    ref = excluded.ref, title = excluded.title, type = excluded.type, purpose = excluded.purpose,
    meeting_date = excluded.meeting_date, start_time = excluded.start_time, duration_minutes = excluded.duration_minutes,
    mode = excluded.mode, building = excluded.building, room = excluded.room, online_link = excluded.online_link,
    revision = excluded.revision, notes = excluded.notes, next_meeting_date = excluded.next_meeting_date,
    chair_signature = excluded.chair_signature, secretary_signature = excluded.secretary_signature, archived_at = excluded.archived_at;

  delete from public.participants t where t.meeting_id = m.id
    and not exists (select 1 from jsonb_array_elements(payload->'participants') e where (e->>'person_id')::uuid = t.person_id);
  insert into public.participants (meeting_id, person_id, name, job_title, department, role, reply, notice_kind, notice_channel, notice_at, notice_revision, presence, arrived_at, signature)
  select m.id, person_id, name, job_title, department, role, reply, notice_kind, notice_channel, notice_at, notice_revision, presence, arrived_at, signature
  from jsonb_populate_recordset(null::public.participants, payload->'participants')
  on conflict (meeting_id, person_id) do update set
    name = excluded.name, job_title = excluded.job_title, department = excluded.department, role = excluded.role, reply = excluded.reply,
    notice_kind = excluded.notice_kind, notice_channel = excluded.notice_channel, notice_at = excluded.notice_at, notice_revision = excluded.notice_revision,
    presence = excluded.presence, arrived_at = excluded.arrived_at, signature = excluded.signature;

  -- Rows are updated in place so a later meeting can keep pointing at the topic it continues.
  delete from public.agenda_items t where t.meeting_id = m.id
    and not exists (select 1 from jsonb_array_elements(payload->'agenda_items') e where (e->>'id')::uuid = t.id);
  insert into public.agenda_items (id, meeting_id, position, title, minutes, speaker_id, discussion, outcome, carried_from_id)
  select r.id, m.id, r.position, r.title, r.minutes, r.speaker_id, r.discussion, r.outcome, (select a.id from public.agenda_items a where a.id = r.carried_from_id)
  from jsonb_populate_recordset(null::public.agenda_items, payload->'agenda_items') r
  on conflict (id) do update set
    position = excluded.position, title = excluded.title, minutes = excluded.minutes, speaker_id = excluded.speaker_id,
    discussion = excluded.discussion, outcome = excluded.outcome, carried_from_id = excluded.carried_from_id;

  delete from public.documents where meeting_id = m.id;
  insert into public.documents (id, meeting_id, title, prepared_by_id, is_required, is_ready, link)
  select id, m.id, title, prepared_by_id, is_required, is_ready, link
  from jsonb_populate_recordset(null::public.documents, payload->'documents');

  delete from public.decisions where meeting_id = m.id;
  insert into public.decisions (id, meeting_id, kind, position, text, person_id, due_date, status, priority)
  select id, m.id, kind, position, text, person_id, due_date, status, priority
  from jsonb_populate_recordset(null::public.decisions, payload->'decisions');
end;
$$;

-- Only the site's own server may call these.
revoke execute on function public.get_data() from public, anon, authenticated;
revoke execute on function public.save_meeting(jsonb) from public, anon, authenticated;
grant execute on function public.get_data() to service_role;
grant execute on function public.save_meeting(jsonb) to service_role;
