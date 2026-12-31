-- Chess Trainer (public/trainer/): results of the four short drills (squares, written moves, positions to remember, opening lines).
-- Adds one table to 20261227_trainer_practice.sql and changes nothing in it. The app works without it and sends the results once it is there.

-- One row for each finished exercise. Never changed afterwards.
create table if not exists public.trainer_skills (
  user_id uuid not null references auth.users(id) on delete cascade,
  drill text not null check (drill in ('square', 'move', 'memory', 'opening')),
  at bigint not null check (at > 0),                          -- milliseconds since 1970
  item text not null check (item ~ '^[A-Za-z0-9:_-]{1,40}$'), -- side of the board, step, position (game:move) or opening line
  how text not null check (how ~ '^[a-z]{2,10}$'),            -- squares and moves: find, name, read, write, both. positions: new, back. lines: play
  level smallint not null check (level between 0 and 3500),   -- squares: questions. moves: step 1 to 4. positions: pieces. lines: his own moves
  code smallint not null check (code in (0, 1, 2)),           -- 2 all right first time with no help, 1 mostly right or with help, 0 not yet
  good smallint not null check (good between 0 and 99),       -- how many were right first time
  total smallint not null check (total between 1 and 99),
  ms integer not null default 0 check (ms between 0 and 3600000),
  missed text not null default '' check (missed ~ '^[A-Za-z0-9+#= -]{0,200}$'), -- the squares or moves he missed
  primary key (user_id, drill, at),
  check (good <= total)
);
alter table public.trainer_skills enable row level security;
create policy "trainer_skills: own rows read" on public.trainer_skills for select to authenticated using ((select auth.uid()) = user_id);
create policy "trainer_skills: own rows add" on public.trainer_skills for insert to authenticated with check ((select auth.uid()) = user_id);
revoke all on public.trainer_skills from anon, authenticated;
grant select, insert on public.trainer_skills to authenticated;
