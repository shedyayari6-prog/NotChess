-- Phase 6: economy. Balances, packs, missions, crafting and cosmetics.
-- Every change to a balance or to ownership happens inside the security definer functions below,
-- under a row lock on the player's wallet. Clients can read some tables and call the granted RPCs, nothing else.

-- ---------------------------------------------------------------- reference data
create table public.rarity_values (
  rarity text primary key check (rarity in ('common','uncommon','rare','epic','legendary','mythical')),
  ord int not null unique,
  dupe_fragments int not null check (dupe_fragments > 0),   -- a duplicate piece converts into this many fragments
  craft_fragments int not null check (craft_fragments > 0),
  craft_gold int not null check (craft_gold > 0)
);
insert into public.rarity_values values
  ('common', 1, 5, 20, 100), ('uncommon', 2, 10, 40, 200), ('rare', 3, 25, 100, 500),
  ('epic', 4, 60, 250, 1250), ('legendary', 5, 150, 600, 3000), ('mythical', 6, 400, 1500, 7500);

create table public.pack_types (
  id text primary key,
  name text not null,
  tier text not null check (tier in ('free','standard','premium')),
  price_currency text check (price_currency in ('gold','gems')),
  price int check (price > 0),
  cards int not null check (cards between 1 and 10),
  weights jsonb not null,           -- rarity -> relative weight; rarities with no pieces are ignored when rolling
  sort int not null default 0,
  active boolean not null default true,
  check ((tier = 'free') = (price is null) and (price is null) = (price_currency is null))
);
insert into public.pack_types (id, name, tier, price_currency, price, cards, weights, sort) values
  ('free_daily', 'Daily Gift', 'free', null, null, 1, '{"common":85,"rare":11,"epic":3,"legendary":1}', 1),
  ('standard', 'Standard Pack', 'standard', 'gold', 500, 3, '{"common":60,"uncommon":20,"rare":14,"epic":5,"legendary":1}', 2),
  ('premium', 'Premium Pack', 'premium', 'gems', 60, 5, '{"common":25,"uncommon":20,"rare":30,"epic":18,"legendary":6,"mythical":1}', 3);

create table public.cosmetics (
  id text primary key,
  name text not null,
  description text not null,
  kind text not null default 'piece_skin' check (kind = 'piece_skin'),
  rarity text not null references public.rarity_values (rarity),
  price_currency text not null check (price_currency in ('gold','gems')),
  price int not null check (price > 0),
  palette jsonb not null check (palette ? 'w' and palette ? 'b'),  -- colours only: never read by the game rules
  sort int not null default 0,
  active boolean not null default true
);
insert into public.cosmetics (id, name, description, rarity, price_currency, price, palette, sort) values
  ('royal_amethyst', 'Royal Amethyst', 'Deep purple court pieces.', 'uncommon', 'gold', 800,
    '{"w":{"fill":"#e9d5ff","stroke":"#3b0764"},"b":{"fill":"#3b0764","stroke":"#e9d5ff"}}', 1),
  ('ember_forge', 'Ember Forge', 'Pieces cooled from the forge.', 'rare', 'gold', 1500,
    '{"w":{"fill":"#ffd9a8","stroke":"#7c2d12"},"b":{"fill":"#7c2d12","stroke":"#ffedd5"}}', 2),
  ('frostbound', 'Frostbound', 'Ice-blue pieces.', 'epic', 'gems', 150,
    '{"w":{"fill":"#e0f7ff","stroke":"#0c4a6e"},"b":{"fill":"#0c4a6e","stroke":"#e0f7ff"}}', 3),
  ('gilded_court', 'Gilded Court', 'Gold and obsidian.', 'legendary', 'gems', 400,
    '{"w":{"fill":"#fde68a","stroke":"#713f12"},"b":{"fill":"#292524","stroke":"#facc15"}}', 4);

