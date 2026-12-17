-- Tar bort v17. Appen sparar då bara lekbilder i webbläsaren.
alter table public.lv_decks drop column if exists cover;
