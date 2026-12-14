-- Tar bort v14. Appen döljer ändringsloggen och matchdetaljerna när kolumnerna saknas. Loggen och detaljerna försvinner.
alter table public.lv_decks drop column if exists log;
alter table public.lv_games drop column if exists details;
