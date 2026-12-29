create table public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  job_title text,
  department text,
  email text
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  title text not null check (btrim(title) <> ''),
  type text not null check (type in ('board','committee','department','project')),
  purpose text,
  meeting_date date not null,
  start_time time not null,
  duration_minutes integer not null check (duration_minutes between 5 and 720),
  mode text not null check (mode in ('inPerson','online','hybrid')),
  building text,
  room text,
  online_link text,
  revision integer not null default 1 check (revision >= 1),
  notes text,
  next_meeting_date date,
  chair_signature text,
  secretary_signature text,
  archived_at timestamptz,
  constraint meetings_place_needed check (mode = 'online' or (building is not null and room is not null)),
  constraint meetings_link_needed check (mode = 'inPerson' or online_link is not null)
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete restrict,
  name text not null,
  job_title text,
  department text,
  role text not null default 'member' check (role in ('chair','secretary','member','guest')),
  reply text not null default 'pending' check (reply in ('pending','yes','no')),
  notice_kind text check (notice_kind in ('invite','reminder','update')),
  notice_channel text check (notice_channel in ('email','whatsapp','copy')),
  notice_at timestamptz,
  notice_revision integer,
  presence text check (presence in ('present','late','excused','absent')),
  arrived_at time,
  signature text,
  unique (meeting_id, person_id)
);

create table public.agenda_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  position integer not null,
  title text not null,
  minutes integer not null check (minutes > 0),
  speaker_id uuid references public.people(id) on delete restrict,
  discussion text,
  outcome text check (outcome in ('done','continue','skipped')),
  carried_from_id uuid references public.agenda_items(id) on delete set null
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  title text not null,
  prepared_by_id uuid references public.people(id) on delete restrict,
  is_required boolean not null default true,
  is_ready boolean not null default false,
  link text
);

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  kind text not null check (kind in ('recommendation','proposal','date')),
  position integer not null,
  text text not null,
  person_id uuid references public.people(id) on delete restrict,
  due_date date,
  status text not null,
  priority text check (priority in ('normal','high')),
  constraint decisions_status_fits_kind check (
    (kind = 'recommendation' and status in ('open','progress','done')) or
    (kind = 'proposal' and status in ('study','accepted','declined')) or
    (kind = 'date' and status in ('decided','pending'))
  ),
  constraint decisions_priority_only_for_recommendations check (kind = 'recommendation' or priority is null)
);

create index on public.participants (person_id);
create index on public.agenda_items (meeting_id);
create index on public.agenda_items (speaker_id);
create index on public.agenda_items (carried_from_id);
create index on public.documents (meeting_id);
create index on public.documents (prepared_by_id);
create index on public.decisions (meeting_id);
create index on public.decisions (person_id);

-- Closed to the public API until sign-in and access rules are added.
alter table public.people enable row level security;
alter table public.meetings enable row level security;
alter table public.participants enable row level security;
alter table public.agenda_items enable row level security;
alter table public.documents enable row level security;
alter table public.decisions enable row level security;