create table public.mission_defs (
  id text primary key,
  kind text not null check (kind in ('daily','weekly','achievement')),
  metric text not null check (metric in ('play_match','win_match','open_pack','unlock_piece','craft_piece')),
  title text not null,
  target int not null check (target > 0),
  reward_gold int not null default 0 check (reward_gold >= 0),
  reward_gems int not null default 0 check (reward_gems >= 0),
  reward_fragments int not null default 0 check (reward_fragments >= 0),
  sort int not null default 0,
  active boolean not null default true
);
insert into public.mission_defs (id, kind, metric, title, target, reward_gold, reward_gems, reward_fragments, sort) values
  ('daily_play', 'daily', 'play_match', 'Play a match', 1, 50, 0, 0, 1),
  ('daily_win', 'daily', 'win_match', 'Win a match', 1, 80, 0, 5, 2),
  ('daily_pack', 'daily', 'open_pack', 'Open a pack', 1, 40, 0, 0, 3),
  ('weekly_play', 'weekly', 'play_match', 'Play 10 matches', 10, 300, 10, 0, 1),
  ('weekly_win', 'weekly', 'win_match', 'Win 5 matches', 5, 400, 15, 0, 2),
  ('weekly_collect', 'weekly', 'unlock_piece', 'Unlock 2 new pieces', 2, 0, 10, 40, 3),
  ('weekly_packs', 'weekly', 'open_pack', 'Open 5 packs', 5, 250, 10, 0, 4),
  ('first_win', 'achievement', 'win_match', 'Win your first match', 1, 100, 10, 0, 1),
  ('veteran', 'achievement', 'play_match', 'Play 25 matches', 25, 500, 20, 0, 2),
  ('collector', 'achievement', 'unlock_piece', 'Unlock 5 new pieces', 5, 300, 0, 50, 3),
  ('crafter', 'achievement', 'craft_piece', 'Craft a piece', 1, 0, 10, 0, 4);

-- ---------------------------------------------------------------- player data
create table public.wallets (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  gold bigint not null default 0 check (gold >= 0),
  gems bigint not null default 0 check (gems >= 0),
  fragments bigint not null default 0 check (fragments >= 0),
  updated_at timestamptz not null default now()
);

-- Append-only ledger. A failed operation rolls back with its ledger rows, so every stored row is 'completed'.
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('welcome_bonus','match_reward','mission_reward','pack_purchase','pack_reward','duplicate_conversion','craft','cosmetic_purchase')),
  asset text not null check (asset in ('gold','gems','fragments','piece','cosmetic')),
  amount bigint not null,
  balance_after bigint,
  ref_type text,
  ref_id text,
  status text not null default 'completed' check (status = 'completed'),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique (player_id, idempotency_key)
);
create index transactions_player_idx on public.transactions (player_id, created_at desc);
create function public.transactions_immutable() returns trigger language plpgsql set search_path = ''
as $$ begin raise exception 'Transactions cannot be changed'; end $$;
create trigger transactions_no_update before update on public.transactions
  for each row execute function public.transactions_immutable();

create table public.pack_openings (
  id uuid primary key,
  player_id uuid not null references public.profiles (id) on delete cascade,
  pack_id text not null references public.pack_types (id),
  idempotency_key text not null,
  period_key text,                 -- set for free packs: one per UTC day
  cost_currency text,
  cost int,
  rewards jsonb not null,
  created_at timestamptz not null default now(),
  unique (player_id, idempotency_key),
  unique (player_id, pack_id, period_key)
);
create index pack_openings_player_idx on public.pack_openings (player_id, created_at desc);

create table public.mission_progress (
  player_id uuid not null references public.profiles (id) on delete cascade,
  mission_id text not null references public.mission_defs (id),
  period_key text not null,        -- UTC day, UTC week start, or 'once'
  progress int not null default 0 check (progress >= 0),
  claimed_at timestamptz,
  primary key (player_id, mission_id, period_key)
);

create table public.player_cosmetics (
  player_id uuid not null references public.profiles (id) on delete cascade,
  cosmetic_id text not null references public.cosmetics (id),
  acquired_at timestamptz not null default now(),
  source text not null,
  primary key (player_id, cosmetic_id)
);
alter table public.profiles add column equipped_skin text references public.cosmetics (id) on delete set null;

-- ---------------------------------------------------------------- access
alter table public.rarity_values enable row level security;
alter table public.pack_types enable row level security;
alter table public.cosmetics enable row level security;
alter table public.mission_defs enable row level security;
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;
alter table public.pack_openings enable row level security;
alter table public.mission_progress enable row level security;
alter table public.player_cosmetics enable row level security;

revoke all on public.rarity_values, public.pack_types, public.cosmetics, public.mission_defs, public.wallets,
  public.transactions, public.pack_openings, public.mission_progress, public.player_cosmetics from anon, authenticated;
