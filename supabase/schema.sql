-- ChromaLab AP — Supabase Postgres Schema (Client-Only Sync + Optional Auth)
-- Paste and click "Run" once in: Supabase Dashboard -> SQL Editor -> New query
--
-- Design principles:
-- 1. Zero server logic: all DSP audio, scoring, and analytics stay 100% on-device.
-- 2. Only required account info, settings, and completed training progress are stored.
-- 3. Strict Row-Level Security (RLS) enforced on every table:
--    - Guests never hit the database (anon role has zero table privileges).
--    - Signed-in users can only read/write their own rows via cached (select auth.uid()).

-- ============================================================================
-- 1. USER PROFILES & SETTINGS (1 row per signed-in user)
-- ============================================================================
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;
alter table public.user_profiles force row level security;

revoke all on table public.user_profiles from anon, public;
grant select, insert, update, delete on table public.user_profiles to authenticated;

drop policy if exists "user_profiles_select_own" on public.user_profiles;
create policy "user_profiles_select_own"
  on public.user_profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_profiles_insert_own" on public.user_profiles;
create policy "user_profiles_insert_own"
  on public.user_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_profiles_update_own" on public.user_profiles;
create policy "user_profiles_update_own"
  on public.user_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_profiles_delete_own" on public.user_profiles;
create policy "user_profiles_delete_own"
  on public.user_profiles for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 2. ABSOLUTE PITCH SESSIONS (Drill, Blind Test, Morning Cold-Boot)
-- ============================================================================
create table if not exists public.ap_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  mode text not null check (
    mode in ('block1_calibration', 'block2_drill', 'block4_verification', 'cold_boot')
  ),
  tier smallint not null check (tier between 1 and 5),
  local_date date not null,
  started_at timestamptz not null,
  completed_at timestamptz not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists ap_sessions_user_started_idx
  on public.ap_sessions (user_id, started_at desc);

alter table public.ap_sessions enable row level security;
alter table public.ap_sessions force row level security;

revoke all on table public.ap_sessions from anon, public;
grant select, insert, update, delete on table public.ap_sessions to authenticated;

drop policy if exists "ap_sessions_select_own" on public.ap_sessions;
create policy "ap_sessions_select_own"
  on public.ap_sessions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "ap_sessions_insert_own" on public.ap_sessions;
create policy "ap_sessions_insert_own"
  on public.ap_sessions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "ap_sessions_update_own" on public.ap_sessions;
create policy "ap_sessions_update_own"
  on public.ap_sessions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "ap_sessions_delete_own" on public.ap_sessions;
create policy "ap_sessions_delete_own"
  on public.ap_sessions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 3. ACTIVE SINGING AP SESSIONS
-- ============================================================================
create table if not exists public.singing_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  tier smallint not null check (tier between 1 and 5),
  local_date date not null,
  started_at timestamptz not null,
  completed_at timestamptz not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists singing_sessions_user_started_idx
  on public.singing_sessions (user_id, started_at desc);

alter table public.singing_sessions enable row level security;
alter table public.singing_sessions force row level security;

revoke all on table public.singing_sessions from anon, public;
grant select, insert, update, delete on table public.singing_sessions to authenticated;

drop policy if exists "singing_sessions_select_own" on public.singing_sessions;
create policy "singing_sessions_select_own"
  on public.singing_sessions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "singing_sessions_insert_own" on public.singing_sessions;
create policy "singing_sessions_insert_own"
  on public.singing_sessions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "singing_sessions_update_own" on public.singing_sessions;
create policy "singing_sessions_update_own"
  on public.singing_sessions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "singing_sessions_delete_own" on public.singing_sessions;
create policy "singing_sessions_delete_own"
  on public.singing_sessions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 4. RELATIVE PITCH SESSIONS (Intervals & Chords)
-- ============================================================================
create table if not exists public.rp_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  exercise text not null check (exercise in ('intervals', 'chords')),
  local_date date not null,
  started_at timestamptz not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists rp_sessions_user_started_idx
  on public.rp_sessions (user_id, started_at desc);

alter table public.rp_sessions enable row level security;
alter table public.rp_sessions force row level security;

revoke all on table public.rp_sessions from anon, public;
grant select, insert, update, delete on table public.rp_sessions to authenticated;

drop policy if exists "rp_sessions_select_own" on public.rp_sessions;
create policy "rp_sessions_select_own"
  on public.rp_sessions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "rp_sessions_insert_own" on public.rp_sessions;
create policy "rp_sessions_insert_own"
  on public.rp_sessions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "rp_sessions_update_own" on public.rp_sessions;
create policy "rp_sessions_update_own"
  on public.rp_sessions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "rp_sessions_delete_own" on public.rp_sessions;
create policy "rp_sessions_delete_own"
  on public.rp_sessions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 5. RHYTHM TRAINING SESSIONS (Tap, Echo, Pulse & Gap, Polyrhythm)
-- ============================================================================
create table if not exists public.rhythm_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  mode text not null check (
    mode in ('rhythm_tap', 'rhythm_echo', 'rhythm_pulse', 'rhythm_poly')
  ),
  local_date date not null,
  started_at timestamptz not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists rhythm_sessions_user_started_idx
  on public.rhythm_sessions (user_id, started_at desc);

alter table public.rhythm_sessions enable row level security;
alter table public.rhythm_sessions force row level security;

revoke all on table public.rhythm_sessions from anon, public;
grant select, insert, update, delete on table public.rhythm_sessions to authenticated;

drop policy if exists "rhythm_sessions_select_own" on public.rhythm_sessions;
create policy "rhythm_sessions_select_own"
  on public.rhythm_sessions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "rhythm_sessions_insert_own" on public.rhythm_sessions;
create policy "rhythm_sessions_insert_own"
  on public.rhythm_sessions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "rhythm_sessions_update_own" on public.rhythm_sessions;
create policy "rhythm_sessions_update_own"
  on public.rhythm_sessions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "rhythm_sessions_delete_own" on public.rhythm_sessions;
create policy "rhythm_sessions_delete_own"
  on public.rhythm_sessions for delete
  to authenticated
  using ((select auth.uid()) = user_id);
