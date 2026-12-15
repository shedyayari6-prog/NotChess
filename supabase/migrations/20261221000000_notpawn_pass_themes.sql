-- Season presentation and copy are catalog data so each pass can use a distinct theme.
-- The original pass migration may already be applied on deployed databases, so make this
-- additive before compiling the refreshed pass-data function below.
alter table public.notpawn_pass_rewards
  add column if not exists artwork_url text;

alter table public.notpawn_pass_seasons
  add column if not exists pass_title text not null default 'NotPawn Pass',
  add column if not exists tagline text not null default 'NotChess seasonal rewards',
  add column if not exists theme jsonb not null default '{
    "background":"#101014",
    "surface":"#21172f",
    "accent":"#facc15",
    "secondary":"#a855f7",
    "text":"#f8fafc",
    "free":"#cbd5e1",
    "elite":"#fde68a",
    "headerLabel":"NotChess seasonal rewards",
    "eliteLabel":"Elite",
    "finalLabel":"Final Reward",
    "emblem":"♟",
    "freeLabel":"Free",
    "claimLabel":"Claim",
    "claimAllLabel":"Claim All Available",
    "claimedLabel":"Claimed",
    "availableLabel":"Available",
    "lockedLabel":"Locked",
    "lockedLevelText":"Reach level {level}",
    "lockedEliteText":"Unlock {elite} Pass",
    "expiredEliteText":"{elite} was not unlocked this season"
  }'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'notpawn_pass_theme_valid'
      and conrelid = 'public.notpawn_pass_seasons'::regclass
  ) then
    alter table public.notpawn_pass_seasons
      add constraint notpawn_pass_theme_valid check (
        jsonb_typeof(theme) = 'object'
        and coalesce(theme->>'background', '') ~ '^#[0-9A-Fa-f]{6}$'
        and coalesce(theme->>'surface', '') ~ '^#[0-9A-Fa-f]{6}$'
        and coalesce(theme->>'accent', '') ~ '^#[0-9A-Fa-f]{6}$'
        and coalesce(theme->>'secondary', '') ~ '^#[0-9A-Fa-f]{6}$'
        and coalesce(theme->>'text', '') ~ '^#[0-9A-Fa-f]{6}$'
        and coalesce(theme->>'free', '') ~ '^#[0-9A-Fa-f]{6}$'
        and coalesce(theme->>'elite', '') ~ '^#[0-9A-Fa-f]{6}$'
      );
  end if;
end $$;

update public.notpawn_pass_seasons
set tagline = 'A new season of strategy, rewards, and royal ambition.',
    theme = theme || jsonb_build_object(
      'freeLabel', 'Free', 'claimLabel', 'Claim', 'claimAllLabel', 'Claim All Available',
      'claimedLabel', 'Claimed', 'availableLabel', 'Available', 'lockedLabel', 'Locked',
      'lockedLevelText', 'Reach level {level}', 'lockedEliteText', 'Unlock {elite} Pass',
      'expiredEliteText', '{elite} was not unlocked this season'
    )
where id = 'notpawn_s1';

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
            'type', r.reward_type, 'amount', r.amount, 'rewardId', r.reward_id,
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
            'type', r.reward_type, 'amount', r.amount, 'rewardId', r.reward_id,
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

revoke execute on function public._notpawn_pass_data(uuid,text) from public, anon, authenticated;