grant select on public.rarity_values, public.pack_types, public.cosmetics, public.mission_defs to anon, authenticated;
grant select on public.transactions, public.pack_openings, public.player_cosmetics to authenticated;  -- wallets and progress: RPC only
grant all on public.rarity_values, public.pack_types, public.cosmetics, public.mission_defs, public.wallets, public.transactions,
  public.pack_openings, public.mission_progress, public.player_cosmetics to service_role;

create policy "catalog is public" on public.rarity_values for select using (true);
create policy "catalog is public" on public.pack_types for select using (true);
create policy "catalog is public" on public.cosmetics for select using (true);
create policy "catalog is public" on public.mission_defs for select using (true);
create policy "read own transactions" on public.transactions for select to authenticated using (player_id = (select auth.uid()));
create policy "read own openings" on public.pack_openings for select to authenticated using (player_id = (select auth.uid()));
create policy "read own cosmetics" on public.player_cosmetics for select to authenticated using (player_id = (select auth.uid()));

-- ---------------------------------------------------------------- internal helpers (not callable by clients)
create function public._record(p_uid uuid, p_type text, p_asset text, p_amount bigint, p_after bigint,
  p_ref_type text, p_ref_id text, p_key text) returns void
language sql security definer set search_path = '' as $$
  insert into public.transactions (player_id, type, asset, amount, balance_after, ref_type, ref_id, idempotency_key)
  values (p_uid, p_type, p_asset, p_amount, p_after, p_ref_type, p_ref_id, p_key)
$$;

