-- NotPawn Pass seasons are separate from competitive rating seasons. Seasonal XP and claims
-- remain attached to their season, so an expired pass can still be claimed without being reset.
create table public.notpawn_pass_seasons (
  id text primary key,
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  level_count int not null default 30 check (level_count between 1 and 100),
  xp_per_level int not null default 100 check (xp_per_level > 0),
  elite_price int not null default 600 check (elite_price > 0),
  banner_url text,
  created_at timestamptz not null default now()
);
create table public.notpawn_pass_rewards (
  season_id text not null references public.notpawn_pass_seasons (id),
  level int not null check (level > 0),
  track text not null check (track in ('free','elite')),
  reward_type text not null check (reward_type in ('gold','gems','fragments','collectible')),
  amount int check (amount > 0),
  reward_id text references public.arcane_collectibles (id),
  artwork_url text,
  name text not null,
  description text not null,
  primary key (season_id, level, track),
  check (
    (reward_type in ('gold','gems','fragments') and amount is not null and reward_id is null)
    or (reward_type = 'collectible' and amount is null and reward_id is not null)
  )
);

create table public.notpawn_pass_progress (
  player_id uuid not null references public.profiles (id) on delete cascade,
  season_id text not null references public.notpawn_pass_seasons (id),
  xp_total int not null default 0 check (xp_total >= 0),
  elite_unlocked_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (player_id, season_id)
);

create table public.notpawn_pass_claims (
  player_id uuid not null references public.profiles (id) on delete cascade,
  season_id text not null,
  level int not null,
  track text not null check (track in ('free','elite')),
  claimed_at timestamptz not null default now(),
  primary key (player_id, season_id, level, track),
  foreign key (season_id, level, track) references public.notpawn_pass_rewards (season_id, level, track)
);

create table public.notpawn_pass_xp_events (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.profiles (id) on delete cascade,
  season_id text not null references public.notpawn_pass_seasons (id),
  source text not null check (source in ('match','mission','event')),
  reference_id text not null,
  xp int not null check (xp > 0),
  created_at timestamptz not null default now(),
  unique (player_id, season_id, source, reference_id)
);
create index notpawn_pass_xp_daily_idx on public.notpawn_pass_xp_events (player_id, source, created_at);

-- Event XP is configured server-side; clients cannot choose an amount or grant themselves XP.
create table public.notpawn_pass_event_defs (
  id text primary key,
  xp int not null check (xp > 0),
  active boolean not null default true
);
insert into public.notpawn_pass_event_defs (id, xp) values ('tournament_round', 50), ('season_event', 100);

create function public._notpawn_pass_no_overlap() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.notpawn_pass_seasons s
    where s.id <> new.id and s.starts_at < new.ends_at and new.starts_at < s.ends_at
  ) then raise exception 'NotPawn Pass seasons cannot overlap'; end if;
  return new;
end $$;
create trigger notpawn_pass_season_no_overlap before insert or update of starts_at, ends_at
  on public.notpawn_pass_seasons for each row execute function public._notpawn_pass_no_overlap();

insert into public.notpawn_pass_seasons (id, name, starts_at, ends_at, level_count, xp_per_level, elite_price)
values ('notpawn_s1', 'Season One: The Gilded Gambit', now(), now() + interval '30 days', 30, 100, 600);

insert into public.arcane_collectibles (id, name, kind, rarity, description) values
  ('notpawn_basic_sigil', 'Wayfarer Sigil', 'profile_cosmetic', 'common', 'A modest mark earned on the Free NotPawn Pass.'),
  ('notpawn_elite_veil', 'Gilded Veil', 'profile_cosmetic', 'epic', 'An Elite Pass profile crest woven in gold and violet.'),
  ('notpawn_elite_board', 'Gambit Board', 'board_skin', 'epic', 'A seasonal board collectible from the Elite Pass.'),
  ('notpawn_elite_crown', 'Crown of the Final Move', 'visual_effect', 'legendary', 'The level 30 NotPawn Pass seasonal collectible.');

