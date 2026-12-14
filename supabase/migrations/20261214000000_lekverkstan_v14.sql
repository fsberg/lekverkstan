-- Lekverkstan v14: ändringslogg per lek och detaljer per match (placering, utslagen av, runda).
-- Två nya kolumner på befintliga lv_-tabeller, inga nya rättigheter. Rör inga familjetabeller. Kräver v13.
begin;

alter table public.lv_decks add column log jsonb not null default '[]'
  check (jsonb_typeof(log) = 'array' and pg_column_size(log) < 60000);

alter table public.lv_games add column details jsonb not null default '{}'
  check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 2000);

commit;
