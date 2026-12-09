-- Matches are written only by the multiplayer server (service role / direct connection).
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('casual', 'ranked', 'friend')),
  classic boolean not null,
  time_control text not null check (time_control in ('5+3', '10+5', '15+10')),
  status text not null default 'active' check (status in ('active', 'finished')),
  setup jsonb not null,
  white_ms int not null,
  black_ms int not null,
  turn_started_ms bigint not null,
  winner text check (winner in ('w', 'b')),  -- null with a finished status means a draw
  result_reason text,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  check ((status = 'finished') = (result_reason is not null))
);
create index matches_active_idx on public.matches (status) where status = 'active';
create table public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  color text not null check (color in ('w', 'b')),
  player_id uuid not null references public.profiles (id),
  army jsonb not null,
  primary key (match_id, color),
  unique (match_id, player_id)
);
create index match_players_player_idx on public.match_players (player_id);
-- The primary key makes a duplicate or racing move for the same ply impossible.
create table public.match_moves (
  match_id uuid not null references public.matches (id) on delete cascade,
  ply int not null check (ply >= 0),
  action jsonb not null,
  notation text not null,
  created_at timestamptz not null default now(),
  primary key (match_id, ply)
);

alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.match_moves enable row level security;
revoke all on public.matches, public.match_players, public.match_moves from anon, authenticated;
grant select on public.matches, public.match_players, public.match_moves to authenticated;
grant all on public.matches, public.match_players, public.match_moves to service_role;

create function public.is_match_member(m uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.match_players where match_id = m and player_id = (select auth.uid())) $$;
revoke execute on function public.is_match_member from public, anon;
grant execute on function public.is_match_member to authenticated;

create policy "members read match" on public.matches for select to authenticated using (public.is_match_member(id));
create policy "members read players" on public.match_players for select to authenticated using (public.is_match_member(match_id));
create policy "members read moves" on public.match_moves for select to authenticated using (public.is_match_member(match_id));
