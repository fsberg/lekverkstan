-- v21: lista över spelare som själva valt att synas i community (lv_profiles.community)
-- Bara inloggade, bara de med namn, 50 åt gången. Ingen e-post eller annat än namn och antal.
create function public.lv_player_list(p_offset integer default 0) returns table (user_id uuid, name text, decks integer, trades integer)
language sql stable security definer set search_path = '' as $fn$
  select p.user_id, p.display_name,
    (select count(*)::integer from public.lv_decks d where d.owner = p.user_id and d.public),
    (select count(*)::integer from public.lv_collection c where c.owner = p.user_id and c.for_trade > 0)
  from public.lv_profiles p
  where auth.uid() is not null and p.community and p.display_name <> ''
  order by lower(p.display_name), p.user_id
  limit 50 offset least(greatest(coalesce(p_offset, 0), 0), 100000);
$fn$;
revoke all on function public.lv_player_list(integer) from public, anon;
grant execute on function public.lv_player_list(integer) to authenticated;
