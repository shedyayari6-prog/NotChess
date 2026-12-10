-- Phase 7: competitive system. Ratings, ranks, seasons, leaderboards, tournaments.
-- Ratings, results, brackets and rewards are written only by internal functions run by the multiplayer server
-- (direct connection) and by the granted RPCs below. Clients get read-only RPCs and own-row selects.

alter table public.matches drop constraint matches_mode_check;
alter table public.matches add constraint matches_mode_check check (mode in ('casual','ranked','friend','tournament'));
alter table public.transactions drop constraint transactions_type_check;
alter table public.transactions add constraint transactions_type_check check (type in
  ('welcome_bonus','match_reward','mission_reward','pack_purchase','pack_reward','duplicate_conversion','craft','cosmetic_purchase','season_reward','tournament_reward'));

-- ---------------------------------------------------------------- reference data
create table public.ranks (
  min_rating int primary key check (min_rating >= 0),
  tier text not null,
  division text            -- III, II, I; null for the top tier
);
insert into public.ranks values
  (0,'Bronze','III'),(800,'Bronze','II'),(900,'Bronze','I'),
  (1000,'Silver','III'),(1075,'Silver','II'),(1150,'Silver','I'),
  (1225,'Gold','III'),(1300,'Gold','II'),(1375,'Gold','I'),
  (1450,'Platinum','III'),(1525,'Platinum','II'),(1600,'Platinum','I'),
  (1700,'Diamond','III'),(1800,'Diamond','II'),(1900,'Diamond','I'),
  (2000,'Master',null);

create table public.seasons (
  id int generated always as identity primary key,
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'active' check (status in ('active','settled'))
);
create unique index seasons_one_active on public.seasons ((true)) where status = 'active';
insert into public.seasons (name, starts_at, ends_at) values ('Season 1', now(), now() + interval '90 days');

-- Final season position -> reward. Players need at least 5 ranked games that season.
create table public.season_reward_tiers (
  min_rank int primary key check (min_rank >= 1),
  max_rank int not null check (max_rank >= min_rank),
  gold int not null default 0, gems int not null default 0, fragments int not null default 0,
  piece_id text references public.pieces (id),
  cosmetic_id text references public.cosmetics (id)
);
insert into public.season_reward_tiers values
  (1, 1, 5000, 300, 0, 'dragon', 'gilded_court'),
  (2, 10, 3000, 150, 0, null, 'gilded_court'),
  (11, 100, 1500, 75, 100, null, null),
  (101, 2147483647, 500, 20, 0, null, null);

-- ---------------------------------------------------------------- player data
create table public.ratings (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  rating int not null default 1000 check (rating >= 0),
  peak int not null default 1000,
  wins int not null default 0 check (wins >= 0),
  losses int not null default 0 check (losses >= 0),
  draws int not null default 0 check (draws >= 0),
  updated_at timestamptz not null default now()
);
create index ratings_board_idx on public.ratings (rating desc, wins desc, player_id);

create table public.season_ratings (
  season_id int not null references public.seasons (id),
  player_id uuid not null references public.profiles (id) on delete cascade,
  rating int not null check (rating >= 0),
  peak int not null,
  wins int not null default 0, losses int not null default 0, draws int not null default 0,
  final_rank int,
  claimed_at timestamptz,
  primary key (season_id, player_id)
);
create index season_ratings_board_idx on public.season_ratings (season_id, rating desc, wins desc, player_id);

create table public.rating_history (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  match_id uuid not null references public.matches (id) on delete cascade,
  season_id int references public.seasons (id),
  old_rating int not null, new_rating int not null, delta int not null,
  opponent_id uuid not null references public.profiles (id),
  opponent_rating int not null,
  result text not null check (result in ('win','loss','draw')),
  created_at timestamptz not null default now(),
  unique (match_id, player_id)                     -- a match can be processed only once
);
create index rating_history_player_idx on public.rating_history (player_id, created_at desc);
create function public.competitive_immutable() returns trigger language plpgsql set search_path = ''
as $$ begin raise exception 'Rating history cannot be changed'; end $$;
create trigger rating_history_no_update before update on public.rating_history
  for each row execute function public.competitive_immutable();

