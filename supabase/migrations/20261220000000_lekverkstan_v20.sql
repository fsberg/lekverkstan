-- v20: egna anteckningar i lekarna + community (inlägg, kortsök, spelarsök, event) + fler format.
-- Anteckningarna syns bara för den som äger leken – även om leken är publik.
-- Community: alla inloggade kan läsa och skriva inlägg. Spelare och deras bytes-kort/publika lekar
-- hittas BARA om de själva slagit på "Synas i community" (lv_profiles.community) – och bara genom sökning,
-- det finns ingen funktion som listar alla medlemmar.
-- Moderatorer: lägg in sitt användar-id i lv_config, t.ex.
--   insert into public.lv_config (key, value) values ('admins', '["<ditt user id>"]')
--   on conflict (key) do update set value = excluded.value;

begin;

-- ---------- fler format ----------
alter table public.lv_decks drop constraint lv_decks_format_check;
alter table public.lv_decks add constraint lv_decks_format_check check (format in
  ('commander', 'modern', 'standard', 'pioneer', 'legacy', 'vintage', 'pauper', 'brawl', 'paupercommander', 'oathbreaker', 'casual'));

-- ---------- egna anteckningar per lek ----------
create table public.lv_deck_notes (
  id uuid primary key default gen_random_uuid(),
  deck uuid not null references public.lv_decks (id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created timestamptz not null default now(),
  updated timestamptz not null default now()
);
create index lv_deck_notes_deck_idx on public.lv_deck_notes (deck);
alter table public.lv_deck_notes enable row level security;
revoke all on public.lv_deck_notes from anon, authenticated;
grant select, insert, update, delete on public.lv_deck_notes to authenticated;
create policy "Egna anteckningar" on public.lv_deck_notes for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid())
    and exists (select 1 from public.lv_decks d where d.id = lv_deck_notes.deck and d.owner = (select auth.uid())));

-- ---------- community ----------
alter table public.lv_profiles add column community boolean not null default false;

-- de som valt att synas i community (security definer så att policyerna inte slår i lv_profiles)
create function public.lv_community_ids() returns setof uuid
language sql stable security definer set search_path = '' as $fn$
  select p.user_id from public.lv_profiles p where p.community and auth.uid() is not null;
$fn$;
create function public.lv_admin() returns boolean
language sql stable security definer set search_path = '' as $fn$
  select coalesce((select c.value ? (auth.uid())::text from public.lv_config c where c.key = 'admins'), false);
$fn$;

