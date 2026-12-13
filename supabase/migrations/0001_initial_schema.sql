-- RakTech Sports: Initial Schema Migration
-- Multi-tenant B2B football performance analytics platform

create extension if not exists "pgcrypto";

-- Enums
create type public.user_role as enum ('ADMIN', 'TECH_STAFF', 'BOARDROOM');
create type public.match_status as enum ('draft', 'published');
create type public.change_request_status as enum ('open', 'in_review', 'resolved', 'rejected');

-- 1. Clubs
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  max_users integer not null default 10 check (max_users >= 1 and max_users <= 500),
  is_active boolean not null default true,
  drive_folder_id text,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Users (linked 1:1 with auth.users; no public sign-up)
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role public.user_role not null,
  club_id uuid references public.clubs(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_role_club_consistency check (
    (role = 'ADMIN' and club_id is null)
    or (role in ('TECH_STAFF', 'BOARDROOM') and club_id is not null)
  )
);

create index idx_users_club_id on public.users(club_id);

-- Enforce max_users per club at database level
create or replace function public.enforce_club_max_users()
returns trigger
language plpgsql
as $$
declare
  v_max integer;
  v_count integer;
begin
  if new.club_id is null then
    return new;
  end if;

  select max_users into v_max from public.clubs where id = new.club_id;
  if v_max is null then
    raise exception 'Club % does not exist', new.club_id;
  end if;

  select count(*) into v_count
  from public.users
  where club_id = new.club_id
    and is_active = true
    and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

  if new.is_active and v_count >= v_max then
    raise exception 'Club has reached its max_users limit (%)', v_max;
  end if;

  return new;
end;
$$;

create trigger trg_users_max_users
before insert or update on public.users
for each row execute function public.enforce_club_max_users();

-- 3. Players
create table public.players (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  full_name text not null,
  shirt_number integer check (shirt_number >= 1 and shirt_number <= 99),
  position text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_players_club_id on public.players(club_id);

-- 4. Matches
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  season text not null,
  competition text not null,
  round text not null,
  match_date date not null,
  opponent_name text not null,
  is_home boolean not null default true,
  full_time_goals_for integer not null check (full_time_goals_for >= 0),
  full_time_goals_against integer not null check (full_time_goals_against >= 0),
  half_time_goals_for integer not null check (half_time_goals_for >= 0),
  half_time_goals_against integer not null check (half_time_goals_against >= 0),
  status public.match_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_matches_club_id on public.matches(club_id);
create index idx_matches_club_date on public.matches(club_id, match_date desc);

-- 5. Match Videos
create table public.match_videos (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  drive_file_id text not null,
  first_half_offset_sec numeric not null default 0 check (first_half_offset_sec >= 0),
  second_half_offset_sec numeric not null default 0 check (second_half_offset_sec >= 0),
  duration_sec numeric check (duration_sec is null or duration_sec >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_match_videos_club_id on public.match_videos(club_id);

-- 6. Events (indexed by match, player, and type)
create table public.events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  player_id uuid references public.players(id) on delete set null,
  half smallint not null check (half between 1 and 4),
  minute integer not null check (minute >= 0 and minute <= 150),
  second integer not null check (second >= 0 and second <= 59),
  type text not null,
  result text,
  start_x numeric(6,2),
  start_y numeric(6,2),
  end_x numeric(6,2),
  end_y numeric(6,2),
  goal_y numeric(6,2),
  goal_z numeric(6,2),
  xg numeric(6,4),
  xgot numeric(6,4),
  flags jsonb not null default '{}'::jsonb,
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_events_club_id on public.events(club_id);
create index idx_events_match_id on public.events(match_id);
create index idx_events_player_id on public.events(player_id);
create index idx_events_type on public.events(type);
create index idx_events_match_player_type on public.events(match_id, player_id, type);

-- 7. Player Match Stats
create table public.player_match_stats (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  minutes_played numeric(5,1) not null default 0,
  passes_attempted integer not null default 0,
  passes_completed integer not null default 0,
  progressive_passes integer not null default 0,
  key_passes integer not null default 0,
  shots integer not null default 0,
  shots_on_target integer not null default 0,
  goals integer not null default 0,
  xg numeric(6,4) not null default 0,
  xgot numeric(6,4) not null default 0,
  duels_won integer not null default 0,
  duels_total integer not null default 0,
  recoveries integer not null default 0,
  estimated_distance_km numeric(5,2) not null default 0,
  created_at timestamptz not null default now(),
  unique(match_id, player_id)
);

create index idx_player_match_stats_club_id on public.player_match_stats(club_id);
create index idx_player_match_stats_match_id on public.player_match_stats(match_id);
create index idx_player_match_stats_player_id on public.player_match_stats(player_id);

-- 8. Annotations (Tactical drawing layer saved per user)
create table public.annotations (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_annotations_club_match_user on public.annotations(club_id, match_id, user_id);

-- 9. AI Insights (Admin must approve before club sees them)
create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  category text not null,
  content_en text not null,
  content_ar text not null,
  approved boolean not null default false,
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_ai_insights_club_match on public.ai_insights(club_id, match_id);

-- 10. Change Requests (Clubs never edit statistics; they submit change requests)
create table public.change_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  match_id uuid references public.matches(id) on delete set null,
  requested_by uuid not null references public.users(id) on delete cascade,
  category text not null,
  description text not null,
  status public.change_request_status not null default 'open',
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_change_requests_club_id on public.change_requests(club_id);

-- Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_clubs_updated_at before update on public.clubs for each row execute function public.set_updated_at();
create trigger trg_users_updated_at before update on public.users for each row execute function public.set_updated_at();
create trigger trg_players_updated_at before update on public.players for each row execute function public.set_updated_at();
create trigger trg_matches_updated_at before update on public.matches for each row execute function public.set_updated_at();
create trigger trg_match_videos_updated_at before update on public.match_videos for each row execute function public.set_updated_at();
create trigger trg_annotations_updated_at before update on public.annotations for each row execute function public.set_updated_at();
create trigger trg_change_requests_updated_at before update on public.change_requests for each row execute function public.set_updated_at();
