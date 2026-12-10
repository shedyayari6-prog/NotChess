-- Abuse guard: no player can store unlimited armies.
create function public.limit_armies() returns trigger language plpgsql set search_path = ''
as $$ begin
  if (select count(*) from public.armies where user_id = new.user_id) >= 100 then
    raise exception 'Army limit reached (100)';
  end if;
  return new;
end $$;
create trigger armies_limit before insert on public.armies for each row execute function public.limit_armies();