-- ---------------------------------------------------------------- tournaments
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'registration' check (status in ('registration','active','finished','cancelled')),
  max_players int not null check (max_players in (2,4,8,16)),
  tc text not null default '5+3' check (tc in ('5+3','10+5','15+10')),
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  winner_id uuid references public.profiles (id),
  runner_up_id uuid references public.profiles (id),
  prize_gold int not null default 1000, prize_gems int not null default 25
);
create table public.tournament_players (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  seed int,
  joined_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);
create table public.tournament_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  round int not null, slot int not null,
  player_w uuid references public.profiles (id),
  player_b uuid references public.profiles (id),
  match_id uuid unique references public.matches (id),
  winner_id uuid references public.profiles (id),
  status text not null default 'pending' check (status in ('pending','ready','active','done')),
  ready_at timestamptz,
  w_seen boolean not null default false, b_seen boolean not null default false,  -- player was online while the match waited
  replays int not null default 0,
  unique (tournament_id, round, slot)
);
create index tournament_matches_open_idx on public.tournament_matches (status) where status in ('ready','active');

-- ---------------------------------------------------------------- access
alter table public.ranks enable row level security;
alter table public.seasons enable row level security;
alter table public.season_reward_tiers enable row level security;
alter table public.ratings enable row level security;
alter table public.season_ratings enable row level security;
alter table public.rating_history enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_players enable row level security;
alter table public.tournament_matches enable row level security;
revoke all on public.ranks, public.seasons, public.season_reward_tiers, public.ratings, public.season_ratings, public.rating_history,
  public.tournaments, public.tournament_players, public.tournament_matches from anon, authenticated;
grant select on public.ranks, public.seasons, public.season_reward_tiers to anon, authenticated;
grant select on public.ratings, public.season_ratings, public.rating_history to authenticated;   -- own rows only (policies)
grant all on public.ranks, public.seasons, public.season_reward_tiers, public.ratings, public.season_ratings, public.rating_history,
  public.tournaments, public.tournament_players, public.tournament_matches to service_role;
create policy "catalog is public" on public.ranks for select using (true);
create policy "catalog is public" on public.seasons for select using (true);
create policy "catalog is public" on public.season_reward_tiers for select using (true);
create policy "read own rating" on public.ratings for select to authenticated using (player_id = (select auth.uid()));
create policy "read own season rating" on public.season_ratings for select to authenticated using (player_id = (select auth.uid()));
create policy "read own history" on public.rating_history for select to authenticated using (player_id = (select auth.uid()));
-- tournaments are read through the tournament RPCs only

-- ---------------------------------------------------------------- rating maths
create function public.elo_delta(p_me int, p_opp int, p_score numeric) returns int
language sql immutable set search_path = '' as $$
  select round((case when p_me >= 2000 then 24 else 32 end) * (p_score - 1 / (1 + power(10::numeric, (p_opp - p_me) / 400.0))))::int
$$;
create function public.season_start_rating(p_life int) returns int
language sql immutable set search_path = '' as $$ select round(1000 + (p_life - 1000) * 0.5)::int $$;

create function public.rank_of(p_rating int) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('tier', c.tier, 'division', c.division, 'min', c.min_rating,
    'next', n.min_rating, 'nextName', case when n.min_rating is null then null else n.tier || coalesce(' ' || n.division, '') end)
  from (select * from public.ranks where min_rating <= greatest(p_rating, 0) order by min_rating desc limit 1) c
  left join lateral (select * from public.ranks where min_rating > greatest(p_rating, 0) order by min_rating limit 1) n on true
$$;
create function public.current_season() returns int
language sql stable set search_path = '' as $$ select id from public.seasons where status = 'active' $$;