-- Reward values and descriptions live in the catalog, independently editable for future seasons.
insert into public.notpawn_pass_rewards
  (season_id, level, track, reward_type, amount, reward_id, name, description)
select 'notpawn_s1', n, 'free',
  case when n = 15 then 'collectible' when n in (10,20) then 'gems' when n % 4 = 0 then 'fragments' else 'gold' end,
  case when n = 15 then null when n in (10,20) then 5 when n % 4 = 0 then 20 + n else 75 + n * 5 end,
  case when n = 15 then 'notpawn_basic_sigil' else null end,
  case when n = 15 then 'Wayfarer Sigil'
    when n in (10,20) then '5 Gems'
    when n % 4 = 0 then (20 + n)::text || ' Fragments'
    else (75 + n * 5)::text || ' Gold' end,
  case when n = 15 then 'A common profile collectible for every player.'
    when n in (10,20) then 'A small seasonal gem bonus.'
    when n % 4 = 0 then 'A modest bundle of crafting fragments.'
    else 'A modest purse of Gold.' end
from generate_series(1,30) as levels(n);

insert into public.notpawn_pass_rewards
  (season_id, level, track, reward_type, amount, reward_id, name, description)
select 'notpawn_s1', n, 'elite',
  case when n = 10 then 'collectible' when n = 20 then 'collectible' when n = 30 then 'collectible'
    when n in (5,15,25) then 'gems' when n % 3 = 0 then 'fragments' else 'gold' end,
  case when n in (10,20,30) then null when n in (5,15,25) then 20 when n % 3 = 0 then 100 + n * 2 else 300 + n * 20 end,
  case when n = 10 then 'notpawn_elite_veil' when n = 20 then 'notpawn_elite_board'
    when n = 30 then 'notpawn_elite_crown' else null end,
  case when n = 10 then 'Gilded Veil' when n = 20 then 'Gambit Board'
    when n = 30 then 'Crown of the Final Move'
    when n in (5,15,25) then '20 Gems'
    when n % 3 = 0 then (100 + n * 2)::text || ' Fragments'
    else (300 + n * 20)::text || ' Gold' end,
  case when n = 10 then 'An Elite seasonal profile collectible.'
    when n = 20 then 'An Elite seasonal board collectible.'
    when n = 30 then 'The exclusive level 30 seasonal visual collectible.'
    when n in (5,15,25) then 'A premium seasonal gem cache.'
    when n % 3 = 0 then 'A large bundle of crafting fragments.'
    else 'A generous purse of Gold.' end
from generate_series(1,30) as levels(n);

-- Keep a pass record for every player and initialize future profiles automatically.
insert into public.notpawn_pass_progress (player_id, season_id)
select p.id, 'notpawn_s1' from public.profiles p
on conflict do nothing;
create function public._notpawn_pass_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notpawn_pass_progress (player_id, season_id)
  select new.id, s.id from public.notpawn_pass_seasons s
  where s.starts_at <= now() and s.ends_at > now()
  on conflict do nothing;
  return new;
end $$;
create trigger profiles_notpawn_pass after insert on public.profiles
  for each row execute function public._notpawn_pass_profile();

alter table public.notpawn_pass_seasons enable row level security;
alter table public.notpawn_pass_rewards enable row level security;
alter table public.notpawn_pass_progress enable row level security;
alter table public.notpawn_pass_claims enable row level security;
alter table public.notpawn_pass_xp_events enable row level security;
alter table public.notpawn_pass_event_defs enable row level security;
revoke all on public.notpawn_pass_seasons, public.notpawn_pass_rewards, public.notpawn_pass_progress,
  public.notpawn_pass_claims, public.notpawn_pass_xp_events, public.notpawn_pass_event_defs from anon, authenticated;
grant select on public.notpawn_pass_seasons, public.notpawn_pass_rewards to authenticated;
grant select on public.notpawn_pass_progress, public.notpawn_pass_claims to authenticated;
grant all on public.notpawn_pass_seasons, public.notpawn_pass_rewards, public.notpawn_pass_progress,
  public.notpawn_pass_claims, public.notpawn_pass_xp_events, public.notpawn_pass_event_defs to service_role;
