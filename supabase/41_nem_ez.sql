-- =========================================================
-- Filmlista – 41. lépés: „Nem ez?” – a rossz párosítás kézi javítása (terv-3 153)
-- A 40_mc_checked.sql UTÁN futtasd
-- =========================================================
-- A „Döntésre vár” tálcán a rosszul felismert filmet a felhasználó kicserélheti a jóra:
--   ncore_items.corrected_at – mikor javította kézzel. A tálca „javítva” jelölést mutat, amíg nem döntött; a
--                              szinkron a később érkező feltöltésnél (azonos kinyert cím + év) a javított filmet
--                              veszi, TMDB-keresés nélkül.
--   folder_items.corrected_at – a letöltési mappa kérdésénél ugyanez (a tálca jelölése; a mappa neve nem változik,
--                               így megjegyezni nem kell).
-- NULL-t engednek; egyik tábla sincs a mentésben. A jogok (RLS) nem változnak.


alter table public.ncore_items
  add column corrected_at timestamptz;

alter table public.folder_items
  add column corrected_at timestamptz;
