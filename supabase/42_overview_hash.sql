-- =========================================================
-- Filmlista – 42. lépés: a leírás ujjlenyomata a nézetben + a háttérfrissítők kötegelt írása (terv-3 154)
-- A 41_nem_ez.sql UTÁN futtasd
-- =========================================================
-- 1. titles_with_genres.overview_hash – a leírás rövid ujjlenyomata. A lista a leírás nélkül töltődik; a helyben
--    tárolt leírás addig jó, amíg az ujjlenyomata egyezik (components/list/overviews.js). Korábban az updated_at
--    döntött, de azt a háttérfrissítők pusztán ellenőrzéskor is léptetik: a másik eszköz hetente az összes
--    (változatlan) leírást újra letöltötte. Számolt oszlop: a táblában és a mentésben nincs.
-- 2. update_titles_checked(p_rows) – a háttérfrissítők (IMDb, szolgáltatók, megjelenések, háttérképek, gyűjtemények,
--    TMDB-ellenőrzés) egy kérésben, egy tranzakcióban írják az adagjukat (lib/server/titleWrites.js); korábban
--    címenként egy kérés volt, és az élő szinkron jelzései is szétszórva jöttek.
-- Adatot nem módosít.


-- ---------- Nézet (= 40_mc_checked.sql + overview_hash) ----------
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
  ) as seasons,
  left(md5(t.overview), 8) as overview_hash
from public.titles t
join      public.statuses     s  on s.code = t.status
left join public.title_genres tg on tg.title_id = t.id
left join public.genres       g  on g.id = tg.genre_id
group by t.id, s.name;


-- ---------- Kötegelt írás ----------
-- p_rows: [{ "id": 1, "<mező>": érték, … }] – csak az elemben szereplő mezők íródnak (a null is érték); ismeretlen
-- mezőnél hiba. A hívó jogaival fut (RLS: csak a saját címek); a közben törölt cím kimarad. Visszaad: a megírt
-- címek azonosítója és új updated_at-je.
create function public.update_titles_checked(p_rows jsonb)
returns table (id bigint, updated_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bad text;
begin
  select k into v_bad
    from jsonb_array_elements(p_rows) e, jsonb_object_keys(e) k
   where k not in ('id', 'imdb_rating', 'imdb_votes', 'imdb_rating_updated_at', 'mc_rating', 'mc_checked_at',
                   'watch_providers', 'providers_checked_at', 'backdrop_path', 'backdrop_checked_at',
                   'theatrical_release', 'digital_release', 'release_checked_at',
                   'tmdb_collection_id', 'collection_checked_at', 'details_checked_at')
   limit 1;
  if v_bad is not null then
    raise exception 'update_titles_checked: ismeretlen mező: %', v_bad;
  end if;

  return query
  update public.titles t set
    imdb_rating            = case when e ? 'imdb_rating'            then r.imdb_rating            else t.imdb_rating end,
    imdb_votes             = case when e ? 'imdb_votes'             then r.imdb_votes             else t.imdb_votes end,
    imdb_rating_updated_at = case when e ? 'imdb_rating_updated_at' then r.imdb_rating_updated_at else t.imdb_rating_updated_at end,
    mc_rating              = case when e ? 'mc_rating'              then r.mc_rating              else t.mc_rating end,
    mc_checked_at          = case when e ? 'mc_checked_at'          then r.mc_checked_at          else t.mc_checked_at end,
    watch_providers        = case when e ? 'watch_providers'        then r.watch_providers        else t.watch_providers end,
    providers_checked_at   = case when e ? 'providers_checked_at'   then r.providers_checked_at   else t.providers_checked_at end,
    backdrop_path          = case when e ? 'backdrop_path'          then r.backdrop_path          else t.backdrop_path end,
    backdrop_checked_at    = case when e ? 'backdrop_checked_at'    then r.backdrop_checked_at    else t.backdrop_checked_at end,
    theatrical_release     = case when e ? 'theatrical_release'     then r.theatrical_release     else t.theatrical_release end,
    digital_release        = case when e ? 'digital_release'        then r.digital_release        else t.digital_release end,
    release_checked_at     = case when e ? 'release_checked_at'     then r.release_checked_at     else t.release_checked_at end,
    tmdb_collection_id     = case when e ? 'tmdb_collection_id'     then r.tmdb_collection_id     else t.tmdb_collection_id end,
    collection_checked_at  = case when e ? 'collection_checked_at'  then r.collection_checked_at  else t.collection_checked_at end,
    details_checked_at     = case when e ? 'details_checked_at'     then r.details_checked_at     else t.details_checked_at end
  from jsonb_array_elements(p_rows) e
  cross join lateral jsonb_populate_record(null::public.titles, e) r
  where t.id = (e ->> 'id')::bigint
  returning t.id, t.updated_at;
end;
$$;

revoke all on function public.update_titles_checked(jsonb) from public, anon;
grant execute on function public.update_titles_checked(jsonb) to authenticated;