create policy "read pass seasons" on public.notpawn_pass_seasons for select to authenticated using (true);
create policy "read pass rewards" on public.notpawn_pass_rewards for select to authenticated using (true);
create policy "read own pass progress" on public.notpawn_pass_progress for select to authenticated
  using (player_id = (select auth.uid()));
create policy "read own pass claims" on public.notpawn_pass_claims for select to authenticated
  using (player_id = (select auth.uid()));

create function public._notpawn_award_xp(p_uid uuid, p_xp int, p_source text, p_reference text) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.notpawn_pass_seasons; current_xp int; awarded int;
begin
  if p_uid is null or p_xp <= 0 or p_source not in ('match','mission','event')
    or p_reference is null or char_length(p_reference) not between 1 and 160 then
    raise exception 'Invalid NotPawn Pass XP event';
  end if;
  select * into s from public.notpawn_pass_seasons
    where starts_at <= now() and ends_at > now()
    order by starts_at desc limit 1;
  if not found then return 0; end if;
  insert into public.notpawn_pass_progress (player_id, season_id)
    values (p_uid, s.id) on conflict do nothing;
  select xp_total into current_xp from public.notpawn_pass_progress
    where player_id = p_uid and season_id = s.id for update;
  if exists (select 1 from public.notpawn_pass_xp_events
    where player_id = p_uid and season_id = s.id and source = p_source and reference_id = p_reference) then
    return 0;
  end if;
  awarded := least(p_xp, greatest(0, (s.level_count - 1) * s.xp_per_level - current_xp));
  if awarded <= 0 then return 0; end if;
  insert into public.notpawn_pass_xp_events (player_id, season_id, source, reference_id, xp)
    values (p_uid, s.id, p_source, p_reference, awarded);
  update public.notpawn_pass_progress set xp_total = xp_total + awarded
    where player_id = p_uid and season_id = s.id;
  return awarded;
end $$;

create function public.award_notpawn_event(p_player uuid, p_event text, p_reference text) returns int
language plpgsql security definer set search_path = '' as $$
declare v_xp int;
begin
  select xp into v_xp from public.notpawn_pass_event_defs where id = p_event and active;
  if not found then raise exception 'Unknown or inactive NotPawn Pass event'; end if;
  return public._notpawn_award_xp(p_player, v_xp, 'event', p_event || ':' || p_reference);
end $$;

