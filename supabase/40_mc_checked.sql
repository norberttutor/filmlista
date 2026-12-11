-- =========================================================
-- Filmlista – 40. lépés: a Metacritic-szám saját ellenőrzési ideje
-- A 39_download_folder.sql UTÁN futtasd
-- =========================================================
-- Az IMDb-értékelés forrása az IMDb napi adatfájlja lett (az OMDb a friss filmeknél nem frissült); az OMDb csak a
-- Metacritic-számot adja. A kettő eltérő ütemben frissül (az értékelés nélküli / friss cím naponta, az MC 14 naponta),
-- ezért az MC külön időbélyeget kap:
--   mc_checked_at – az utolsó OMDb-lekérdezés (lib/refreshDue.js mcDue)
-- NULL-t enged: a régi sorok és a régebbi mentések visszaállítása után üres – ilyenkor az imdb_rating_updated_at
-- számít, és az első adatfájl-frissítés átmásolja (így nem kell egyszerre minden sort átírni).
-- A mentés (backup_snapshot) a t.*-gal együtt viszi; Mama nem látja.


-- ---------- Oszlop ----------
alter table public.titles
  add column mc_checked_at timestamptz;


-- ---------- Nézet: a t.* az új oszlopot csak újralétrehozva adja (= 33_watch_providers.sql) ----------
drop view public.titles_with_genres;

create view public.titles_with_genres
with (security_invoker = true) as
select
  t.*,
  s.name as status_name,
  coalesce(
    array_agg(g.name order by g.name) filter (where g.id is not null),
    '{}'
  ) as genres,
  coalesce(
    (select jsonb_agg(
              jsonb_build_object(
                'season_number', ts.season_number,
                'name',          ts.name,
                'episode_count', ts.episode_count,
                'air_date',      ts.air_date,
                'status',        ts.status,
                'is_downloaded', ts.is_downloaded,
                'watched_at',    ts.watched_at)
              order by ts.season_number)
       from public.title_seasons ts
      where ts.title_id = t.id),
    '[]'::jsonb
  ) as seasons
from public.titles t
join      public.statuses     s  on s.code = t.status
left join public.title_genres tg on tg.title_id = t.id
left join public.genres       g  on g.id = tg.genre_id
group by t.id, s.name;
