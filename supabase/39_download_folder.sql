-- =========================================================
-- Filmlista – 39. lépés: letöltési mappa figyelése (terv-3 151)
-- A 38_source_errors.sql UTÁN futtasd
-- =========================================================
-- Az asztali Chrome az app megnyitásakor végignézi a kiválasztott letöltési mappa almappáit (filmenként egy). Az
-- új mappa filmje a listán „Letöltve” lesz (harangbejegyzés: kind 'downloaded'); a bizonytalan / listán nem lévő
-- filmről, és ha egy mappa eltűnik („Megnézted?”), a „Döntésre vár” tálcán kérdez.
--   folder_items: a már látott almappák (név szerint) és a függő kérdések. Böngészőben tárolva az adatok törlése
--                 után minden mappa újnak látszana – ezért itt. Nincs a mentésben (a döntések a titles-ban vannak).
--   ask:  NULL – nincs kérdés; 'new' – nincs a listán (TMDB-találat); 'unsure' – a listán, de nem biztos;
--         'gone' – eltűnt a mappából, megnézte?; 'rate' – „Megnéztem” után az értékelés; 'unmatched' – a TMDB-n
--         sem találtam.


-- ---------- A látott mappák ----------
create table public.folder_items (
  user_id       uuid        not null default auth.uid()
                references auth.users (id) on delete cascade,
  name          text        not null,                  -- az almappa neve
  query         text,                                  -- a névből kinyert cím
  query_year    integer,                               -- a névből kinyert év (lehet üres)
  title_id      bigint      references public.titles (id) on delete set null,  -- a listán lévő film
  tmdb_id       integer,                               -- a TMDB-találat (a listán nem lévőnél)
  title         text,                                  -- a találat magyar címe
  poster_path   text,
  release_year  integer,
  ask           text        check (ask in ('new', 'unsure', 'gone', 'rate', 'unmatched')),
  seen_at       timestamptz not null default now(),    -- mikor jelent meg
  gone_at       timestamptz,                           -- mikor tűnt el (NULL: most is ott van)
  primary key (user_id, name)
);

create index folder_items_title on public.folder_items (title_id);

alter table public.folder_items enable row level security;

-- csak a saját sorai; a hivatkozott cím is a sajátja legyen
-- (az anon írási és a TRUNCATE jogát a 36_k2_checks.sql alapértelmezett jogai már elveszik)
create policy "folder_items_own" on public.folder_items
  for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and (title_id is null or exists (select 1 from public.titles t
                                                where t.id = title_id and t.user_id = (select auth.uid()))));


-- ---------- Értesítés: a film megjelent a letöltési mappában ----------
-- A címhez kötődik (season_number 0, mint a movie_digital-nál); újraletöltéskor a kliens ugyanazt a sort éleszti fel.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('season_announced', 'season_aired', 'movie_digital', 'mama_interested', 'collection_new',
                  'person_new', 'downloaded'));