create function public._notpawn_reward(p_uid uuid, p_season text, p_level int, p_track text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.notpawn_pass_seasons; p public.notpawn_pass_progress; r public.notpawn_pass_rewards; replayed boolean;
begin
  select * into s from public.notpawn_pass_seasons where id = p_season;
  if not found then raise exception 'Unknown NotPawn Pass season'; end if;
  select * into p from public.notpawn_pass_progress
    where player_id = p_uid and season_id = s.id for update;
  if not found then raise exception 'No progress for this NotPawn Pass season'; end if;
  select * into r from public.notpawn_pass_rewards
    where season_id = s.id and level = p_level and track = p_track;
  if not found then raise exception 'Unknown NotPawn Pass reward'; end if;
  if p_level > least(s.level_count, (p.xp_total / s.xp_per_level) + 1) then
    raise exception 'Reach level % to claim this reward', p_level;
  end if;
  if p_track = 'elite' and p.elite_unlocked_at is null then raise exception 'Unlock Elite to claim this reward'; end if;
  select exists (select 1 from public.notpawn_pass_claims
    where player_id = p_uid and season_id = s.id and level = p_level and track = p_track) into replayed;
  if replayed then
    return jsonb_build_object('level', p_level, 'track', p_track, 'name', r.name, 'type', r.reward_type,
      'amount', r.amount, 'rewardId', r.reward_id, 'replayed', true);
  end if;
  insert into public.notpawn_pass_claims (player_id, season_id, level, track)
    values (p_uid, s.id, p_level, p_track);
  if r.reward_type in ('gold','gems','fragments') then
    perform public._wallet(p_uid);
    perform public._grant(p_uid, r.reward_type, r.amount, 'season_reward', 'notpawn_pass',
      s.id || ':' || p_level || ':' || p_track, 'notpawn_pass:' || s.id || ':' || p_level || ':' || p_track);
  else
    insert into public.player_arcane_collectibles (player_id, collectible_id, source)
      values (p_uid, r.reward_id, 'notpawn_pass:' || s.id)
      on conflict (player_id, collectible_id) do nothing;
  end if;
  return jsonb_build_object('level', p_level, 'track', p_track, 'name', r.name, 'type', r.reward_type,
    'amount', r.amount, 'rewardId', r.reward_id, 'replayed', false);
end $$;

create function public._notpawn_pass_data(p_uid uuid, p_season text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'season', jsonb_build_object('id', s.id, 'name', s.name, 'startsAt', s.starts_at, 'endsAt', s.ends_at,
      'levelCount', s.level_count, 'xpPerLevel', s.xp_per_level, 'elitePrice', s.elite_price, 'bannerUrl', s.banner_url),
    'xpTotal', coalesce(p.xp_total, 0),
    'level', least(s.level_count, (coalesce(p.xp_total, 0) / s.xp_per_level) + 1),
    'xpIntoLevel', case when coalesce(p.xp_total, 0) >= (s.level_count - 1) * s.xp_per_level
      then s.xp_per_level else coalesce(p.xp_total, 0) % s.xp_per_level end,
    'xpForNext', case when coalesce(p.xp_total, 0) >= (s.level_count - 1) * s.xp_per_level
      then 0 else s.xp_per_level end,
    'requiredXp', (s.level_count - 1) * s.xp_per_level,
    'eliteUnlocked', p.elite_unlocked_at is not null,
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'level', lv.level,
        'free', (
          select jsonb_build_object('id', s.id || ':' || r.level || ':free', 'level', r.level, 'track', r.track,
            'type', r.reward_type, 'amount', r.amount, 'rewardId', r.reward_id, 'name', r.name, 'description', r.description,
            'artworkUrl', r.artwork_url,
            'claimed', exists (select 1 from public.notpawn_pass_claims c where c.player_id = p_uid
              and c.season_id = r.season_id and c.level = r.level and c.track = r.track),
            'available', r.level <= least(s.level_count, (coalesce(p.xp_total, 0) / s.xp_per_level) + 1))
          from public.notpawn_pass_rewards r where r.season_id = s.id and r.level = lv.level and r.track = 'free'
        ),
        'elite', (
          select jsonb_build_object('id', s.id || ':' || r.level || ':elite', 'level', r.level, 'track', r.track,
            'type', r.reward_type, 'amount', r.amount, 'rewardId', r.reward_id, 'name', r.name, 'description', r.description,
            'artworkUrl', r.artwork_url,
            'claimed', exists (select 1 from public.notpawn_pass_claims c where c.player_id = p_uid
              and c.season_id = r.season_id and c.level = r.level and c.track = r.track),
            'available', r.level <= least(s.level_count, (coalesce(p.xp_total, 0) / s.xp_per_level) + 1)
              and p.elite_unlocked_at is not null)
          from public.notpawn_pass_rewards r where r.season_id = s.id and r.level = lv.level and r.track = 'elite'
        )
      ) order by lv.level)
      from generate_series(1, s.level_count) as lv(level)
    ), '[]'::jsonb)
  )
  from public.notpawn_pass_seasons s
  left join public.notpawn_pass_progress p on p.player_id = p_uid and p.season_id = s.id
  where s.id = p_season
$$;