-- ---------------------------------------------------------------- internal: rating processing
create function public._rating_row(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ratings (player_id) values (p_uid) on conflict do nothing;
  perform 1 from public.ratings where player_id = p_uid for update;
end $$;

create function public._season_apply(p_season int, p_uid uuid, p_life_old int, p_delta int, p_score numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_start int := public.season_start_rating(p_life_old); v_new int;
begin
  insert into public.season_ratings (season_id, player_id, rating, peak) values (p_season, p_uid, v_start, v_start) on conflict do nothing;
  select greatest(0, rating + p_delta) into v_new from public.season_ratings where season_id = p_season and player_id = p_uid for update;
  update public.season_ratings set rating = v_new, peak = greatest(peak, v_new),
    wins = wins + (p_score = 1)::int, losses = losses + (p_score = 0)::int, draws = draws + (p_score = 0.5)::int
  where season_id = p_season and player_id = p_uid;
end $$;

create function public.rating_of(p_uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select rating from public.ratings where player_id = p_uid), 1000)
$$;

-- Called by the multiplayer server when a ranked match finishes (and by the startup sweep). Idempotent.
-- Draws by agreement under 4 plies are unrated. From the 4th rated game against one opponent in 24h the delta is 0 (win trading).
create function public.process_ranked(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches; v_w uuid; v_b uuid; rw public.ratings; rb public.ratings; plies int; pairs int; sid int;
  sw numeric; dw int; dbk int; nw int; nb int;
begin
  select * into m from public.matches where id = p_match;
  if not found or m.mode <> 'ranked' or m.status <> 'finished' then return; end if;
  select player_id into v_w from public.match_players where match_id = p_match and color = 'w';
  select player_id into v_b from public.match_players where match_id = p_match and color = 'b';
  if v_w is null or v_b is null or v_w = v_b then return; end if;
  perform public._rating_row(least(v_w, v_b));
  perform public._rating_row(greatest(v_w, v_b));
  if exists (select 1 from public.rating_history where match_id = p_match) then return; end if;
  select count(*) into plies from public.match_moves where match_id = p_match;
  if m.result_reason = 'agreement' and plies < 4 then return; end if;
  select * into rw from public.ratings where player_id = v_w;
  select * into rb from public.ratings where player_id = v_b;
  select count(*) into pairs from public.rating_history
    where player_id = v_w and opponent_id = v_b and created_at > now() - interval '24 hours';
  sw := case when m.winner is null then 0.5 when m.winner = 'w' then 1 else 0 end;
  if pairs >= 3 then dw := 0; dbk := 0;
  else dw := public.elo_delta(rw.rating, rb.rating, sw); dbk := public.elo_delta(rb.rating, rw.rating, 1 - sw); end if;
  nw := greatest(0, rw.rating + dw); nb := greatest(0, rb.rating + dbk);
  dw := nw - rw.rating; dbk := nb - rb.rating;
  update public.ratings set rating = nw, peak = greatest(peak, nw), updated_at = now(),
    wins = wins + (sw = 1)::int, losses = losses + (sw = 0)::int, draws = draws + (sw = 0.5)::int where player_id = v_w;
  update public.ratings set rating = nb, peak = greatest(peak, nb), updated_at = now(),
    wins = wins + (sw = 0)::int, losses = losses + (sw = 1)::int, draws = draws + (sw = 0.5)::int where player_id = v_b;
  sid := public.current_season();
  insert into public.rating_history (player_id, match_id, season_id, old_rating, new_rating, delta, opponent_id, opponent_rating, result) values
    (v_w, p_match, sid, rw.rating, nw, dw, v_b, rb.rating, case when sw = 1 then 'win' when sw = 0 then 'loss' else 'draw' end),
    (v_b, p_match, sid, rb.rating, nb, dbk, v_w, rw.rating, case when sw = 0 then 'win' when sw = 1 then 'loss' else 'draw' end);
  if sid is not null then
    perform public._season_apply(sid, v_w, rw.rating, dw, sw);
    perform public._season_apply(sid, v_b, rb.rating, dbk, 1 - sw);
  end if;
end $$;

-- ---------------------------------------------------------------- leaderboards and statistics (read-only RPCs)
create function public._board(p_scope text) returns table (pos bigint, player_id uuid, rating int, wins int)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.rating desc, r.wins desc), r.player_id, r.rating, r.wins from public.ratings r where p_scope = 'global'
  union all
  select rank() over (order by s.rating desc, s.wins desc), s.player_id, s.rating, s.wins
  from public.season_ratings s where p_scope = 'season' and s.season_id = public.current_season()
$$;
-- NOTE: the two halves are mutually exclusive (p_scope), so ranks are never mixed.

create function public.leaderboard(p_scope text, p_limit int, p_offset int)
returns table (pos bigint, player_id uuid, username text, display_name text, rating int, wins int, tier text, division text)
language sql stable security definer set search_path = '' as $$
  select b.pos, b.player_id, p.username, p.display_name, b.rating, b.wins,
    public.rank_of(b.rating) ->> 'tier', public.rank_of(b.rating) ->> 'division'
  from public._board(p_scope) b join public.profiles p on p.id = b.player_id
  order by b.pos, b.player_id
  limit least(greatest(coalesce(p_limit, 25), 1), 50) offset greatest(coalesce(p_offset, 0), 0)
$$;

create function public.my_position(p_scope text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pos', b.pos, 'rating', b.rating, 'wins', b.wins, 'total', (select count(*) from public._board(p_scope)))
  from public._board(p_scope) b where b.player_id = auth.uid()
$$;

create function public.my_competitive() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); life public.ratings; s public.seasons; sr public.season_ratings; v_life int; v_sr int;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select * into life from public.ratings where player_id = uid;
  v_life := coalesce(life.rating, 1000);
  select * into s from public.seasons where status = 'active';
  select * into sr from public.season_ratings where season_id = s.id and player_id = uid;
  v_sr := coalesce(sr.rating, public.season_start_rating(v_life));
  return jsonb_build_object(
    'rating', v_life, 'peak', coalesce(life.peak, 1000),
    'season', jsonb_build_object('id', s.id, 'name', s.name, 'endsAt', s.ends_at),
    'seasonRating', v_sr, 'rank', public.rank_of(v_sr),
    'stats', (select jsonb_build_object('total', count(*), 'wins', count(*) filter (where result = 'win'),
        'losses', count(*) filter (where result = 'loss'), 'draws', count(*) filter (where result = 'draw'))
      from public.rating_history where player_id = uid),
    'recent', coalesce((select jsonb_agg(x.result order by x.created_at desc) from
      (select result, created_at from public.rating_history where player_id = uid order by created_at desc limit 10) x), '[]'::jsonb),
    'recentDelta', coalesce((select sum(x.delta) from
      (select delta from public.rating_history where player_id = uid order by created_at desc limit 10) x), 0));
end $$;

create function public.my_match_history(p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in required'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x."at" desc) from (
    select h.match_id as "matchId", h.result, h.delta, h.new_rating as "rating", h.created_at as "at",
      p.display_name as "opponent", h.opponent_rating as "opponentRating", m.time_control as "tc", m.result_reason as "reason"
    from public.rating_history h join public.profiles p on p.id = h.opponent_id join public.matches m on m.id = h.match_id
    where h.player_id = uid order by h.created_at desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- seasons and rewards
create function public.rollover_seasons() returns void
language plpgsql security definer set search_path = '' as $$
declare s public.seasons;
begin
  select * into s from public.seasons where status = 'active' for update;
  if found and s.ends_at > now() then return; end if;
  if found then
    update public.season_ratings x set final_rank = t.pos
      from (select player_id, rank() over (order by rating desc, wins desc) pos from public.season_ratings where season_id = s.id) t
      where x.season_id = s.id and x.player_id = t.player_id;
    update public.seasons set status = 'settled' where id = s.id;
  end if;
  insert into public.seasons (name, starts_at, ends_at)
    values ('Season ' || ((select count(*) from public.seasons) + 1), now(), now() + interval '90 days');
end $$;

create function public.my_seasons() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'endedAt', s.ends_at, 'rank', x.final_rank,
      'rating', x.rating, 'games', x.wins + x.losses + x.draws, 'claimed', x.claimed_at is not null,
      'claimable', x.claimed_at is null and x.final_rank is not null and x.wins + x.losses + x.draws >= 5,
      'reward', to_jsonb(t) - 'min_rank' - 'max_rank') order by s.id desc)
    from public.season_ratings x join public.seasons s on s.id = x.season_id and s.status = 'settled'
    left join public.season_reward_tiers t on x.final_rank between t.min_rank and t.max_rank
    where x.player_id = uid), '[]'::jsonb);
