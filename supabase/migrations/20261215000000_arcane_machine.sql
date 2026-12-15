alter table public.transactions drop constraint transactions_type_check;
alter table public.transactions add constraint transactions_type_check
  check (type in ('welcome_bonus','match_reward','mission_reward','pack_purchase','pack_reward','duplicate_conversion',
    'craft','cosmetic_purchase','season_reward','tournament_reward','arcane_spin','arcane_reward','arcane_duplicate'));
alter table public.transactions drop constraint transactions_asset_check;
alter table public.transactions add constraint transactions_asset_check
  check (asset in ('gold','gems','fragments','piece','cosmetic','collectible'));

create table public.arcane_machine_options (
  id text primary key,
  name text not null,
  description text not null,
  price_currency text check (price_currency in ('fragments','gems')),
  price int not null check (price >= 0),
  daily_limit int check (daily_limit > 0),
  sort int not null default 0,
  active boolean not null default true,
  check ((price = 0 and price_currency is null) or (price > 0 and price_currency is not null))
);
insert into public.arcane_machine_options (id, name, description, price_currency, price, daily_limit, sort) values
  ('daily_free', 'Daily Free Spin', 'One free reward every UTC day.', null, 0, 1, 1),
  ('fragments', 'Normal Spin', 'A balanced spin paid with collectible fragments.', 'fragments', 1000, null, 2),
  ('premium', 'Premium Spin', 'A premium spin paid with gems.', 'gems', 50, null, 3),
  ('special', 'Special Spin', 'A high-stakes spin paid with gems.', 'gems', 100, null, 4);

create table public.arcane_collectibles (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('board_skin','profile_cosmetic','visual_effect')),
  rarity text not null references public.rarity_values (rarity),
  description text not null
);
insert into public.arcane_collectibles (id, name, kind, rarity, description) values
  ('arcane_crest', 'Arcane Crest', 'profile_cosmetic', 'common', 'A sigil for a player who has entered the Arcane Machine.'),
  ('royal_board', 'Royal Amethyst Board', 'board_skin', 'uncommon', 'A board veined with royal amethyst.'),
  ('violet_sparks', 'Violet Sparks', 'visual_effect', 'rare', 'A trail of bright violet motes.'),
  ('gilded_frame', 'Gilded Profile Frame', 'profile_cosmetic', 'epic', 'A gold-edged frame for a master of the arcane.'),
  ('void_board', 'Void Dimension Board', 'board_skin', 'legendary', 'A board cut from the edge of the void.'),
  ('crown_burst', 'Crown Burst', 'visual_effect', 'legendary', 'A radiant golden burst crowned in violet.');

create table public.player_arcane_collectibles (
  player_id uuid not null references public.profiles (id) on delete cascade,
  collectible_id text not null references public.arcane_collectibles (id),
  acquired_at timestamptz not null default now(),
  source text not null,
  primary key (player_id, collectible_id)
);

create table public.arcane_prizes (
  id text primary key,
  kind text not null check (kind in ('piece','cosmetic','collectible','fragments','gems')),
  rarity text not null references public.rarity_values (rarity),
  name text not null,
  description text not null,
  reward_id text,
  amount int,
  artwork_url text,
  weight int not null check (weight > 0),
  active boolean not null default true,
  check (
    (kind in ('piece','cosmetic','collectible') and reward_id is not null and amount is null)
    or (kind in ('fragments','gems') and reward_id is null and amount > 0)
  )
);

with eligible as (
  select 'piece:' || p.id id, 'piece' kind, p.rarity, p.name, p.description, p.id reward_id,
    null::int amount, p.artwork_url
  from public.pieces p where p.is_special
  union all
  select 'cosmetic:' || c.id, 'cosmetic', c.rarity, c.name, c.description, c.id, null::int, null::text
  from public.cosmetics c where c.active
  union all
  select 'collectible:' || c.id, 'collectible', c.rarity, c.name, c.description, c.id, null::int, null::text
  from public.arcane_collectibles c
  union all
  select 'currency:' || v.kind || ':' || v.amount, v.kind, v.rarity, v.name, v.description, null::text, v.amount, null::text
  from (values
    ('fragments', 'common', 10, '10 Fragments', 'A small bundle of fragments.'),
    ('fragments', 'common', 25, '25 Fragments', 'A bundle of fragments.'),
    ('fragments', 'uncommon', 50, '50 Fragments', 'A generous bundle of fragments.'),
    ('gems', 'rare', 5, '5 Gems', 'A handful of shimmering gems.'),
    ('gems', 'epic', 10, '10 Gems', 'A bright cache of gems.')
  ) v(kind, rarity, amount, name, description)
), rarity_bases as (
  select * from (values ('common',500000),('uncommon',0),('rare',300000),('epic',150000),('legendary',50000)) b(rarity, base_weight)
), weighted as (
  select e.*, b.base_weight, count(*) over (partition by e.rarity) prize_count,
    row_number() over (partition by e.rarity order by e.id) prize_number
  from eligible e join rarity_bases b on b.rarity = e.rarity
  where b.base_weight > 0
)
insert into public.arcane_prizes (id, kind, rarity, name, description, reward_id, amount, artwork_url, weight)
select id, kind, rarity, name, description, reward_id, amount, artwork_url,
  (base_weight / prize_count) + case when prize_number <= mod(base_weight, prize_count) then 1 else 0 end
