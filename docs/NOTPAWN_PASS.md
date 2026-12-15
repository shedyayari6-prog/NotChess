# NotPawn Pass season configuration

The pass screen reads its live season, Elite price, banner, theme, and reward cards from
Supabase. Configure seasons in the Supabase SQL Editor (or another trusted admin connection).
The client has read-only access to the season/reward catalog; XP, Elite ownership, and claims
remain server-controlled.

Apply migrations through `20261223000000_notpawn_golden_king.sql` before using the current
season's Golden King final reward. Each season must have a unique ID and a non-overlapping date range. Players get a
progress row when their profile is created or when they first load the pass. Old season XP,
Elite purchases, and unclaimed earned rewards remain attached to that season.

## Theme and price

`notpawn_pass_seasons` contains `pass_title`, `name`, `tagline`, `banner_url`, `elite_price`,
and `theme`. The theme JSON configures colors and short labels:

```sql
update public.notpawn_pass_seasons
set name = 'Season Two: Frostbound Gambit',
    pass_title = 'NotPawn Pass',
    tagline = 'A winter tournament begins.',
    banner_url = 'https://YOUR_SUPABASE_PROJECT.supabase.co/storage/v1/object/public/pass-assets/frost-banner.webp',
    elite_price = 700,
    theme = '{
      "background":"#102030",
      "surface":"#203040",
      "accent":"#40d9ff",
      "secondary":"#315eaa",
      "text":"#f0f8ff",
      "free":"#d6ecff",
      "elite":"#8ff5ff",
      "headerLabel":"Winter season",
      "eliteLabel":"Frost",
      "freeLabel":"Free",
      "finalLabel":"Ice Crown",
      "emblem":"❄",
      "claimLabel":"Claim",
      "claimAllLabel":"Claim All Available",
      "claimedLabel":"Claimed",
      "availableLabel":"Available",
      "lockedLabel":"Locked",
      "lockedLevelText":"Reach level {level}",
      "lockedEliteText":"Unlock {elite} Pass",
      "expiredEliteText":"{elite} was not unlocked this season"
    }'::jsonb
where id = 'notpawn_s1';
```

Colors must be six-digit hex values. Upload banner and reward artwork to Supabase Storage,
then set their public asset URLs in `banner_url` and `notpawn_pass_rewards.artwork_url`.
Theme data changes colors, artwork, emblem, and labels while retaining the responsive pass
layout and behavior.

## Add a season and its rewards

Create a new season only after the previous season has ended. Reward levels must fit within
`level_count`; define exactly one reward per level and track. Currency rewards use `gold`,
`gems`, or `fragments`; collectibles must reference an existing
`arcane_collectibles.id`. Cosmetic rewards use `reward_type = 'cosmetic'` and reference an
existing `cosmetics.id` through `cosmetic_id`; claiming one adds it to `player_cosmetics`
using the server-side reward function.

The Golden King migration configures `notpawn_s1` level 30 Elite to grant the `goldenking`
King skin. Its artwork URL uses the public `skins/goldenking.png` object URL, so the Storage
bucket must be public for the pass card and piece artwork to load.

```sql
insert into public.notpawn_pass_seasons
  (id, name, starts_at, ends_at, level_count, xp_per_level, elite_price,
   pass_title, tagline, banner_url, theme)
values
  ('notpawn_s2', 'Season Two: Frostbound Gambit',
   '2027-01-14T00:00:00Z', '2027-02-13T00:00:00Z',
   30, 100, 700, 'NotPawn Pass', 'A winter tournament begins.',
   'https://YOUR_SUPABASE_PROJECT.supabase.co/storage/v1/object/public/pass-assets/frost-banner.webp',
   '{"background":"#102030","surface":"#203040","accent":"#40d9ff",
     "secondary":"#315eaa","text":"#f0f8ff","free":"#d6ecff","elite":"#8ff5ff",
     "headerLabel":"Winter season","eliteLabel":"Frost","freeLabel":"Free",
     "finalLabel":"Ice Crown","emblem":"❄","claimLabel":"Claim",
     "claimAllLabel":"Claim All Available","claimedLabel":"Claimed",
     "availableLabel":"Available","lockedLabel":"Locked",
     "lockedLevelText":"Reach level {level}","lockedEliteText":"Unlock {elite} Pass",
     "expiredEliteText":"{elite} was not unlocked this season"}');

insert into public.notpawn_pass_rewards
  (season_id, level, track, reward_type, amount, reward_id, artwork_url, name, description)
values
  ('notpawn_s2', 1, 'free', 'gold', 100, null, null, '100 Gold', 'A modest opening purse.'),
  ('notpawn_s2', 1, 'elite', 'fragments', 250, null, null, '250 Fragments', 'An Elite reward bundle.');
```

Repeat the reward insert for each level on both tracks. You can also edit existing reward
rows before they are claimed. Do not change the identity or value of a reward after players
have claimed it.

## XP configuration

Match XP is awarded from completed, non-friend matches by the multiplayer server. Daily,
weekly, and achievement mission claims grant configured amounts in the pass migration's
`claim_mission` function. XP caps at the season's configured total requirement.
Event XP values are stored in `notpawn_pass_event_defs`; only trusted server-side code can
call the event-award RPC. Do not expose service-role credentials to the browser.