-- Creates the wallet on first use (with the welcome bonus) and locks it: every economy operation starts here.
create function public._wallet(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.wallets (player_id) values (p_uid) on conflict do nothing;
  if found then perform public._grant(p_uid, 'gold', 500, 'welcome_bonus', 'welcome', null, 'welcome'); end if;
  perform 1 from public.wallets where player_id = p_uid for update;
end $$;

create function public._grant(p_uid uuid, p_asset text, p_amount bigint, p_type text,
  p_ref_type text, p_ref_id text, p_key text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare w public.wallets; bal bigint;
begin
  if p_asset not in ('gold','gems','fragments') then raise exception 'Unknown currency'; end if;
  select * into w from public.wallets where player_id = p_uid for update;
  if not found then raise exception 'No wallet'; end if;
  bal := case p_asset when 'gold' then w.gold when 'gems' then w.gems else w.fragments end;
  if bal + p_amount < 0 then
    raise exception 'Not enough %', case p_asset when 'gold' then 'Gold' when 'gems' then 'Gems' else 'fragments' end;
  end if;
  update public.wallets set
    gold = gold + case when p_asset = 'gold' then p_amount else 0 end,
    gems = gems + case when p_asset = 'gems' then p_amount else 0 end,
    fragments = fragments + case when p_asset = 'fragments' then p_amount else 0 end,
    updated_at = now()
  where player_id = p_uid;
  perform public._record(p_uid, p_type, p_asset, p_amount, bal + p_amount, p_ref_type, p_ref_id, p_key);
  return bal + p_amount;
end $$;

create function public._balances(p_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('gold', gold, 'gems', gems, 'fragments', fragments) from public.wallets where player_id = p_uid
$$;

create function public._period(p_kind text) returns text
language sql stable set search_path = '' as $$
  select case p_kind
    when 'daily' then to_char(now() at time zone 'utc', 'YYYY-MM-DD')
    when 'weekly' then to_char(date_trunc('week', now() at time zone 'utc'), 'YYYY-MM-DD')
    else 'once' end
$$;

-- Adds progress to every active mission that counts this metric. Progress stops at the target.
create function public._event(p_uid uuid, p_metric text, p_n int) returns void
language sql security definer set search_path = '' as $$
  insert into public.mission_progress as mp (player_id, mission_id, period_key, progress)
  select p_uid, d.id, public._period(d.kind), least(p_n, d.target) from public.mission_defs d where d.metric = p_metric and d.active
  on conflict (player_id, mission_id, period_key) do update
    set progress = least(mp.progress + p_n, (select t.target from public.mission_defs t where t.id = mp.mission_id))
    where mp.claimed_at is null
$$;

-- Unrounded weights of the rarities that currently have at least one piece.
create function public._pack_weights(p_pack text) returns table (rarity text, ord int, wt numeric)
language sql stable security definer set search_path = '' as $$
  select r.rarity, r.ord, e.value::numeric
  from public.pack_types t
  cross join lateral jsonb_each_text(t.weights) e
  join public.rarity_values r on r.rarity = e.key
  where t.id = p_pack and e.value::numeric > 0
    and exists (select 1 from public.pieces p where p.rarity = r.rarity)
$$;

-- ---------------------------------------------------------------- client-facing functions
create function public.pack_odds(p_pack text) returns table (rarity text, pct numeric)
language sql stable security definer set search_path = '' as $$
  select w.rarity, round(100 * w.wt / sum(w.wt) over (), 2) from public._pack_weights(p_pack) w order by w.ord
$$;

create function public.my_wallet() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in required'; end if;
  perform public._wallet(uid);
  return public._balances(uid);
end $$;

create function public.open_pack(p_pack text, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); t public.pack_types; o public.pack_openings; v_id uuid := gen_random_uuid();
  period text; total numeric; roll numeric; v_rar text; v_piece text; frag int; i int;
  v_rewards jsonb := '[]'::jsonb; unlocked int := 0;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_key is null or char_length(p_key) not between 8 and 80 then raise exception 'A request key is required'; end if;
  perform public._wallet(uid);
  -- A repeated request returns the stored result and grants nothing.
  select * into o from public.pack_openings where player_id = uid and idempotency_key = p_key;
  if found then
    return jsonb_build_object('openingId', o.id, 'pack', o.pack_id, 'rewards', o.rewards, 'replayed', true, 'wallet', public._balances(uid));
  end if;
  select * into t from public.pack_types where id = p_pack and active;
  if not found then raise exception 'Unknown pack'; end if;
  select sum(wt) into total from public._pack_weights(t.id);
  if total is null then raise exception 'This pack has no rewards'; end if;
  if t.tier = 'free' then
    period := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
    if exists (select 1 from public.pack_openings where player_id = uid and pack_id = t.id and period_key = period) then
      raise exception 'You already opened today''s free pack';
    end if;
  end if;
  insert into public.pack_openings (id, player_id, pack_id, idempotency_key, period_key, cost_currency, cost, rewards)
    values (v_id, uid, t.id, p_key, period, t.price_currency, t.price, '[]'::jsonb);
  if t.price is not null then
    perform public._grant(uid, t.price_currency, -t.price, 'pack_purchase', 'pack_opening', v_id::text, 'pack:' || v_id || ':cost');
  end if;
  for i in 1..t.cards loop
    roll := random() * total;
    select w.rarity into v_rar from (select x.rarity, sum(x.wt) over (order by x.ord) cum from public._pack_weights(t.id) x) w
      where w.cum > roll order by w.cum limit 1;
    select p.id into v_piece from public.pieces p where p.rarity = v_rar order by random() limit 1;
    insert into public.player_pieces (player_id, piece_id, quantity, acquisition_source) values (uid, v_piece, 1, 'pack')
      on conflict (player_id, piece_id) do nothing;
    if found then
      perform public._record(uid, 'pack_reward', 'piece', 1, null, 'piece', v_piece, 'pack:' || v_id || ':' || i);
      unlocked := unlocked + 1;
      v_rewards := v_rewards || jsonb_build_object('piece', v_piece, 'rarity', v_rar, 'duplicate', false);
    else
      select dupe_fragments into frag from public.rarity_values where rarity = v_rar;
      perform public._grant(uid, 'fragments', frag, 'duplicate_conversion', 'piece', v_piece, 'pack:' || v_id || ':' || i);
      v_rewards := v_rewards || jsonb_build_object('piece', v_piece, 'rarity', v_rar, 'duplicate', true, 'fragments', frag);
    end if;
  end loop;
  update public.pack_openings set rewards = v_rewards where id = v_id;
  perform public._event(uid, 'open_pack', 1);
  if unlocked > 0 then perform public._event(uid, 'unlock_piece', unlocked); end if;
  return jsonb_build_object('openingId', v_id, 'pack', t.id, 'rewards', v_rewards, 'replayed', false, 'wallet', public._balances(uid));
end $$;

create function public.craft_piece(p_piece text, p_currency text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pc public.pieces; rv public.rarity_values; cost int;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_currency not in ('fragments', 'gold') then raise exception 'Pay with fragments or Gold'; end if;
  perform public._wallet(uid);
  select * into pc from public.pieces where id = p_piece;
  if not found then raise exception 'Unknown piece'; end if;
  if exists (select 1 from public.player_pieces where player_id = uid and piece_id = pc.id) then raise exception 'You already own this piece'; end if;
  select * into rv from public.rarity_values where rarity = pc.rarity;
  cost := case p_currency when 'fragments' then rv.craft_fragments else rv.craft_gold end;
  perform public._grant(uid, p_currency, -cost, 'craft', 'piece', pc.id, 'craft:' || pc.id);
  insert into public.player_pieces (player_id, piece_id, quantity, acquisition_source) values (uid, pc.id, 1, 'craft');
  perform public._record(uid, 'craft', 'piece', 1, null, 'piece', pc.id, 'craft:' || pc.id || ':item');
  perform public._event(uid, 'craft_piece', 1);
  perform public._event(uid, 'unlock_piece', 1);
  return jsonb_build_object('piece', pc.id, 'wallet', public._balances(uid));
end $$;

create function public.my_missions() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in required'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'metric', d.metric, 'title', d.title, 'target', d.target,
      'progress', coalesce(m.progress, 0), 'claimed', m.claimed_at is not null,
      'gold', d.reward_gold, 'gems', d.reward_gems, 'fragments', d.reward_fragments)
      order by array_position(array['daily','weekly','achievement'], d.kind), d.sort)
    from public.mission_defs d
    left join public.mission_progress m on m.player_id = uid and m.mission_id = d.id and m.period_key = public._period(d.kind)
    where d.active), '[]'::jsonb);