create function public.my_notpawn_pass() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); current_id text; current_data jsonb; previous_data jsonb;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select id into current_id from public.notpawn_pass_seasons
    where starts_at <= now() and ends_at > now() order by starts_at desc limit 1;
  if current_id is not null then
    insert into public.notpawn_pass_progress (player_id, season_id) values (uid, current_id) on conflict do nothing;
    current_data := public._notpawn_pass_data(uid, current_id);
  end if;
  select coalesce(jsonb_agg(public._notpawn_pass_data(uid, s.id) order by s.ends_at desc), '[]'::jsonb)
    into previous_data
  from public.notpawn_pass_seasons s
  join public.notpawn_pass_progress p on p.player_id = uid and p.season_id = s.id
  where s.ends_at <= now()
    and exists (
      select 1 from public.notpawn_pass_rewards r
      where r.season_id = s.id
        and (r.track = 'free' or p.elite_unlocked_at is not null)
        and r.level <= least(s.level_count, (p.xp_total / s.xp_per_level) + 1)
        and not exists (select 1 from public.notpawn_pass_claims c
          where c.player_id = uid and c.season_id = r.season_id and c.level = r.level and c.track = r.track)
    );
  return jsonb_build_object('current', current_data, 'previous', previous_data);
end $$;

create function public.buy_notpawn_elite(p_season text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.notpawn_pass_seasons; p public.notpawn_pass_progress; replayed boolean := false;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select * into s from public.notpawn_pass_seasons
    where id = p_season and starts_at <= now() and ends_at > now();
  if not found then raise exception 'This NotPawn Pass season is not open for purchase'; end if;
  perform public._wallet(uid);
  insert into public.notpawn_pass_progress (player_id, season_id) values (uid, s.id) on conflict do nothing;
  select * into p from public.notpawn_pass_progress
    where player_id = uid and season_id = s.id for update;
  if p.elite_unlocked_at is null then
    perform public._grant(uid, 'gems', -s.elite_price, 'pass_purchase', 'notpawn_pass', s.id, 'notpawn_pass:' || s.id || ':elite_purchase');
    update public.notpawn_pass_progress set elite_unlocked_at = now()
      where player_id = uid and season_id = s.id;
  else
    replayed := true;
  end if;
  return jsonb_build_object('seasonId', s.id, 'eliteUnlocked', true, 'price', s.elite_price,
    'replayed', replayed, 'wallet', public._balances(uid));
end $$;

create function public.claim_notpawn_reward(p_season text, p_level int, p_track text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); result jsonb;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_track not in ('free','elite') then raise exception 'Unknown NotPawn Pass track'; end if;
  perform public._wallet(uid);
  result := public._notpawn_reward(uid, p_season, p_level, p_track);
  return jsonb_build_object('reward', result, 'wallet', public._balances(uid));
end $$;

create function public.claim_notpawn_rewards(p_season text, p_track text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s public.notpawn_pass_seasons; p public.notpawn_pass_progress; r record; claimed jsonb := '[]'::jsonb;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_track is not null and p_track not in ('free','elite') then raise exception 'Unknown NotPawn Pass track'; end if;
  perform public._wallet(uid);
  select * into s from public.notpawn_pass_seasons where id = p_season;
  if not found then raise exception 'Unknown NotPawn Pass season'; end if;
  select * into p from public.notpawn_pass_progress
    where player_id = uid and season_id = s.id for update;
  if not found then raise exception 'No progress for this NotPawn Pass season'; end if;
  for r in
    select rw.level, rw.track
    from public.notpawn_pass_rewards rw
    where rw.season_id = s.id
      and (p_track is null or rw.track = p_track)
      and rw.level <= least(s.level_count, (p.xp_total / s.xp_per_level) + 1)
      and (rw.track = 'free' or p.elite_unlocked_at is not null)
      and not exists (select 1 from public.notpawn_pass_claims c
        where c.player_id = uid and c.season_id = rw.season_id and c.level = rw.level and c.track = rw.track)
    order by rw.level, case rw.track when 'free' then 0 else 1 end
  loop
    claimed := claimed || jsonb_build_array(public._notpawn_reward(uid, s.id, r.level, r.track));
  end loop;
  return jsonb_build_object('rewards', claimed, 'wallet', public._balances(uid));
end $$;

-- Existing mission claiming remains the currency reward source; a successful claim also grants pass XP.
create or replace function public.claim_mission(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); d public.mission_defs; per text; k text; pass_xp int;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  perform public._wallet(uid);
  select * into d from public.mission_defs where id = p_id and active;
  if not found then raise exception 'Mission not found'; end if;
  per := public._period(d.kind);
  update public.mission_progress set claimed_at = now()
    where player_id = uid and mission_id = d.id and period_key = per and claimed_at is null and progress >= d.target;
  if not found then raise exception 'This mission is not complete or was already claimed'; end if;
  k := 'mission:' || d.id || ':' || per || ':';
  if d.reward_gold > 0 then perform public._grant(uid, 'gold', d.reward_gold, 'mission_reward', 'mission', d.id, k || 'gold'); end if;
  if d.reward_gems > 0 then perform public._grant(uid, 'gems', d.reward_gems, 'mission_reward', 'mission', d.id, k || 'gems'); end if;
  if d.reward_fragments > 0 then perform public._grant(uid, 'fragments', d.reward_fragments, 'mission_reward', 'mission', d.id, k || 'fragments'); end if;
  pass_xp := public._notpawn_award_xp(uid, case d.kind when 'daily' then 25 when 'weekly' then 100 else 50 end,
    'mission', d.id || ':' || per);
  return jsonb_build_object('mission', d.id, 'passXp', pass_xp, 'wallet', public._balances(uid));
end $$;

create or replace function public.award_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; r record; plies int; gold int; today int; v_key text := 'match:' || p_match;
begin
  select * into m from public.matches where id = p_match;
  if not found or m.status <> 'finished' or m.mode = 'friend' then return; end if;
  select count(*) into plies from public.match_moves where match_id = p_match;
  if plies < 6 then return; end if;
  if m.mode = 'tournament' then
    for r in select player_id, color from public.match_players where match_id = p_match order by player_id loop
      perform public._notpawn_award_xp(r.player_id,
        case when m.winner = r.color then 50 else 25 end, 'event', 'tournament_round:' || p_match::text);
    end loop;
    return;
  end if;
  for r in select player_id, color from public.match_players where match_id = p_match order by player_id loop
    perform public._wallet(r.player_id);
    if exists (select 1 from public.transactions where player_id = r.player_id and idempotency_key = v_key) then continue; end if;
    select count(*) into today from public.transactions
      where player_id = r.player_id and type = 'match_reward' and created_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc');
    if today >= 10 then continue; end if;
    gold := case when m.winner is null then 35 when m.winner = r.color then 60 else 25 end;
    perform public._grant(r.player_id, 'gold', gold, 'match_reward', 'match', p_match::text, v_key);
    perform public._event(r.player_id, 'play_match', 1);
    if m.winner = r.color then
      perform public._event(r.player_id, 'win_match', 1);
      perform public._notpawn_award_xp(r.player_id, 35, 'match', p_match::text);
    else
      perform public._notpawn_award_xp(r.player_id, 20, 'match', p_match::text);
    end if;
  end loop;
end $$;

alter table public.transactions drop constraint transactions_type_check;
alter table public.transactions add constraint transactions_type_check check (type in
  ('welcome_bonus','match_reward','mission_reward','pack_purchase','pack_reward','duplicate_conversion',
   'craft','cosmetic_purchase','season_reward','tournament_reward','arcane_spin','arcane_reward',
   'arcane_duplicate','pass_purchase'));

revoke execute on function public._notpawn_pass_profile, public._notpawn_pass_no_overlap,
  public._notpawn_award_xp(uuid,int,text,text),
  public._notpawn_reward(uuid,text,int,text), public._notpawn_pass_data(uuid,text) from public, anon, authenticated;
revoke execute on function public.my_notpawn_pass, public.buy_notpawn_elite(text),
  public.claim_notpawn_reward(text,int,text), public.claim_notpawn_rewards(text,text),
  public.award_notpawn_event(uuid,text,text) from public, anon;
grant execute on function public.my_notpawn_pass, public.buy_notpawn_elite(text),
  public.claim_notpawn_reward(text,int,text), public.claim_notpawn_rewards(text,text) to authenticated;
grant execute on function public.award_notpawn_event(uuid,text,text) to service_role;
grant execute on function public._notpawn_award_xp(uuid,int,text,text) to service_role;
