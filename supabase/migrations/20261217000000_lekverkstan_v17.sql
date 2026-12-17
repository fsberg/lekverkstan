-- Lekverkstan v17: egen bild på lekar. En Scryfall-bild (art_crop) som ägaren väljer.
-- Rör inga familjetabeller.
alter table public.lv_decks add column if not exists cover text
  check (cover is null or (char_length(cover) <= 300 and cover like 'https://cards.scryfall.io/art_crop/%'));
