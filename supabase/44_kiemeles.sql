-- =========================================================
-- Filmlista – 44. lépés: kiemelés (terv-3 163)
-- A 43_user_settings.sql UTÁN futtasd
-- =========================================================
-- titles.priority_at – mikor emelték ki a címet (a zászló az adatlapon); NULL: nincs kiemelve. A lista fölötti
-- „Kiemelt” sáv ezeket mutatja, elöl a legutóbb kiemelt. „Megnézve” és „Abbahagyva” állapotra váltáskor magától
-- lekerül (utána kézzel újra kiemelhető).
-- A mentésbe és a visszaállításba magától bekerül (to_jsonb / jsonb_populate_recordset – 43_user_settings.sql); a
-- régebbi mentésben nincs benne, onnan visszaállítva NULL. Mama nem látja (a mama_list() felsorolt oszlopokat ad), és a
-- megosztott sorrendben sincs benne.
-- Adatot nem módosít.


-- ---------- Az oszlop ----------
alter table public.titles add column priority_at timestamptz;


-- ---------- Nézet (= 42_overview_hash.sql; a t.* miatt kell újra létrehozni) ----------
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


-- ---------- Megnézve / Abbahagyva: a kiemelés lekerül ----------
-- Csak a váltás pillanatában (mint a „Letöltve” – 06_watched_clears_downloaded.sql). Ha ugyanaz a módosítás a kiemelést
-- is írja (egy korábbi váltás visszavonása), a beírt érték marad.
-- A név miatt a cím többi BEFORE triggere után fut (név szerinti sorrend): a titles_status_from_seasons az évadokból
-- még átírhatja az állapotot, és itt a végleges számít. A visszaállítás beszúr, nem módosít – ezt a triggert nem érinti.
create function public.clear_priority_when_done()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('watched', 'dropped')
     and new.status is distinct from old.status
     and new.priority_at is not distinct from old.priority_at then
    new.priority_at := null;
  end if;
  return new;
end;
$$;

create trigger titles_unflag_when_done
before update of status on public.titles
for each row execute function public.clear_priority_when_done();