end $$;

-- Grants a piece (or converts a duplicate into fragments) through the economy ledger.
create function public._unlock_piece(p_uid uuid, p_piece text, p_source text, p_key text, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_frag int;
begin
  insert into public.player_pieces (player_id, piece_id, quantity, acquisition_source) values (p_uid, p_piece, 1, p_source)
    on conflict (player_id, piece_id) do nothing;
  if found then
    perform public._record(p_uid, p_type, 'piece', 1, null, 'piece', p_piece, p_key);
  else
    select v.dupe_fragments into v_frag from public.pieces p join public.rarity_values v on v.rarity = p.rarity where p.id = p_piece;
    perform public._grant(p_uid, 'fragments', v_frag, 'duplicate_conversion', 'piece', p_piece, p_key);
  end if;
end $$;

create function public.claim_season_reward(p_season int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_rank int; t public.season_reward_tiers; k text := 'season:' || p_season || ':';
begin
  if uid is null then raise exception 'Sign in required'; end if;
  perform public._wallet(uid);
  update public.season_ratings set claimed_at = now()
    where season_id = p_season and player_id = uid and claimed_at is null and final_rank is not null and wins + losses + draws >= 5
    returning final_rank into v_rank;
  if not found then raise exception 'There is no reward to claim for this season'; end if;
  select * into t from public.season_reward_tiers where v_rank between min_rank and max_rank;
  if not found then raise exception 'No reward tier for rank %', v_rank; end if;
  if t.gold > 0 then perform public._grant(uid, 'gold', t.gold, 'season_reward', 'season', p_season::text, k || 'gold'); end if;
  if t.gems > 0 then perform public._grant(uid, 'gems', t.gems, 'season_reward', 'season', p_season::text, k || 'gems'); end if;
  if t.fragments > 0 then perform public._grant(uid, 'fragments', t.fragments, 'season_reward', 'season', p_season::text, k || 'fragments'); end if;
  if t.piece_id is not null then perform public._unlock_piece(uid, t.piece_id, 'season', k || 'piece', 'season_reward'); end if;
  if t.cosmetic_id is not null then
    insert into public.player_cosmetics (player_id, cosmetic_id, source) values (uid, t.cosmetic_id, 'season') on conflict do nothing;
    if found then perform public._record(uid, 'season_reward', 'cosmetic', 1, null, 'cosmetic', t.cosmetic_id, k || 'cosmetic'); end if;
  end if;
  return jsonb_build_object('season', p_season, 'rank', v_rank, 'wallet', public._balances(uid));
end $$;

-- ---------------------------------------------------------------- tournaments
create function public._tm_advance(p_tm uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournament_matches; par public.tournament_matches; tr public.tournaments; v_loser uuid; k text;
begin
  select * into t from public.tournament_matches where id = p_tm;
  select * into par from public.tournament_matches where tournament_id = t.tournament_id and round = t.round + 1 and slot = t.slot / 2 for update;
  if not found then  -- final: the tournament is over
    v_loser := case when t.player_w = t.winner_id then t.player_b else t.player_w end;
    select * into tr from public.tournaments where id = t.tournament_id for update;
    update public.tournaments set status = 'finished', winner_id = t.winner_id, runner_up_id = v_loser where id = tr.id;
    k := 'tournament:' || tr.id || ':';
    perform public._wallet(t.winner_id);
    perform public._grant(t.winner_id, 'gold', tr.prize_gold, 'tournament_reward', 'tournament', tr.id::text, k || 'winner:gold');
    perform public._grant(t.winner_id, 'gems', tr.prize_gems, 'tournament_reward', 'tournament', tr.id::text, k || 'winner:gems');
    if v_loser is not null then
      perform public._wallet(v_loser);
      perform public._grant(v_loser, 'gold', tr.prize_gold / 2, 'tournament_reward', 'tournament', tr.id::text, k || 'runner:gold');
    end if;
    return;
  end if;
  if t.slot % 2 = 0 then update public.tournament_matches set player_w = t.winner_id where id = par.id;
  else update public.tournament_matches set player_b = t.winner_id where id = par.id; end if;
  update public.tournament_matches set status = 'ready', ready_at = now()
    where id = par.id and player_w is not null and player_b is not null;
  -- re-read: when this feeds the other half of a bracket that is already complete, nothing else is needed
end $$;

create function public._tm_finish(p_tm uuid, p_winner uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.tournament_matches set winner_id = p_winner, status = 'done'
    where id = p_tm and status in ('ready','active') and p_winner in (player_w, player_b);
  if found then perform public._tm_advance(p_tm); end if;
end $$;

create function public.start_tournament(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; n int; size int := 2; rounds int := 1; tops int[]; r int; i int; hi int; lo int; w uuid; b uuid; v_tm uuid;
begin
  select * into t from public.tournaments where id = p_id for update;
  if not found or t.status <> 'registration' then return; end if;
  select count(*) into n from public.tournament_players where tournament_id = p_id;
  if n < 2 then return; end if;
  while size < n loop size := size * 2; rounds := rounds + 1; end loop;
  update public.tournament_players tp set seed = s.pos
    from (select player_id, row_number() over (order by public.rating_of(player_id) desc, random()) pos
          from public.tournament_players where tournament_id = p_id) s
    where tp.tournament_id = p_id and tp.player_id = s.player_id;
  tops := case size when 2 then array[1] when 4 then array[1,2] when 8 then array[1,4,2,3] else array[1,8,4,5,2,7,3,6] end;
  for i in 1..size / 2 loop
    hi := tops[i]; lo := size + 1 - hi;
    select player_id into w from public.tournament_players where tournament_id = p_id and seed = hi;
    select player_id into b from public.tournament_players where tournament_id = p_id and seed = lo;
    insert into public.tournament_matches (tournament_id, round, slot, player_w, player_b, status, ready_at, winner_id)
      values (p_id, 1, i - 1, w, b, case when b is null then 'done' else 'ready' end, case when b is null then null else now() end,
              case when b is null then w end);
  end loop;
  for r in 2..rounds loop
    for i in 0..(size / (2 ^ r)::int) - 1 loop
      insert into public.tournament_matches (tournament_id, round, slot) values (p_id, r, i);
    end loop;
  end loop;
  update public.tournaments set status = 'active' where id = p_id;
  for v_tm in select id from public.tournament_matches where tournament_id = p_id and round = 1 and status = 'done' order by slot loop
    perform public._tm_advance(v_tm);
  end loop;
end $$;

create function public.tournament_seen(p_tm uuid, p_uid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.tournament_matches set w_seen = w_seen or p_uid = player_w, b_seen = b_seen or p_uid = player_b where id = p_tm and status = 'ready'
$$;

-- Records the result of a finished tournament match. Only the server calls this, with a match the server itself ran.
create function public.record_tournament_result(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournament_matches; m public.matches; v_winner uuid;
begin
  select * into t from public.tournament_matches where match_id = p_match for update;
  if not found or t.status <> 'active' then return; end if;
  select * into m from public.matches where id = p_match;
  if m.status <> 'finished' then return; end if;
  if m.winner is not null then
    select player_id into v_winner from public.match_players where match_id = p_match and color = m.winner;
  elsif t.replays < 1 then   -- a draw is replayed once, then the higher seed advances
    update public.tournament_matches set match_id = null, status = 'ready', replays = replays + 1, ready_at = now(), w_seen = false, b_seen = false where id = t.id;
    return;
  else
    select player_id into v_winner from public.tournament_players
      where tournament_id = t.tournament_id and player_id in (t.player_w, t.player_b) order by seed limit 1;
  end if;
  perform public._tm_finish(t.id, v_winner);
end $$;

-- Periodic housekeeping, run by the server: open registration, start due tournaments, settle no-shows, roll seasons.
create function public.tournament_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; x public.tournament_matches; n int;
begin
  perform public.rollover_seasons();
  if not exists (select 1 from public.tournaments where status = 'registration') then
    insert into public.tournaments (name, max_players, starts_at)
      values ('Open Cup #' || ((select count(*) from public.tournaments) + 1), 8, now() + interval '6 hours');
  end if;
  for t in select * from public.tournaments where status = 'registration' order by created_at loop
    select count(*) into n from public.tournament_players where tournament_id = t.id;
    if n >= t.max_players or (t.starts_at <= now() and n >= 2) then perform public.start_tournament(t.id);
    elsif t.starts_at <= now() then update public.tournaments set starts_at = now() + interval '6 hours' where id = t.id; end if;
  end loop;
  for x in select * from public.tournament_matches where status = 'ready' and ready_at < now() - interval '10 minutes' for update skip locked loop
    perform public._tm_finish(x.id,
      case when x.w_seen and not x.b_seen then x.player_w when x.b_seen and not x.w_seen then x.player_b
        else (select player_id from public.tournament_players where tournament_id = x.tournament_id and player_id in (x.player_w, x.player_b) order by seed limit 1) end);
  end loop;
end $$;

create function public.register_tournament(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t public.tournaments; n int;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select * into t from public.tournaments where id = p_id for update;
  if not found or t.status <> 'registration' then raise exception 'Registration is closed'; end if;
  select count(*) into n from public.tournament_players where tournament_id = p_id;
  if n >= t.max_players then raise exception 'This tournament is full'; end if;
  insert into public.tournament_players (tournament_id, player_id) values (p_id, uid) on conflict do nothing;
  if not found then raise exception 'You are already registered'; end if;
  if n + 1 >= t.max_players then perform public.start_tournament(p_id); end if;
  return public.tournament_view(p_id);
end $$;

create function public.unregister_tournament(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t public.tournaments;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select * into t from public.tournaments where id = p_id for update;
  if not found or t.status <> 'registration' then raise exception 'Registration is closed'; end if;
  delete from public.tournament_players where tournament_id = p_id and player_id = uid;
  return public.tournament_view(p_id);
end $$;

create function public.list_tournaments() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status, 'maxPlayers', t.max_players, 'tc', t.tc,
    'startsAt', t.starts_at, 'players', (select count(*) from public.tournament_players where tournament_id = t.id),
    'registered', exists (select 1 from public.tournament_players where tournament_id = t.id and player_id = auth.uid()),
    'prizeGold', t.prize_gold, 'prizeGems', t.prize_gems, 'winner', (select display_name from public.profiles where id = t.winner_id))
    order by array_position(array['active','registration','finished','cancelled'], t.status), t.created_at desc), '[]'::jsonb)
  from (select * from public.tournaments where status <> 'cancelled' order by created_at desc limit 20) t
$$;

create function public.tournament_view(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status, 'maxPlayers', t.max_players, 'tc', t.tc, 'startsAt', t.starts_at,
    'prizeGold', t.prize_gold, 'prizeGems', t.prize_gems,
    'registered', exists (select 1 from public.tournament_players where tournament_id = t.id and player_id = auth.uid()),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'seed', tp.seed) order by tp.seed, tp.joined_at)
      from public.tournament_players tp join public.profiles p on p.id = tp.player_id where tp.tournament_id = t.id), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'round', m.round, 'slot', m.slot, 'status', m.status,
      'w', (select jsonb_build_object('id', id, 'name', display_name) from public.profiles where id = m.player_w),
      'b', (select jsonb_build_object('id', id, 'name', display_name) from public.profiles where id = m.player_b),
      'winner', m.winner_id) order by m.round, m.slot) from public.tournament_matches m where m.tournament_id = t.id), '[]'::jsonb))
  from public.tournaments t where t.id = p_id
