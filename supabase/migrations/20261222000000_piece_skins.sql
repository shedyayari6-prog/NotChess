-- Extend existing cosmetics into target-aware visual-only skins.
alter table public.cosmetics
  add column target_piece text not null default '*',
  add column image_url text,
  add column unlock_method text not null default 'shop'
    check (unlock_method in ('shop', 'pack', 'mission', 'pass', 'event', 'grant'));

alter table public.cosmetics alter column palette drop not null;
alter table public.cosmetics drop constraint cosmetics_palette_check;
alter table public.cosmetics
  add constraint cosmetics_target_piece_check
    check (target_piece in (
      '*', 'k', 'q', 'r', 'b', 'n', 'p',
      'teleporter', 'guardian', 'bomber', 'shadowHorse', 'iceHorse',
      'dragon', 'phoenix', 'wizard', 'iceMage', 'sacreficer'
    )),
  add constraint cosmetics_appearance_check
    check (
      (palette is not null and jsonb_typeof(palette) = 'object' and palette ? 'w' and palette ? 'b')
      or image_url is not null
    ),
  add constraint cosmetics_special_art_check
    check (
      target_piece not in ('teleporter', 'guardian', 'bomber', 'shadowHorse', 'iceHorse', 'dragon', 'phoenix', 'wizard', 'iceMage', 'sacreficer')
      or image_url is not null
    );

create table public.player_equipped_skins (
  player_id uuid not null references public.profiles (id) on delete cascade,
  target_piece text not null check (target_piece in (
    '*', 'k', 'q', 'r', 'b', 'n', 'p',
    'teleporter', 'guardian', 'bomber', 'shadowHorse', 'iceHorse',
    'dragon', 'phoenix', 'wizard', 'iceMage', 'sacreficer'
  )),
  cosmetic_id text not null references public.cosmetics (id) on delete cascade,
  equipped_at timestamptz not null default now(),
  primary key (player_id, target_piece)
);

insert into public.player_equipped_skins (player_id, target_piece, cosmetic_id)
select p.id, '*', p.equipped_skin
from public.profiles p
join public.player_cosmetics pc on pc.player_id = p.id and pc.cosmetic_id = p.equipped_skin
where p.equipped_skin is not null
on conflict (player_id, target_piece) do nothing;

alter table public.player_equipped_skins enable row level security;
revoke all on public.player_equipped_skins from anon, authenticated;
grant select on public.player_equipped_skins to authenticated;
grant all on public.player_equipped_skins to service_role;
create policy "read own equipped skins" on public.player_equipped_skins
  for select to authenticated using (player_id = (select auth.uid()));

alter table public.match_players
  add column visuals jsonb not null default '{}'::jsonb;

create or replace function public.buy_cosmetic(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cosmetics;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  perform public._wallet(uid);
  select * into c from public.cosmetics where id = p_id and active;
  if not found then raise exception 'Unknown cosmetic'; end if;
  if c.unlock_method <> 'shop' then raise exception 'This cosmetic is not available in the shop'; end if;
  if exists (select 1 from public.player_cosmetics where player_id = uid and cosmetic_id = c.id) then
    raise exception 'You already own this cosmetic';
  end if;
  perform public._grant(uid, c.price_currency, -c.price, 'cosmetic_purchase', 'cosmetic', c.id, 'cosmetic:' || c.id);
  insert into public.player_cosmetics (player_id, cosmetic_id, source) values (uid, c.id, 'shop');
  perform public._record(uid, 'cosmetic_purchase', 'cosmetic', 1, null, 'cosmetic', c.id, 'cosmetic:' || c.id || ':item');
  return jsonb_build_object('cosmetic', c.id, 'wallet', public._balances(uid));
end $$;

drop function public.equip_cosmetic(text);
create function public.equip_cosmetic(p_id text, p_target text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.cosmetics;
  target text;
  valid_targets text[] := array[
    '*', 'k', 'q', 'r', 'b', 'n', 'p',
    'teleporter', 'guardian', 'bomber', 'shadowHorse', 'iceHorse',
    'dragon', 'phoenix', 'wizard', 'iceMage', 'sacreficer'
  ];
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_id is null then
    if p_target is null then
      delete from public.player_equipped_skins where player_id = uid;
      update public.profiles set equipped_skin = null where id = uid;
    else
      if not (p_target = any(valid_targets)) then raise exception 'Unknown piece target'; end if;
      delete from public.player_equipped_skins where player_id = uid and target_piece = p_target;
      if p_target = '*' then update public.profiles set equipped_skin = null where id = uid; end if;
    end if;
    return;
  end if;

  select * into c from public.cosmetics where id = p_id;
  if not found then raise exception 'Unknown cosmetic'; end if;
  if not exists (
    select 1 from public.player_cosmetics where player_id = uid and cosmetic_id = c.id
  ) then raise exception 'You do not own this cosmetic'; end if;

  target := coalesce(p_target, c.target_piece);
  if not (target = any(valid_targets)) then raise exception 'Unknown piece target'; end if;
  if c.target_piece <> '*' and c.target_piece <> target then
    raise exception 'This skin is incompatible with that piece';
  end if;
  if target in ('teleporter', 'guardian', 'bomber', 'shadowHorse', 'iceHorse', 'dragon', 'phoenix', 'wizard', 'iceMage', 'sacreficer')
    and c.image_url is null then
    raise exception 'Special-piece skins require artwork';
  end if;

  insert into public.player_equipped_skins (player_id, target_piece, cosmetic_id)
  values (uid, target, c.id)
  on conflict (player_id, target_piece) do update
    set cosmetic_id = excluded.cosmetic_id, equipped_at = now();
  if target = '*' then update public.profiles set equipped_skin = c.id where id = uid; end if;
end $$;

revoke execute on function public.buy_cosmetic, public.equip_cosmetic from public, anon;
grant execute on function public.buy_cosmetic, public.equip_cosmetic to authenticated;
