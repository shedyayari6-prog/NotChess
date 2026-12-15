-- Make the level-30 Elite reward grant the visual-only Golden King skin.
alter table public.notpawn_pass_rewards
  add column cosmetic_id text references public.cosmetics (id);

alter table public.notpawn_pass_rewards
  drop constraint notpawn_pass_rewards_reward_type_check,
  drop constraint notpawn_pass_rewards_check;

alter table public.notpawn_pass_rewards
  add constraint notpawn_pass_rewards_reward_type_check
    check (reward_type in ('gold', 'gems', 'fragments', 'collectible', 'cosmetic')),
  add constraint notpawn_pass_rewards_shape_check
    check (
      (reward_type in ('gold', 'gems', 'fragments')
        and amount is not null and reward_id is null and cosmetic_id is null)
      or (reward_type = 'collectible'
        and amount is null and reward_id is not null and cosmetic_id is null)
      or (reward_type = 'cosmetic'
        and amount is null and reward_id is null and cosmetic_id is not null)
    );

insert into public.cosmetics
  (id, name, description, rarity, price_currency, price, palette, sort, active,
   target_piece, image_url, unlock_method)
values
  ('goldenking', 'Golden King', 'Golden visual skin for the King.',
   'legendary', 'gems', 1, null, 100, true, 'k',
   'https://jyxgzubxblnzvhzfbtil.supabase.co/storage/v1/object/public/skins/goldenking.png',
   'pass')
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  rarity = excluded.rarity,
  palette = excluded.palette,
  active = excluded.active,
  target_piece = excluded.target_piece,
  image_url = excluded.image_url,
  unlock_method = excluded.unlock_method;

update public.notpawn_pass_rewards
set reward_type = 'cosmetic',
    amount = null,
    reward_id = null,
    cosmetic_id = 'goldenking',
    name = 'Golden King',
    description = 'The ultimate Elite reward: a golden visual skin for your King.',
    artwork_url = 'https://jyxgzubxblnzvhzfbtil.supabase.co/storage/v1/object/public/skins/goldenking.png'
where season_id = 'notpawn_s1' and level = 30 and track = 'elite';

-- Players who already claimed the previous level-30 reward also receive the skin.
insert into public.player_cosmetics (player_id, cosmetic_id, source)
select c.player_id, 'goldenking', 'notpawn_pass:' || c.season_id
from public.notpawn_pass_claims c
where c.season_id = 'notpawn_s1' and c.level = 30 and c.track = 'elite'
on conflict (player_id, cosmetic_id) do nothing;

create or replace function public._notpawn_reward(p_uid uuid, p_season text, p_level int, p_track text) returns jsonb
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
      'amount', r.amount, 'rewardId', coalesce(r.cosmetic_id, r.reward_id), 'replayed', true);
  end if;
  insert into public.notpawn_pass_claims (player_id, season_id, level, track)
    values (p_uid, s.id, p_level, p_track);
  if r.reward_type in ('gold', 'gems', 'fragments') then
    perform public._wallet(p_uid);
    perform public._grant(p_uid, r.reward_type, r.amount, 'season_reward', 'notpawn_pass',
      s.id || ':' || p_level || ':' || p_track, 'notpawn_pass:' || s.id || ':' || p_level || ':' || p_track);
  elsif r.reward_type = 'collectible' then
    insert into public.player_arcane_collectibles (player_id, collectible_id, source)
      values (p_uid, r.reward_id, 'notpawn_pass:' || s.id)
      on conflict (player_id, collectible_id) do nothing;
  else
    insert into public.player_cosmetics (player_id, cosmetic_id, source)
      values (p_uid, r.cosmetic_id, 'notpawn_pass:' || s.id)
      on conflict (player_id, cosmetic_id) do nothing;
  end if;
  return jsonb_build_object('level', p_level, 'track', p_track, 'name', r.name, 'type', r.reward_type,
    'amount', r.amount, 'rewardId', coalesce(r.cosmetic_id, r.reward_id), 'replayed', false);
end $$;

create or replace function public._notpawn_pass_data(p_uid uuid, p_season text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'season', jsonb_build_object(
      'id', s.id, 'name', s.name, 'startsAt', s.starts_at, 'endsAt', s.ends_at,
      'levelCount', s.level_count, 'xpPerLevel', s.xp_per_level, 'elitePrice', s.elite_price,
      'bannerUrl', s.banner_url, 'passTitle', s.pass_title, 'tagline', s.tagline, 'theme', s.theme
    ),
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
          select jsonb_build_object(
            'id', s.id || ':' || r.level || ':free', 'level', r.level, 'track', r.track,
            'type', r.reward_type, 'amount', r.amount, 'rewardId', coalesce(r.cosmetic_id, r.reward_id),
            'artworkUrl', r.artwork_url, 'name', r.name, 'description', r.description,
            'claimed', exists (select 1 from public.notpawn_pass_claims c where c.player_id = p_uid
              and c.season_id = r.season_id and c.level = r.level and c.track = r.track),
            'available', r.level <= least(s.level_count, (coalesce(p.xp_total, 0) / s.xp_per_level) + 1)
          )
          from public.notpawn_pass_rewards r
          where r.season_id = s.id and r.level = lv.level and r.track = 'free'
        ),
        'elite', (
          select jsonb_build_object(
            'id', s.id || ':' || r.level || ':elite', 'level', r.level, 'track', r.track,
            'type', r.reward_type, 'amount', r.amount, 'rewardId', coalesce(r.cosmetic_id, r.reward_id),
            'artworkUrl', r.artwork_url, 'name', r.name, 'description', r.description,
            'claimed', exists (select 1 from public.notpawn_pass_claims c where c.player_id = p_uid
              and c.season_id = r.season_id and c.level = r.level and c.track = r.track),
            'available', r.level <= least(s.level_count, (coalesce(p.xp_total, 0) / s.xp_per_level) + 1)
              and p.elite_unlocked_at is not null
          )
          from public.notpawn_pass_rewards r
          where r.season_id = s.id and r.level = lv.level and r.track = 'elite'
        )
      ) order by lv.level)
      from generate_series(1, s.level_count) as lv(level)
    ), '[]'::jsonb)
  )
  from public.notpawn_pass_seasons s
  left join public.notpawn_pass_progress p on p.player_id = p_uid and p.season_id = s.id
  where s.id = p_season
$$;

revoke execute on function public._notpawn_reward(uuid,text,int,text),
  public._notpawn_pass_data(uuid,text) from public, anon, authenticated;
