// Háttérfrissítések: melyik cím esedékes (terv-3 34, E2, 2026-10-06). Közös a böngészőnek és a
// route-oknak: a Watchlist a betöltött listából dönti el, kell-e egyáltalán hívnia a
// /api/imdb/refresh, /api/tmdb/backdrops, /api/tmdb/seasons, /api/tmdb/releases route-ot (ha nincs
// esedékes cím, nem hív – a legtöbb betöltésnél így van), a route-ok ugyanezzel válogatnak – így
// a kettő nem térhet el. A mezők a titles_with_genres nézetben is megvannak.

const DAY_MS = 864e5;
export const SEASONS_REFRESH_DAYS = 7; // ennél régebben ellenőrzött sorozat évadait újra megnézzük
const RELEASE_RECHECK_DAYS = 3; // a megjelenési dátumokat ennyi naponta nézzük újra

// a mai nap Budapesten (mint az adatbázisban). A formázó közös: a listán kártyánként többször kell, és a
// toLocaleDateString minden hívásnál újat építene (48 sorozatkártyánál ~17 ms rajzolásonként)
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' });
export const budapestToday = () => dayFormat.format(new Date());
const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY_MS).toISOString().slice(0, 10);
const olderThan = (iso, days, now) => !iso || Date.parse(iso) < now - days * DAY_MS;

// IMDb-értékelés (az IMDb napi adatfájljából – /api/imdb/refresh): van IMDb ID, és az utolsó ellenőrzés régebbi,
// mint a cím ütemezése. A megjelent cím, amíg nincs értékelése, vagy fél éven belül jelent meg (ilyenkor gyorsan
// változik): naponta; a még meg nem jelent (vagy dátum nélküli): hetente; a többi: 14 naponta. A route
// ugyanezzel válogat. A Metacritic-szám (OMDb) külön ütemben: mcDue.
export const IMDB_REFRESH_DAYS = 14;
const IMDB_FRESH_DAYS = 1;
const IMDB_UPCOMING_DAYS = 7;
const IMDB_FRESH_RELEASE_DAYS = 180;
export function imdbRefreshDays(t, today = budapestToday()) {
  if (!t.release_date || t.release_date > today) return IMDB_UPCOMING_DAYS;
  if (t.imdb_rating == null || t.release_date >= addDays(today, -IMDB_FRESH_RELEASE_DAYS)) return IMDB_FRESH_DAYS;
  return IMDB_REFRESH_DAYS;
}
export const imdbDue = (t, today = budapestToday(), now = Date.now()) =>
  t.imdb_id != null && olderThan(t.imdb_rating_updated_at, imdbRefreshDays(t, today), now);

// Metacritic-szám (OMDb): 14 naponta. A mc_checked_at előtti sorokban (40_mc_checked.sql) az értékelés ideje számít
// – az első adatfájl-frissítés átmásolja.
export const MC_REFRESH_DAYS = 14;
export const mcDue = (t, now = Date.now()) =>
  t.imdb_id != null && olderThan(t.mc_checked_at ?? t.imdb_rating_updated_at, MC_REFRESH_DAYS, now);

// háttérkép: TMDB-azonosítós cím, még nem néztük meg (a route SQL-ben ugyanezt kérdezi:
// backdrop_checked_at is null, tmdb_id not null – azonosító nélkül /movie/null-t kérne, kódaudit #27)
export const backdropDue = (t) => t.tmdb_id != null && t.backdrop_checked_at == null;

// évadok: sorozat TMDB-azonosítóval, még nem vagy 7 napnál régebben ellenőrizve
export const seasonsDue = (t, now = Date.now()) =>
  t.media_type === 'tv' && t.tmdb_id != null && olderThan(t.seasons_checked_at, SEASONS_REFRESH_DAYS, now);

