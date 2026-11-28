-- =========================================================
-- Filmlista – 37. lépés: „Döntésre vár” – az ncore-könyvjelzők (terv-3 150)
-- A 36_k2_checks.sql UTÁN futtasd
-- =========================================================
-- Az ncore „Filmlista” könyvjelző-csoportjának hírcsatornája (RSS) az appban egy gyűjtőbe kerül; ott „Érdekel”
-- (felvétel a listára) / „Nem érdekel” (hidden_suggestions). A hírcsatorna titkos címe soha nem kerül az
-- adatbázisba: a szerver környezeti változójában van, itt csak a változó NEVE áll.
--   ncore_feeds:  kinek van hírcsatornája, és melyik változóban. Írni csak SQL-ből (admin), mint a list_viewers-t.
--   ncore_items:  a már feldolgozott feltöltések (ncore-id szerint – ugyanaz a film több változatban is fent lehet,
--                 a döntés a filmhez kötődik: media_type + tmdb_id). A /api/ncore/sync írja a felhasználó jogaival;
--                 a kliens csak a decided_at-et állítja. A letöltési link (személyes kulcs) nincs benne.
-- Egyik sem kerül a mentésbe (a döntések a titles / hidden_suggestions táblában vannak, azok a mentésben).


-- ---------- Ki olvas hírcsatornát ----------
create table public.ncore_feeds (
  user_id  uuid not null primary key references auth.users (id) on delete cascade,
  feed     text not null check (feed in ('NCORE_RSS_URL', 'NCORE_TEST_RSS_URL'))
);

alter table public.ncore_feeds enable row level security;

-- csak a sajátját látja; írni senki (csak admin, SQL-ből)
create policy "ncore_feeds_read_own" on public.ncore_feeds
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update, delete on public.ncore_feeds from authenticated;


-- ---------- A feldolgozott feltöltések ----------
create table public.ncore_items (
  user_id        uuid        not null default auth.uid()
                 references auth.users (id) on delete cascade,
  ncore_id       bigint      not null,
  name           text        not null,               -- a feltöltés neve (pl. Home.Alone.1990.720p…)
  media_type     text        not null check (media_type in ('movie', 'tv')),
  query          text,                               -- a névből kinyert cím
  query_year     integer,                            -- a névből kinyert év (lehet üres)
  tmdb_id        integer,                            -- NULL: a TMDB-n nem találtam
  title          text,                               -- a találat magyar címe
  poster_path    text,
  release_year   integer,
  imdb_rating    numeric(3, 1),
  bookmarked_at  timestamptz,                        -- a könyvjelzőzés ideje (pubDate)
  decided_at     timestamptz,                        -- NULL: döntésre vár
  created_at     timestamptz not null default now(),
  primary key (user_id, ncore_id)
);

create index ncore_items_title on public.ncore_items (user_id, media_type, tmdb_id);

alter table public.ncore_items enable row level security;

-- a saját sorai, és csak akkor, ha van hírcsatornája (Mama, más fiók nem írhat bele)
create policy "ncore_items_own" on public.ncore_items
  for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.ncore_feeds f where f.user_id = (select auth.uid())));
