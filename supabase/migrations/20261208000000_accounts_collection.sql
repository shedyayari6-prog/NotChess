create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar_url text check (avatar_url ~ '^/assets/pieces/[a-z_/]+\.png$'),
  level int not null default 1 check (level >= 1),
  experience int not null default 0 check (experience >= 0),
  welcomed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Match statistics are server-written, apart from editable profile data.
create table public.player_stats (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  wins int not null default 0 check (wins >= 0),
  losses int not null default 0 check (losses >= 0),
  draws int not null default 0 check (draws >= 0)
);
create table public.pieces (
  id text primary key, name text not null unique, description text not null,
  deployment_class text not null check (deployment_class in ('king','queen','rook','bishop','knight','pawn')),
  rarity text not null check (rarity in ('common','uncommon','rare','epic','legendary','mythical')),
  movement_type text not null, ability_type text check (ability_type in ('passive','triggered','active')),
  artwork_url text not null, is_special boolean not null, created_at timestamptz not null default now()
);
create table public.player_pieces (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles (id) on delete cascade,
  piece_id text not null references public.pieces (id),
  quantity int not null check (quantity > 0),
  acquired_at timestamptz not null default now(),
  acquisition_source text not null,
  unique (player_id, piece_id)
);
create index player_pieces_piece_idx on public.player_pieces (piece_id);

insert into public.pieces (id, name, description, deployment_class, rarity, movement_type, ability_type, artwork_url, is_special) values
  ('king', 'King', 'Keep it safe: checkmate loses.', 'king', 'common', 'One square any way; may castle.', null, '/assets/pieces/standard/ivory/king.png', false),
  ('queen', 'Queen', 'The most mobile standard piece.', 'queen', 'common', 'Any distance in straight lines or diagonals.', null, '/assets/pieces/standard/ivory/queen.png', false),
  ('rook', 'Rook', 'Strong on open files.', 'rook', 'common', 'Any distance in straight lines.', null, '/assets/pieces/standard/ivory/rook.png', false),
  ('bishop', 'Bishop', 'Stays on one square colour.', 'bishop', 'common', 'Any distance diagonally.', null, '/assets/pieces/standard/ivory/bishop.png', false),
  ('knight', 'Knight', 'Leaps over other pieces.', 'knight', 'common', 'An L-shaped jump.', null, '/assets/pieces/standard/ivory/knight.png', false),
  ('pawn', 'Pawn', 'Can promote on the last rank.', 'pawn', 'common', 'Forward one (two from the start); captures diagonally.', null, '/assets/pieces/standard/ivory/pawn.png', false),
  ('teleporter', 'Teleporter', 'A pawn that can rescue its King.', 'pawn', 'rare', 'Pawn', 'active', '/assets/pieces/special/mvp/teleporter.png', true),
  ('guardian', 'Guardian', 'A loyal pawn that shields its neighbours.', 'pawn', 'rare', 'Pawn', 'triggered', '/assets/pieces/special/mvp/guardian.png', true),
  ('dragon', 'Dragon', 'Rules lines and leaps alike.', 'queen', 'legendary', 'Queen + Knight', 'passive', '/assets/pieces/special/mvp/dragon.png', true),
  ('phoenix', 'Phoenix', 'Rises once from its ashes.', 'bishop', 'epic', 'Bishop', 'triggered', '/assets/pieces/special/mvp/phoenix.png', true),
  ('wizard', 'Wizard', 'Moves allies with its mind.', 'bishop', 'epic', 'Bishop', 'active', '/assets/pieces/special/mvp/wizard.png', true),
  ('iceMage', 'Ice Mage', 'Stops enemies cold.', 'bishop', 'epic', 'Bishop', 'active', '/assets/pieces/special/mvp/ice_mage.png', true);

alter table public.profiles enable row level security;
alter table public.player_stats enable row level security;
alter table public.pieces enable row level security;
alter table public.player_pieces enable row level security;

revoke all on public.profiles, public.player_stats, public.pieces, public.player_pieces from anon, authenticated;
grant select on public.pieces to anon, authenticated;
grant select on public.profiles, public.player_stats, public.player_pieces to authenticated;
grant update (username, display_name, avatar_url) on public.profiles to authenticated;
grant all on public.profiles, public.player_stats, public.pieces, public.player_pieces to service_role;

create policy "catalog is public" on public.pieces for select using (true);
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "read own stats" on public.player_stats for select to authenticated using (player_id = (select auth.uid()));
create policy "read own pieces" on public.player_pieces for select to authenticated using (player_id = (select auth.uid()));

create function public.username_available(name text) returns boolean
language sql security definer set search_path = '' stable
as $$ select not exists (select 1 from public.profiles where username = lower(name)) $$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare wanted text := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
begin
  if wanted !~ '^[a-z0-9_]{3,20}$' or not public.username_available(wanted) then
    wanted := 'player_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;
  insert into public.profiles (id, username, display_name) values (new.id, wanted, wanted);
  insert into public.player_stats (player_id) values (new.id);
  insert into public.player_pieces (player_id, piece_id, quantity, acquisition_source) values
    (new.id, 'king', 1, 'starter'),
    (new.id, 'queen', 1, 'starter'),
    (new.id, 'rook', 2, 'starter'),
    (new.id, 'bishop', 2, 'starter'),
    (new.id, 'knight', 2, 'starter'),
    (new.id, 'pawn', 8, 'starter');
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
