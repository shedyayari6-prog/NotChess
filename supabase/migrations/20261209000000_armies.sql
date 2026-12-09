create table public.armies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index armies_user_idx on public.armies (user_id);
create unique index armies_one_default on public.armies (user_id) where is_default;
-- Positions 0-7: Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook (files a-h); 8-15: pawns.
create table public.army_slots (
  army_id uuid not null references public.armies (id) on delete cascade,
  slot_position int not null check (slot_position between 0 and 15),
  piece_id text not null references public.pieces (id),
  primary key (army_id, slot_position)
);
create index army_slots_piece_idx on public.army_slots (piece_id);

alter table public.armies enable row level security;
alter table public.army_slots enable row level security;
revoke all on public.armies, public.army_slots from anon, authenticated;
grant select on public.armies, public.army_slots to authenticated;  -- writes only via the functions below
grant all on public.armies, public.army_slots to service_role;
create policy "read own armies" on public.armies for select to authenticated using (user_id = (select auth.uid()));
create policy "read own army slots" on public.army_slots for select to authenticated
  using (exists (select 1 from public.armies a where a.id = army_id and a.user_id = (select auth.uid())));

create function public.slot_class(pos int) returns text language sql immutable set search_path = ''
as $$ select case when pos >= 8 then 'pawn'
  else (array['rook','knight','bishop','queen','king','bishop','knight','rook'])[pos + 1] end $$;

-- The authoritative army rules. Standard pieces are always available; specials must be owned.
create function public.validate_army(p_user uuid, p_slots text[]) returns void
language plpgsql stable security definer set search_path = '' as $$
declare bad text; n int;
begin
  if p_slots is null or cardinality(p_slots) <> 16 then raise exception 'An army needs exactly 16 pieces'; end if;
  if exists (select 1 from unnest(p_slots) s where s is null) then raise exception 'Every slot must be filled'; end if;
  select s.pid into bad from unnest(p_slots) with ordinality s(pid, pos)
    left join public.pieces p on p.id = s.pid
    where p.id is null or p.deployment_class <> public.slot_class(s.pos::int - 1) limit 1;
  if found then raise exception 'Piece % does not fit its slot', bad; end if;
  select count(*) into n from unnest(p_slots) s(pid) join public.pieces p on p.id = s.pid where p.deployment_class = 'king';
  if n <> 1 then raise exception 'An army needs exactly one King'; end if;
  select count(*) into n from unnest(p_slots) s(pid) join public.pieces p on p.id = s.pid where p.is_special;
  if n > 4 then raise exception 'An army may hold at most four special pieces'; end if;
  select s.pid into bad from unnest(p_slots) s(pid) join public.pieces p on p.id = s.pid
    where p.is_special group by s.pid having count(*) > 1 limit 1;
  if found then raise exception 'Only one % is allowed', bad; end if;
  select s.pid into bad from unnest(p_slots) s(pid) join public.pieces p on p.id = s.pid
    where p.is_special and not exists (select 1 from public.player_pieces o where o.player_id = p_user and o.piece_id = s.pid and o.quantity > 0) limit 1;
  if found then raise exception 'You do not own %', bad; end if;
end $$;

create function public.save_army(p_id uuid, p_name text, p_slots text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_id uuid; v_name text := btrim(coalesce(p_name, ''));
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if char_length(v_name) not between 1 and 40 then raise exception 'Army names need 1 to 40 characters'; end if;
  perform public.validate_army(uid, p_slots);
  if p_id is null then
    insert into public.armies (user_id, name) values (uid, v_name) returning id into v_id;
  else
    update public.armies set name = v_name, updated_at = now() where id = p_id and user_id = uid returning id into v_id;
    if v_id is null then raise exception 'Army not found'; end if;
    delete from public.army_slots where army_id = v_id;
  end if;
  insert into public.army_slots select v_id, pos::int - 1, pid from unnest(p_slots) with ordinality s(pid, pos);
  return v_id;
end $$;

create function public.duplicate_army(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); src public.armies; slots text[];
begin
  select * into src from public.armies where id = p_id and user_id = uid;
  if not found then raise exception 'Army not found'; end if;
  select array_agg(piece_id order by slot_position) into slots from public.army_slots where army_id = p_id;
  return public.save_army(null, left(src.name, 33) || ' (copy)', slots);
end $$;

create function public.set_default_army(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.armies where id = p_id and user_id = uid) then raise exception 'Army not found'; end if;
  update public.armies set is_default = false where user_id = uid and is_default;
  update public.armies set is_default = true where id = p_id;
end $$;

create function public.delete_army(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.armies where id = p_id and user_id = auth.uid();
  if not found then raise exception 'Army not found'; end if;
end $$;

revoke execute on function public.slot_class, public.validate_army, public.save_army, public.duplicate_army,
  public.set_default_army, public.delete_army from public, anon, authenticated;
grant execute on function public.save_army, public.duplicate_army, public.set_default_army, public.delete_army to authenticated;