$$;

-- Friend and tournament matches earn no match rewards (replaces the Phase 6 function).
create or replace function public.award_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; r record; plies int; gold int; today int; v_key text := 'match:' || p_match;
begin
  select * into m from public.matches where id = p_match;
  if not found or m.status <> 'finished' or m.mode in ('friend', 'tournament') then return; end if;
  select count(*) into plies from public.match_moves where match_id = p_match;
  if plies < 6 then return; end if;
  for r in select player_id, color from public.match_players where match_id = p_match order by player_id loop
    perform public._wallet(r.player_id);
    if exists (select 1 from public.transactions where player_id = r.player_id and idempotency_key = v_key) then continue; end if;
    select count(*) into today from public.transactions
      where player_id = r.player_id and type = 'match_reward' and created_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc');
    if today >= 10 then continue; end if;
    gold := case when m.winner is null then 35 when m.winner = r.color then 60 else 25 end;
    perform public._grant(r.player_id, 'gold', gold, 'match_reward', 'match', p_match::text, v_key);
    perform public._event(r.player_id, 'play_match', 1);
    if m.winner = r.color then perform public._event(r.player_id, 'win_match', 1); end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on function public._rating_row, public._season_apply, public.rating_of, public.process_ranked, public._board,
  public.rollover_seasons, public._unlock_piece, public._tm_advance, public._tm_finish, public.start_tournament,
  public.tournament_seen, public.record_tournament_result, public.tournament_tick, public.competitive_immutable
  from public, anon, authenticated;
revoke execute on function public.leaderboard, public.my_position, public.my_competitive, public.my_match_history, public.my_seasons,
  public.claim_season_reward, public.register_tournament, public.unregister_tournament, public.list_tournaments, public.tournament_view
  from public, anon;
grant execute on function public.leaderboard, public.my_position, public.my_competitive, public.my_match_history, public.my_seasons,
  public.claim_season_reward, public.register_tournament, public.unregister_tournament, public.list_tournaments, public.tournament_view
  to authenticated;
grant execute on function public.process_ranked, public.record_tournament_result, public.tournament_tick, public.tournament_seen,
  public.rating_of, public.award_match to service_role;
