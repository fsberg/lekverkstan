-- Tar bort familjeappens tabeller ur projektet så att bara Manakeep (lv_*) ligger kvar.
-- Säkerhetskopia av datan togs 2026-12-18 (lokalt, utanför repot).
-- Inga lv_-tabeller, lv_-funktioner eller policyer beror på något av detta (kontrollerat 2026-12-18).
-- Inga inloggningskonton tas bort.

begin;

-- Sluta skicka realtidsändringar för tabellerna (tas annars bort automatiskt med tabellerna).
drop table if exists public.events   cascade;
drop table if exists public.meals    cascade;
drop table if exists public.members  cascade;
drop table if exists public.notes    cascade;
drop table if exists public.settings cascade;
drop table if exists public.shopping cascade;
drop table if exists public.todos    cascade;
drop table if exists public.family_access cascade;

-- Funktionen som spärrade familjedatan. Utan cascade: misslyckas hellre än tar med sig något oväntat.
drop function if exists public.is_family();

-- Kontroll: bara lv_-tabeller får finnas kvar i public.
do $$
declare n int;
begin
  select count(*) into n from pg_tables where schemaname = 'public' and tablename not like 'lv\_%';
  if n > 0 then raise exception 'Det finns fortfarande % tabeller utan lv_ i public', n; end if;
end $$;

commit;