end $$;

create function public.claim_mission(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); d public.mission_defs; per text; k text;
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
  return jsonb_build_object('mission', d.id, 'wallet', public._balances(uid));
end $$;

create function public.buy_cosmetic(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cosmetics;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  perform public._wallet(uid);
  select * into c from public.cosmetics where id = p_id and active;
  if not found then raise exception 'Unknown cosmetic'; end if;
  if exists (select 1 from public.player_cosmetics where player_id = uid and cosmetic_id = c.id) then raise exception 'You already own this cosmetic'; end if;
  perform public._grant(uid, c.price_currency, -c.price, 'cosmetic_purchase', 'cosmetic', c.id, 'cosmetic:' || c.id);
  insert into public.player_cosmetics (player_id, cosmetic_id, source) values (uid, c.id, 'shop');
  perform public._record(uid, 'cosmetic_purchase', 'cosmetic', 1, null, 'cosmetic', c.id, 'cosmetic:' || c.id || ':item');
  return jsonb_build_object('cosmetic', c.id, 'wallet', public._balances(uid));
end $$;

-- Null removes the skin. Cosmetics change colours only; nothing in the game rules reads them.
create function public.equip_cosmetic(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_id is not null and not exists (select 1 from public.player_cosmetics where player_id = uid and cosmetic_id = p_id) then
    raise exception 'You do not own this cosmetic';
  end if;
  update public.profiles set equipped_skin = p_id where id = uid;
end $$;

-- ---------------------------------------------------------------- match rewards (server only)
-- Called by the multiplayer server after a match finishes. Idempotent per player and match.
-- No reward for friend rooms (win-trading) or for matches under 6 plies; at most 10 rewarded matches a day.
create function public.award_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; r record; plies int; gold int; today int; v_key text := 'match:' || p_match;
begin
  select * into m from public.matches where id = p_match;
  if not found or m.status <> 'finished' or m.mode = 'friend' then return; end if;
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

revoke execute on function public._record, public._wallet, public._grant, public._balances, public._period,
  public._event, public._pack_weights, public.award_match, public.transactions_immutable from public, anon, authenticated;
revoke execute on function public.pack_odds, public.my_wallet, public.open_pack, public.craft_piece, public.my_missions,
  public.claim_mission, public.buy_cosmetic, public.equip_cosmetic from public, anon;
grant execute on function public.pack_odds, public.my_wallet, public.open_pack, public.craft_piece, public.my_missions,
  public.claim_mission, public.buy_cosmetic, public.equip_cosmetic to authenticated;
grant execute on function public.award_match to service_role;