// megjelenési dátumok: meg nem nézett film, tavalyi / idei / jövőbeli (vagy év nélküli), 3 napja nem
// néztük, és a digitális megjelenése nem régebbi 30 napnál (utána már nem változik)
export function releaseDue(t, today = budapestToday(), now = Date.now()) {
  if (t.media_type !== 'movie' || t.status === 'watched' || t.tmdb_id == null) return false; // kódaudit #27
  const year = Number(today.slice(0, 4));
  if (t.release_year != null && t.release_year < year - 1) return false;
  if (t.digital_release && t.digital_release <= addDays(today, -30)) return false;
  return olderThan(t.release_checked_at, RELEASE_RECHECK_DAYS, now);
}

// új rész a franchise TMDB-gyűjteményeiben (terv-3 36): a franchise gyűjteményeit hetente nézzük meg
// (a route SQL-ben ugyanezt kérdezi: collections_checked_at üres vagy régebbi)
export const COLLECTION_PARTS_DAYS = 7;
export const collectionPartsDue = (f, now = Date.now()) => olderThan(f.collections_checked_at, COLLECTION_PARTS_DAYS, now);

// követett színész / rendező új filmje (M4): a személyt hetente nézzük meg (a /api/people/refresh SQL-ben
// ugyanezt kérdezi: checked_at üres vagy régebbi)
export const PEOPLE_DAYS = 7;
export const personDue = (p, now = Date.now()) => olderThan(p.checked_at, PEOPLE_DAYS, now);

// hol nézhető (terv-3 144, a „Hol nézhető?” szűrő): TMDB-azonosítós cím, még nem néztük, vagy a megnézendő /
// folyamatban lévő 7, a megnézett / abbahagyott 30 napnál régebben (a /api/tmdb/watch-providers SQL-ben ugyanezt
// kérdezi: providers_checked_at üres, vagy a státusztól függő napnál régebbi)
export const PROVIDERS_REFRESH_DAYS = 7;
export const PROVIDERS_REFRESH_DONE_DAYS = 30;
export const providersDone = (t) => t.status === 'watched' || t.status === 'dropped';
export const providersDue = (t, now = Date.now()) =>
  t.tmdb_id != null &&
  olderThan(t.providers_checked_at, providersDone(t) ? PROVIDERS_REFRESH_DONE_DAYS : PROVIDERS_REFRESH_DAYS, now);

// a cím TMDB-adatai (terv-3 83 – magyar cím, leírás, borító, műfajok, dátum): meg nem nézett, nem
// abbahagyott cím, havonta; a még meg nem jelent (vagy dátum nélküli) hetente. Az utolsó ellenőrzés
// (details_checked_at) híján a felvétel ideje számít – a felvételkor úgyis friss adat került be.
const DETAILS_REFRESH_DAYS = 30;
const DETAILS_UPCOMING_DAYS = 7;
export function detailsDue(t, today = budapestToday(), now = Date.now()) {
  if (t.tmdb_id == null || t.status === 'watched' || t.status === 'dropped') return false;
  const upcoming = !t.release_date || t.release_date > today;
  return olderThan(t.details_checked_at ?? t.created_at, upcoming ? DETAILS_UPCOMING_DAYS : DETAILS_REFRESH_DAYS, now);
}

// TMDB-gyűjtemény (franchise-javaslathoz, terv-3 35): film, amit még nem néztünk meg; vagy aminek
// nem volt gyűjteménye, tavalyi / idei / jövőbeli (vagy év nélküli), és 30 napja nem néztük – az új
// filmeket a TMDB néha csak később sorolja gyűjteménybe. A route SQL-ben ugyanezt kérdezi.
const COLLECTION_RECHECK_DAYS = 30;
export function collectionDue(t, today = budapestToday(), now = Date.now()) {
  if (t.media_type !== 'movie' || t.tmdb_id == null) return false;
  if (t.collection_checked_at == null) return true;
  if (t.tmdb_collection_id != null) return false;
  if (t.release_year != null && t.release_year < Number(today.slice(0, 4)) - 1) return false;
  return olderThan(t.collection_checked_at, COLLECTION_RECHECK_DAYS, now);
}