from weighted;

create table public.arcane_spins (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  option_id text not null references public.arcane_machine_options (id),
  idempotency_key text not null,
  period_key text,
  reward jsonb not null,
  claimed_reward jsonb,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (player_id, idempotency_key)
);
create index arcane_spins_player_idx on public.arcane_spins (player_id, created_at desc);
create index arcane_spins_period_idx on public.arcane_spins (player_id, option_id, period_key);

alter table public.arcane_machine_options enable row level security;
alter table public.arcane_collectibles enable row level security;
alter table public.player_arcane_collectibles enable row level security;
alter table public.arcane_prizes enable row level security;
alter table public.arcane_spins enable row level security;

revoke all on public.arcane_machine_options, public.arcane_collectibles, public.player_arcane_collectibles,
  public.arcane_prizes, public.arcane_spins from anon, authenticated;
grant select on public.arcane_machine_options, public.arcane_collectibles, public.arcane_prizes to anon, authenticated;
grant select on public.player_arcane_collectibles, public.arcane_spins to authenticated;
grant all on public.arcane_machine_options, public.arcane_collectibles, public.player_arcane_collectibles,
  public.arcane_prizes, public.arcane_spins to service_role;

create policy "arcane catalog is public" on public.arcane_machine_options for select using (true);
create policy "arcane catalog is public" on public.arcane_collectibles for select using (true);
create policy "arcane catalog is public" on public.arcane_prizes for select using (true);
create policy "read own arcane collectibles" on public.player_arcane_collectibles for select to authenticated
  using (player_id = (select auth.uid()));
create policy "read own arcane spins" on public.arcane_spins for select to authenticated
  using (player_id = (select auth.uid()));

create function public.arcane_daily_uses() returns table (option_id text, uses bigint)
language sql stable security definer set search_path = '' as $$
  select s.option_id, count(*)
  from public.arcane_spins s
  where s.player_id = auth.uid()
    and s.period_key = to_char(now() at time zone 'utc', 'YYYY-MM-DD')
  group by s.option_id
$$;

create function public.spin_arcane_machine(p_option text, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); opt public.arcane_machine_options; prior public.arcane_spins;
  prize public.arcane_prizes; spin_id uuid := pg_catalog.gen_random_uuid();
  period text; total numeric; roll numeric; bytes bytea; result jsonb;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_key is null or char_length(p_key) not between 8 and 80 then raise exception 'A request key is required'; end if;
  perform public._wallet(uid);
  select * into prior from public.arcane_spins where player_id = uid and idempotency_key = p_key;
  if found then
    return jsonb_build_object('spinId', prior.id, 'option', prior.option_id, 'reward', prior.reward,
      'claimed', prior.claimed_at is not null, 'replayed', true, 'wallet', public._balances(uid));
  end if;
  select * into opt from public.arcane_machine_options where id = p_option and active;
  if not found then raise exception 'Unknown machine spin'; end if;
  if opt.daily_limit is not null then
    period := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
    if (select count(*) from public.arcane_spins s where s.player_id = uid and s.option_id = opt.id and s.period_key = period) >= opt.daily_limit then
      raise exception 'Daily spin limit reached';
    end if;
  end if;
  select sum(weight) into total from public.arcane_prizes where active;
  if total is null or total <= 0 then raise exception 'The machine has no prizes'; end if;
  bytes := pg_catalog.uuid_send(pg_catalog.gen_random_uuid());
  roll := ((pg_catalog.get_byte(bytes,0)::numeric * 1099511627776)
    + (pg_catalog.get_byte(bytes,1)::numeric * 4294967296)
    + (pg_catalog.get_byte(bytes,2)::numeric * 16777216)
    + (pg_catalog.get_byte(bytes,3)::numeric * 65536)
    + (pg_catalog.get_byte(bytes,4)::numeric * 256)
    + pg_catalog.get_byte(bytes,5)::numeric) / 281474976710656 * total;
  select * into prize from (
    select p.*, sum(p.weight) over (order by p.id) cumulative
    from public.arcane_prizes p where p.active
  ) weighted where weighted.cumulative > roll order by weighted.cumulative limit 1;
  if not found then raise exception 'The machine could not select a prize'; end if;
  result := jsonb_build_object('id', prize.id, 'kind', prize.kind, 'rarity', prize.rarity, 'name', prize.name,
    'description', prize.description, 'rewardId', prize.reward_id, 'amount', prize.amount, 'artworkUrl', prize.artwork_url);
  insert into public.arcane_spins (id, player_id, option_id, idempotency_key, period_key, reward)
    values (spin_id, uid, opt.id, p_key, period, result);
  if opt.price > 0 then
    perform public._grant(uid, opt.price_currency, -opt.price, 'arcane_spin', 'arcane_spin', spin_id::text, 'arcane:' || spin_id || ':cost');
  end if;
  return jsonb_build_object('spinId', spin_id, 'option', opt.id, 'reward', result,
    'claimed', false, 'replayed', false, 'wallet', public._balances(uid));
