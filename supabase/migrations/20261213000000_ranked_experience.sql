-- Award XP only for verified ranked results. Experience is cumulative; each 100 XP grants one level.
create function public.award_ranked_experience() returns trigger
language plpgsql security definer set search_path = '' as $$
declare earned int;
begin
  earned := case new.result when 'win' then 50 when 'draw' then 25 else 10 end;
  update public.profiles
  set experience = experience + earned,
      level = 1 + ((experience + earned) / 100)
  where id = new.player_id;
  return new;
end $$;

create trigger rating_history_award_experience after insert on public.rating_history
  for each row execute function public.award_ranked_experience();

revoke execute on function public.award_ranked_experience from public, anon, authenticated;
