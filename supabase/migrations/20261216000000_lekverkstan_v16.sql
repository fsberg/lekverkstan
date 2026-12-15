-- Lekverkstan v16: push-notiser. En rad per telefon/webbläsare som slagit på notiser.
-- Bara ägaren ser och ändrar sina rader; edge-funktionen "push" läser mottagarnas rader med service role.
-- Rör inga familjetabeller. Kräver v15.
begin;

create table public.lv_push_subs (
  endpoint text primary key check (char_length(endpoint) between 10 and 1000 and endpoint like 'https://%'),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) between 10 and 200),
  auth text not null check (char_length(auth) between 4 and 100),
  prefs jsonb not null default '{"event": true, "tour": true, "booking": true, "feed": false}'
    check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 500),
  created timestamptz not null default now()
);
create index lv_push_subs_owner_idx on public.lv_push_subs (owner);
alter table public.lv_push_subs enable row level security;
revoke all on public.lv_push_subs from anon, authenticated;
grant select, insert, update, delete on public.lv_push_subs to authenticated;
create policy "Egna notisprenumerationer" on public.lv_push_subs for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

commit;