end $$;

create function public.claim_arcane_reward(p_spin uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); spin public.arcane_spins; prize public.arcane_prizes;
  v_reward jsonb; dup int; wallet jsonb;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if not exists (select 1 from public.arcane_spins where id = p_spin and player_id = uid) then raise exception 'Spin not found'; end if;
  perform public._wallet(uid);
  select * into spin from public.arcane_spins where id = p_spin and player_id = uid for update;
  if spin.claimed_at is not null then
    return jsonb_build_object('spinId', spin.id, 'reward', spin.claimed_reward, 'replayed', true, 'wallet', public._balances(uid));
  end if;
  select * into prize from public.arcane_prizes where id = spin.reward->>'id';
  if not found then raise exception 'The selected prize is no longer available'; end if;
  v_reward := spin.reward;
  if prize.kind = 'piece' then
    if exists (select 1 from public.player_pieces where player_id = uid and piece_id = prize.reward_id) then
      select dupe_fragments into dup from public.rarity_values where rarity = prize.rarity;
      perform public._grant(uid, 'fragments', dup, 'arcane_duplicate', 'piece', prize.reward_id, 'arcane:' || spin.id || ':reward');
      v_reward := v_reward || jsonb_build_object('duplicate', true, 'compensation', dup, 'compensationCurrency', 'fragments');
    else
      insert into public.player_pieces (player_id, piece_id, quantity, acquisition_source)
        values (uid, prize.reward_id, 1, 'arcane_machine');
      perform public._record(uid, 'arcane_reward', 'piece', 1, null, 'piece', prize.reward_id, 'arcane:' || spin.id || ':reward');
      v_reward := v_reward || jsonb_build_object('duplicate', false);
      perform public._event(uid, 'unlock_piece', 1);
    end if;
  elsif prize.kind = 'cosmetic' then
    if exists (select 1 from public.player_cosmetics where player_id = uid and cosmetic_id = prize.reward_id) then
      select dupe_fragments into dup from public.rarity_values where rarity = prize.rarity;
      perform public._grant(uid, 'fragments', dup, 'arcane_duplicate', 'cosmetic', prize.reward_id, 'arcane:' || spin.id || ':reward');
      v_reward := v_reward || jsonb_build_object('duplicate', true, 'compensation', dup, 'compensationCurrency', 'fragments');
    else
      insert into public.player_cosmetics (player_id, cosmetic_id, source) values (uid, prize.reward_id, 'arcane_machine');
      perform public._record(uid, 'arcane_reward', 'cosmetic', 1, null, 'cosmetic', prize.reward_id, 'arcane:' || spin.id || ':reward');
      v_reward := v_reward || jsonb_build_object('duplicate', false);
    end if;
  elsif prize.kind = 'collectible' then
    if exists (select 1 from public.player_arcane_collectibles where player_id = uid and collectible_id = prize.reward_id) then
      select dupe_fragments into dup from public.rarity_values where rarity = prize.rarity;
      perform public._grant(uid, 'fragments', dup, 'arcane_duplicate', 'collectible', prize.reward_id, 'arcane:' || spin.id || ':reward');
      v_reward := v_reward || jsonb_build_object('duplicate', true, 'compensation', dup, 'compensationCurrency', 'fragments');
    else
      insert into public.player_arcane_collectibles (player_id, collectible_id, source)
        values (uid, prize.reward_id, 'arcane_machine');
      perform public._record(uid, 'arcane_reward', 'collectible', 1, null, 'collectible', prize.reward_id, 'arcane:' || spin.id || ':reward');
      v_reward := v_reward || jsonb_build_object('duplicate', false);
    end if;
  else
    perform public._grant(uid, prize.kind, prize.amount, 'arcane_reward', 'arcane_spin', spin.id::text, 'arcane:' || spin.id || ':reward');
    v_reward := v_reward || jsonb_build_object('duplicate', false);
  end if;
  update public.arcane_spins set claimed_reward = v_reward, claimed_at = now() where id = spin.id;
  wallet := public._balances(uid);
  return jsonb_build_object('spinId', spin.id, 'reward', v_reward, 'replayed', false, 'wallet', wallet);
end $$;

revoke all on function public.arcane_daily_uses() from public, anon;
revoke all on function public.spin_arcane_machine(text, text) from public, anon;
revoke all on function public.claim_arcane_reward(uuid) from public, anon;
grant execute on function public.arcane_daily_uses() to authenticated;
grant execute on function public.spin_arcane_machine(text, text) to authenticated;
grant execute on function public.claim_arcane_reward(uuid) to authenticated;
