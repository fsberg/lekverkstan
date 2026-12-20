-- Ångrar v20 (anteckningar och community). OBS: raderar alla anteckningar och inlägg.
begin;
drop policy "Boka kort till byte" on public.lv_bookings;
create policy "Boka kort till byte" on public.lv_bookings for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'requested' and reply = ''
    and seller in (select public.lv_mates())
    and exists (select 1 from public.lv_collection c where c.owner = lv_bookings.seller and c.name = lv_bookings.name and c.for_trade > 0));
drop function if exists public.lv_tradeable(uuid, text);
drop function if exists public.lv_card_search(text);
drop function if exists public.lv_player(uuid);
drop function if exists public.lv_player_search(text);
drop function if exists public.lv_names(uuid[]);
drop table if exists public.lv_post_replies;
drop table if exists public.lv_posts;
drop function if exists public.lv_post_limit();
drop function if exists public.lv_admin();
drop function if exists public.lv_community_ids();
alter table public.lv_profiles drop column if exists community;
drop table if exists public.lv_deck_notes;
-- lekar i nya format blir Modern (60 kort) eller Commander innan spärren läggs tillbaka
update public.lv_decks set format = 'commander' where format in ('brawl', 'paupercommander', 'oathbreaker');
update public.lv_decks set format = 'modern' where format not in ('commander', 'modern');
alter table public.lv_decks drop constraint lv_decks_format_check;
alter table public.lv_decks add constraint lv_decks_format_check check (format in ('commander', 'modern'));
commit;
