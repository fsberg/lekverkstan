-- Lekverkstan v15: aktivitetsflöde i gruppen, och topplistan får matchdetaljer (placering, minuter) för rekord och säsonger.
-- Rör inga familjetabeller. Kräver v14.
begin;

-- ---------- aktivitetsflöde: syns bara för gruppkamrater, och bara om ägaren delar sin aktivitet ----------
alter table public.lv_profiles add column share_activity boolean not null default true;

create table public.lv_activity (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('deck', 'streak', 'cards', 'badge', 'win')),
  text text not null check (char_length(text) between 1 and 200),
  key text not null check (char_length(key) between 1 and 80),
  created timestamptz not null default now(),
  unique (owner, key)
);
create index lv_activity_created_idx on public.lv_activity (created desc);
alter table public.lv_activity enable row level security;
revoke all on public.lv_activity from anon, authenticated;
grant select, insert, update, delete on public.lv_activity to authenticated;
create policy "Egen aktivitet" on public.lv_activity for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "Gruppens aktivitet" on public.lv_activity for select to authenticated
  using (owner in (select public.lv_mates())
    and exists (select 1 from public.lv_profiles p where p.user_id = lv_activity.owner and p.share_activity));

-- ---------- topplistan: samma rader som förut plus placering, runda och minuter (aldrig anteckningar) ----------
drop function if exists public.lv_leaderboard();
create function public.lv_leaderboard()
returns table (player text, deck_name text, played_on date, result text, players integer, opponents text, details jsonb)
language sql stable security definer set search_path = '' as $fn$
  select p.display_name, g.deck_name, g.played_on, g.result, g.players, g.opponents,
         jsonb_strip_nulls(jsonb_build_object('place', g.details -> 'place', 'round', g.details -> 'round', 'min', g.details -> 'min'))
  from public.lv_games g
  join public.lv_profiles p on p.user_id = g.owner
  where p.share_games and auth.uid() is not null and g.owner in (select public.lv_mates())
  order by g.played_on desc, g.created desc
  limit 5000;
$fn$;
revoke all on function public.lv_leaderboard() from public, anon;
grant execute on function public.lv_leaderboard() to authenticated;

-- matchlängd från livräknarens anteckning ("…, 42 min") flyttas in i detaljerna
update public.lv_games
   set details = details || jsonb_build_object('min', (substring(notes from '(\d{1,3}) min'))::int)
 where notes ~ 'Livräknare: .*\d{1,3} min' and not (details ? 'min');

commit;
