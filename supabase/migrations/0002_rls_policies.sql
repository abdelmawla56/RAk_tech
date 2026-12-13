-- RakTech Sports: Row Level Security (RLS) Policies
-- Strict multi-tenant isolation: Club A can NEVER read or write Club B rows.

-- Helper functions (SECURITY DEFINER to safely inspect current user's profile without RLS recursion)
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid() and is_active = true;
$$;

create or replace function public.current_user_club_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select club_id from public.users where id = auth.uid() and is_active = true;
$$;

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid()
      and role = 'ADMIN'
      and is_active = true
  );
$$;

create or replace function public.is_active_club_member(target_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users u
    join public.clubs c on c.id = u.club_id
    where u.id = auth.uid()
      and u.is_active = true
      and c.is_active = true
      and u.club_id = target_club_id
  );
$$;

-- Enable RLS on every table
alter table public.clubs enable row level security;
alter table public.users enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.match_videos enable row level security;
alter table public.events enable row level security;
alter table public.player_match_stats enable row level security;
alter table public.annotations enable row level security;
alter table public.ai_insights enable row level security;
alter table public.change_requests enable row level security;

-- Force RLS even for table owners where appropriate (service_role bypasses RLS by design in Supabase)
alter table public.clubs force row level security;
alter table public.users force row level security;
alter table public.players force row level security;
alter table public.matches force row level security;
alter table public.match_videos force row level security;
alter table public.events force row level security;
alter table public.player_match_stats force row level security;
alter table public.annotations force row level security;
alter table public.ai_insights force row level security;
alter table public.change_requests force row level security;

-- 1. clubs
create policy "clubs_admin_all"
  on public.clubs for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "clubs_member_select_own"
  on public.clubs for select
  using (public.is_active_club_member(id));

-- 2. users
create policy "users_admin_all"
  on public.users for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "users_select_self"
  on public.users for select
  using (id = auth.uid() and is_active = true);

-- 3. players
create policy "players_admin_all"
  on public.players for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "players_member_select_own_club"
  on public.players for select
  using (public.is_active_club_member(club_id));

-- 4. matches (club users only see published matches of their club)
create policy "matches_admin_all"
  on public.matches for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "matches_member_select_published"
  on public.matches for select
  using (
    public.is_active_club_member(club_id)
    and status = 'published'
  );

-- 5. match_videos (club users only see videos for published matches of their club)
create policy "match_videos_admin_all"
  on public.match_videos for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "match_videos_member_select_published"
  on public.match_videos for select
  using (
    public.is_active_club_member(club_id)
    and exists (
      select 1 from public.matches m
      where m.id = match_videos.match_id
        and m.club_id = match_videos.club_id
        and m.status = 'published'
    )
  );

-- 6. events (club users only see events for published matches of their club)
create policy "events_admin_all"
  on public.events for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "events_member_select_published"
  on public.events for select
  using (
    public.is_active_club_member(club_id)
    and exists (
      select 1 from public.matches m
      where m.id = events.match_id
        and m.club_id = events.club_id
        and m.status = 'published'
    )
  );

-- 7. player_match_stats (club users only see stats for published matches of their club)
create policy "player_match_stats_admin_all"
  on public.player_match_stats for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "player_match_stats_member_select_published"
  on public.player_match_stats for select
  using (
    public.is_active_club_member(club_id)
    and exists (
      select 1 from public.matches m
      where m.id = player_match_stats.match_id
        and m.club_id = player_match_stats.club_id
        and m.status = 'published'
    )
  );

-- 8. annotations (TECH_STAFF manages their own annotations within their club; BOARDROOM has no write access)
create policy "annotations_admin_all"
  on public.annotations for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "annotations_tech_staff_own"
  on public.annotations for all
  using (
    public.is_active_club_member(club_id)
    and public.current_user_role() = 'TECH_STAFF'
    and user_id = auth.uid()
  )
  with check (
    public.is_active_club_member(club_id)
    and public.current_user_role() = 'TECH_STAFF'
    and user_id = auth.uid()
  );

-- 9. ai_insights (club users only see admin-approved insights for published matches of their club)
create policy "ai_insights_admin_all"
  on public.ai_insights for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "ai_insights_member_select_approved"
  on public.ai_insights for select
  using (
    public.is_active_club_member(club_id)
    and approved = true
    and exists (
      select 1 from public.matches m
      where m.id = ai_insights.match_id
        and m.club_id = ai_insights.club_id
        and m.status = 'published'
    )
  );

-- 10. change_requests (TECH_STAFF can view & create for their club; BOARDROOM read-only)
create policy "change_requests_admin_all"
  on public.change_requests for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create policy "change_requests_member_select_own_club"
  on public.change_requests for select
  using (public.is_active_club_member(club_id));

create policy "change_requests_tech_staff_insert"
  on public.change_requests for insert
  with check (
    public.is_active_club_member(club_id)
    and public.current_user_role() = 'TECH_STAFF'
    and requested_by = auth.uid()
  );