create table public.lv_posts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'post' check (kind in ('post', 'wanted', 'offer', 'event')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  card text check (card is null or char_length(card) between 1 and 150),
  event_at timestamptz,
  place text check (place is null or char_length(place) <= 120),
  created timestamptz not null default now(),
  edited timestamptz
);
create index lv_posts_created_idx on public.lv_posts (created desc);
create index lv_posts_owner_idx on public.lv_posts (owner);
create table public.lv_post_replies (
  id uuid primary key default gen_random_uuid(),
  post uuid not null references public.lv_posts (id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created timestamptz not null default now()
);
create index lv_post_replies_post_idx on public.lv_post_replies (post);
create index lv_post_replies_owner_idx on public.lv_post_replies (owner);

alter table public.lv_posts enable row level security;
alter table public.lv_post_replies enable row level security;
revoke all on public.lv_posts, public.lv_post_replies from anon, authenticated;
grant select, insert, update, delete on public.lv_posts to authenticated;
grant select, insert, delete on public.lv_post_replies to authenticated;

create policy "Inlägg syns för inloggade" on public.lv_posts for select to authenticated using ((select auth.uid()) is not null);
create policy "Eget inlägg skapas" on public.lv_posts for insert to authenticated with check (owner = (select auth.uid()));
create policy "Eget inlägg ändras" on public.lv_posts for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "Eget inlägg tas bort" on public.lv_posts for delete to authenticated
  using (owner = (select auth.uid()) or public.lv_admin());

create policy "Svar syns för inloggade" on public.lv_post_replies for select to authenticated using ((select auth.uid()) is not null);
create policy "Eget svar skapas" on public.lv_post_replies for insert to authenticated with check (owner = (select auth.uid()));
create policy "Svar tas bort" on public.lv_post_replies for delete to authenticated
  using (owner = (select auth.uid()) or public.lv_admin()
    or exists (select 1 from public.lv_posts p where p.id = lv_post_replies.post and p.owner = (select auth.uid())));

-- spärr mot spam: högst 20 inlägg och 100 svar per dygn och person
create function public.lv_post_limit() returns trigger
language plpgsql security definer set search_path = '' as $fn$
begin
  if tg_table_name = 'lv_posts' then
    if (select count(*) from public.lv_posts where owner = new.owner and created > now() - interval '1 day') >= 20 then
      raise exception 'Du har skrivit många inlägg i dag – försök igen i morgon';
    end if;
  elsif (select count(*) from public.lv_post_replies where owner = new.owner and created > now() - interval '1 day') >= 100 then
    raise exception 'Du har skrivit många svar i dag – försök igen i morgon';
  end if;
  new.created := now();
  return new;
end $fn$;
create trigger lv_posts_limit before insert on public.lv_posts for each row execute function public.lv_post_limit();
create trigger lv_post_replies_limit before insert on public.lv_post_replies for each row execute function public.lv_post_limit();

-- namn på de som skrivit i community, synas i community eller delar grupp med mig
create function public.lv_names(p_ids uuid[]) returns table (user_id uuid, name text)
language sql stable security definer set search_path = '' as $fn$
  select p.user_id, p.display_name from public.lv_profiles p
  where auth.uid() is not null and p.user_id = any (p_ids[1:500])
    and (p.community or p.user_id in (select public.lv_mates())
      or exists (select 1 from public.lv_posts x where x.owner = p.user_id)
      or exists (select 1 from public.lv_post_replies x where x.owner = p.user_id)
      or exists (select 1 from public.lv_bookings b where (b.requester = p.user_id and b.seller = auth.uid()) or (b.seller = p.user_id and b.requester = auth.uid())));
$fn$;

-- sök spelare på namn (minst 2 tecken, högst 20 träffar, bara de som valt att synas)
create function public.lv_player_search(p_q text) returns table (user_id uuid, name text, decks integer, trades integer)
language sql stable security definer set search_path = '' as $fn$
  with q as (select replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') as s)
  select p.user_id, p.display_name,
    (select count(*)::integer from public.lv_decks d where d.owner = p.user_id and d.public),
    (select count(*)::integer from public.lv_collection c where c.owner = p.user_id and c.for_trade > 0)
  from public.lv_profiles p, q
  where auth.uid() is not null and char_length(btrim(coalesce(p_q, ''))) >= 2 and p.community
    and p.display_name <> '' and p.display_name ilike '%' || q.s || '%'
  order by p.display_name
  limit 20;
$fn$;

-- en spelares sida: namn, publika lekar och kort till byte (bara om hen syns i community eller delar grupp med mig)
create function public.lv_player(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $fn$
  select jsonb_build_object(
    'id', p.user_id, 'name', p.display_name,
    'decks', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'format', d.format, 'cards', d.cards, 'notes', d.notes, 'updated', d.updated, 'cover', d.cover) order by d.updated desc)
      from (select * from public.lv_decks d where d.owner = p.user_id and d.public order by d.updated desc limit 50) d), '[]'::jsonb),
    'trades', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'qty', c.for_trade, 'prints', coalesce(c.prints, '[]'::jsonb)) order by c.name)
      from public.lv_collection c where c.owner = p.user_id and c.for_trade > 0), '[]'::jsonb))
  from public.lv_profiles p
  where auth.uid() is not null and p.user_id = p_id and (p.community or p.user_id in (select public.lv_mates()));
$fn$;

-- sök kort till byte hos alla som syns i community (och i mina grupper)
create function public.lv_card_search(p_q text) returns table (owner uuid, player text, name text, qty integer, prints jsonb, mate boolean)
language sql stable security definer set search_path = '' as $fn$
  with q as (select replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_') as s)
  select c.owner, p.display_name, c.name, c.for_trade, coalesce(c.prints, '[]'::jsonb), c.owner in (select public.lv_mates())
  from public.lv_collection c join public.lv_profiles p on p.user_id = c.owner, q
  where auth.uid() is not null and char_length(btrim(coalesce(p_q, ''))) >= 2 and c.for_trade > 0 and c.owner <> auth.uid()
    and (p.community or c.owner in (select public.lv_mates())) and c.name ilike '%' || q.s || '%'
  order by c.name, p.display_name
  limit 100;
$fn$;

revoke all on function public.lv_community_ids(), public.lv_admin(), public.lv_names(uuid[]), public.lv_player_search(text),
  public.lv_player(uuid), public.lv_card_search(text) from public, anon;
grant execute on function public.lv_community_ids(), public.lv_admin(), public.lv_names(uuid[]), public.lv_player_search(text),
  public.lv_player(uuid), public.lv_card_search(text) to authenticated;
revoke all on function public.lv_post_limit() from public, anon, authenticated;

-- man får fråga om kort till byte även hos de som syns i community
-- (kollen görs med security definer: den som frågar kan inte läsa främlingars samling direkt)
create function public.lv_tradeable(p_seller uuid, p_name text) returns boolean
language sql stable security definer set search_path = '' as $fn$
  select exists (select 1 from public.lv_collection c where c.owner = p_seller and c.name = p_name and c.for_trade > 0);
$fn$;
revoke all on function public.lv_tradeable(uuid, text) from public, anon;
grant execute on function public.lv_tradeable(uuid, text) to authenticated;
drop policy "Boka kort till byte" on public.lv_bookings;
create policy "Boka kort till byte" on public.lv_bookings for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'requested' and reply = ''
    and (seller in (select public.lv_mates()) or seller in (select public.lv_community_ids()))
    and public.lv_tradeable(seller, name));

commit;
