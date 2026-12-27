-- Chess Trainer (public/trainer/): drill practice, which idea each finished game turned on, and the focus set by a review.
-- Adds to 20261226_trainer_results.sql and changes nothing in it.

-- One row for each drill he answers. Never changed afterwards.
create table if not exists public.trainer_practice (
  user_id uuid not null references auth.users(id) on delete cascade,
  drill text not null check (drill ~ '^[A-Za-z0-9_-]{3,24}$'),
  at bigint not null check (at > 0),
  idea text not null check (idea ~ '^[a-z]{3,12}$'),
  how text not null check (how in ('win', 'hold', 'safe')),
  level smallint not null check (level between 0 and 3500),   -- how hard the drill is
  code smallint not null check (code in (0, 1, 2)),           -- 2 right first time, 1 with help, 0 shown or wrong
  hints smallint not null default 0 check (hints between 0 and 9),
  misses smallint not null default 0 check (misses between 0 and 99),
  ms integer not null default 0 check (ms between 0 and 3600000),
  fresh boolean not null,                                     -- true: he had not seen this position before
  primary key (user_id, drill, at)
);
-- One row for each finished game, with the idea a loss turned on. Shows whether a mistake still turns up in newer games.
create table if not exists public.trainer_games (
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null check (game ~ '^[0-9a-f]{12}$'),
  ended bigint not null check (ended > 0),
  result text not null check (result in ('win', 'loss', 'draw')),
  idea text check (idea ~ '^[a-z]{3,12}$'),
  primary key (user_id, game)
);
-- What a review has set. The app reads it and never writes it.
create table if not exists public.trainer_focus (
  user_id uuid primary key references auth.users(id) on delete cascade,
  lead text check (lead ~ '^[a-z]{3,12}$'),
  also text[] not null default '{}',
  rest text[] not null default '{}',
  start jsonb not null default '{}'::jsonb,                   -- idea to starting difficulty, for example {"fork": 750}
  size smallint check (size between 4 and 20),
  note text not null default '' check (length(note) <= 400),
  set_at bigint not null check (set_at > 0),
  until_at bigint not null check (until_at > set_at)
);
alter table public.trainer_practice enable row level security;
alter table public.trainer_games enable row level security;
alter table public.trainer_focus enable row level security;

create policy "trainer_practice: own rows read" on public.trainer_practice for select to authenticated using ((select auth.uid()) = user_id);
create policy "trainer_practice: own rows add" on public.trainer_practice for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "trainer_games: own rows read" on public.trainer_games for select to authenticated using ((select auth.uid()) = user_id);
create policy "trainer_games: own rows add" on public.trainer_games for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "trainer_focus: own row read" on public.trainer_focus for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.trainer_practice, public.trainer_games, public.trainer_focus from anon, authenticated;
grant select, insert on public.trainer_practice to authenticated;
grant select, insert on public.trainer_games to authenticated;
grant select on public.trainer_focus to authenticated;
