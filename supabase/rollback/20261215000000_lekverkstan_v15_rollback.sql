-- Tar bort v15. Topplistan går tillbaka till v11-versionen utan detaljer, aktivitetsflödet försvinner.
begin;
drop table if exists public.lv_activity;
alter table public.lv_profiles drop column if exists share_activity;
drop function if exists public.lv_leaderboard();
create function public.lv_leaderboard()
returns table (player text, deck_name text, played_on date, result text, players integer, opponents text)
language sql stable security definer set search_path = '' as $fn$
  select p.display_name, g.deck_name, g.played_on, g.result, g.players, g.opponents
  from public.lv_games g
  join public.lv_profiles p on p.user_id = g.owner
  where p.share_games and auth.uid() is not null and g.owner in (select public.lv_mates())
  order by g.played_on desc, g.created desc
  limit 5000;
$fn$;
revoke all on function public.lv_leaderboard() from public, anon;
grant execute on function public.lv_leaderboard() to authenticated;
commit;
