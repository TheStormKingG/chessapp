-- Chess Trainer (public/trainer/): each person's drill results, the same on every device.
-- Kept apart from public.events, which the main app reads in full.
create table if not exists public.trainer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chess_user text not null check (chess_user ~ '^[A-Za-z0-9_-]{1,40}$'),
  start_at bigint not null check (start_at > 0),
  plan smallint not null check (plan between 1 and 9),
  plan_at bigint not null default 0
);
create table if not exists public.trainer_results (
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null check (game ~ '^[0-9a-f]{12}$'),
  at bigint not null check (at > 0),
  code smallint not null check (code in (0, 1, 2, 9)),
  primary key (user_id, game, at, code)
);
alter table public.trainer_profiles enable row level security;
alter table public.trainer_results enable row level security;

create policy "trainer_profiles: own row read" on public.trainer_profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "trainer_profiles: own row add" on public.trainer_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "trainer_profiles: own row change" on public.trainer_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "trainer_results: own rows read" on public.trainer_results for select to authenticated using ((select auth.uid()) = user_id);
create policy "trainer_results: own rows add" on public.trainer_results for insert to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.trainer_profiles, public.trainer_results from anon, authenticated;
grant select, insert, update on public.trainer_profiles to authenticated;
grant select, insert on public.trainer_results to authenticated;
