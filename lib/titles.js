import { supabase } from '@/lib/supabase';
import { apiGet, apiPost } from '@/lib/api';
import { backdropDue, budapestToday, collectionDue, collectionPartsDue, imdbDue, mcDue, releaseDue, seasonsDue, detailsDue, providersDue } from '@/lib/refreshDue';
import { reportError } from '@/lib/errorLog';

// Egy cím egyedi kulcsa – ugyanaz, mint az adatbázis egyedi megkötése (user nélkül).
export function titleKey(t) {
  return `${t.media_type}:${t.tmdb_id}`;
}

// Alapállapot: a felületen üresen jelenik meg (nincs "Megnézendő" felirat).
export const DEFAULT_STATUS = 'to_watch';

// "Abbahagyva": csak sorozatnál választható (nem nézi tovább, de a listán marad). Évados
// sorozatnál is kézi: az évadok változása nem írja felül (09_dropped.sql).
export const DROPPED_STATUS = 'dropped';

const isDone = (status) => status === 'watched' || status === DROPPED_STATUS;

// Kiemelés (terv-3 163): priority_at – mikor kapta a cím a zászlót; a lista fölötti „Kiemelt” sáv ezeket mutatja.
// „Megnézve” / „Abbahagyva” állapotra váltáskor lekerül (az adatbázis-trigger is leveszi – 44_kiemeles.sql): az
// állapotváltás mellé adandó mező, vagy null. Így a kiemelés is rögtön eltűnik, és a visszavonás vissza is hozza.
export function unflag(t, status) {
  return t.priority_at && isDone(status) && status !== t.status ? { priority_at: null } : null;
}

// az évadok jelölésénél (ott az adatbázis számolja az állapotot): a művelet előtti és utáni sorból a lekerült kiemelés
// visszaírandó mezője a visszavonáshoz, vagy null
export function lostFlag(before, after) {
  return before.priority_at && after && !after.priority_at ? { priority_at: before.priority_at } : null;
}

// a visszavonáshoz: a módosítás mezőinek mostani értéke. Ha a visszavonás egy kiemelt címet tenne vissza „Megnézve” /
// „Abbahagyva” állapotba, a trigger levenné a kiemelést is – kivéve, ha vele együtt új idő érkezik: ezért 1
// ezredmásodperccel későbbi (a változatlan időt nem különbözteti meg attól, hogy nem küldtünk semmit). A megnézett, mégis
// „Letöltve” jelölt címnél ezt is levenné: a restoreDownloaded írja vissza (az évados sorozaté az évadokból számolódik)
export function undoValues(t, changes) {
  const before = Object.fromEntries(Object.keys(changes).map((k) => [k, t[k] ?? null]));
  if (t.priority_at && isDone(before.status) && !('priority_at' in changes)) {
    before.priority_at = new Date(Date.parse(t.priority_at) + 1).toISOString();
  }
  if (before.status === 'watched' && t.is_downloaded && !t.seasons?.length) before.is_downloaded = true;
  return before;
}

// "Mama" jelző értékei; null = nincs megadva (alapértelmezett)
// „Nem érdekli” (declined): Mama a saját oldalán jelöli (terv-3 13); Norbinál tompán látszik
export const MAMA_OPTIONS = [
  { code: 'interested', name: 'Érdekli' },
  { code: 'declined', name: 'Nem érdekli' },
  { code: 'received', name: 'Megkapta' },
];

export function mamaLabel(code) {
  return MAMA_OPTIONS.find((o) => o.code === code)?.name ?? '';
}

// Van-e értelme a Mama-jelölésnek (terv-3 58): Mama oldala (`mama_list()`) csak a franchise nélküli
// filmeket kínálja; a sorozatnál és a franchise-os címnél csak a már meglévő érték látszik (hogy
// törölhető legyen).
export function mamaApplies(t) {
  return Boolean(t.mama_status) || (t.media_type === 'movie' && t.franchise_id == null);
}

// Külső adatlap: IMDb, ha van IMDb ID, különben TMDB.
export function externalLink(t) {
  if (t.imdb_id) {
    return { href: `https://www.imdb.com/title/${t.imdb_id}/`, site: 'IMDb' };
  }
  if (t.tmdb_id) {
    return { href: `https://www.themoviedb.org/${t.media_type}/${t.tmdb_id}`, site: 'TMDB' };
  }
  return null;
}

const dateFormat = new Intl.DateTimeFormat('hu-HU'); // pl. 2026. 10. 02.

export function formatDate(value) {
  return dateFormat.format(new Date(value));
}

// IMDb-értékelés kijelzéshez: { rating: "8,0", tooltip } vagy null, ha nincs.
export function formatImdb(t) {
  if (t.imdb_rating == null) return null;
  const rating = t.imdb_rating.toLocaleString('hu-HU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const votes = t.imdb_votes ? ` (${t.imdb_votes.toLocaleString('hu-HU')} szavazat)` : '';
  // score: 0–100-as skálán, a jelvény színéhez (terv-3 127)
  return { rating, score: Math.round(t.imdb_rating * 10), tooltip: `IMDb-értékelés: ${rating}${votes}` };
}

// A kritikusok értékelése kijelzéshez (terv-3 127): [{ label: 'MC', text: '79', score, tooltip }] – ha nincs,
// üres. A Metacritic a kritikusok pontszámainak átlaga. (A Rotten Tomatoes-t az OMDb már nem adja – kivéve.)
export function formatCritics(t) {
  const out = [];
  if (t.mc_rating != null) {
    out.push({ label: 'MC', text: String(t.mc_rating), score: t.mc_rating, tooltip: `Metacritic: ${t.mc_rating} / 100 (a kritikusok pontszámainak átlaga)` });
  }
  return out;
}

// Játékidő kijelzéshez (terv-3 129, „D” látványterv): { text: "2 ó 47 p" | "~56 p / rész", tooltip } vagy null.
// Sorozatnál a runtime a legutóbbi rész hossza.
export function formatRuntime(t) {
  if (!t.runtime) return null;
  const h = Math.floor(t.runtime / 60);
  const m = t.runtime % 60;
  const length = [h && `${h} ó`, m && `${m} p`].filter(Boolean).join(' ');
  return t.media_type === 'tv'
    ? { text: `~${length} / rész`, tooltip: 'A legutóbbi rész hossza' }
    : { text: length, tooltip: 'Játékidő' };
}

// A sorozat állapota szavakkal (terv-3 125, „D” látványterv): „Folytatódik · eddig 2 évad”, „Befejeződött ·
// 5 évad”, „Elkaszálták az 1. évad után”, „Készül” – vagy null (film, ismeretlen állapot). Az évadszám a már
// megjelent évadoké (a bejelentett nem számít).
export function seriesStatusText(t) {
  if (t.media_type !== 'tv' || !t.series_status) return null;
  const today = todayDate();
  const aired = (t.seasons ?? []).filter((s) => s.air_date && s.air_date <= today);
  const count = aired.length;
  const last = Math.max(0, ...aired.map((s) => s.season_number));
  switch (t.series_status) {
    case 'Returning Series':
      return count ? `Folytatódik · eddig ${count} évad` : 'Folytatódik';
    case 'Ended':
      return count ? `Befejeződött · ${count} évad` : 'Befejeződött';
    case 'Canceled':
      // névelő: „az” az 1. („egy”) és az 5-tel kezdődők („öt”, „ötven…”) előtt; a 10–19. „tíz…”, ott „a”
      return last ? `Elkaszálták ${last === 1 || /^5/.test(String(last)) ? 'az' : 'a'} ${last}. évad után` : 'Elkaszálták';
    case 'In Production':
    case 'Planned':
    case 'Pilot':
      return 'Készül';
    default:
      return null;
  }
}

// A háttérfrissítések (lent) csak akkor hívják a szervert, ha a betöltött listában (titles) van esedékes cím – a
// szabályok a lib/refreshDue.js-ben, a route-ok is azokat használják (terv-3 34, E2): a legtöbb betöltésnél semmi nem
// esedékes, így nincs fölösleges szerverhívás. isCancelled(): a hívó már nem kéri (kilépett / újratöltött) – a
// következő kör elmarad (kódaudit #30; korábban kilépés után is futottak, 401-es hibákkal).

// A közös menet: a route-ot adagonként hívja (legfeljebb rounds kör), amíg marad esedékes és van frissített sor; az
// onUpdated a frissített sorokat kapja. Visszaadja a számukat.
async function refreshRounds(path, rounds, onUpdated, isCancelled) {
  let count = 0;
  for (let round = 0; round < rounds; round++) {
    if (isCancelled()) break;
    const { updated, remaining } = await apiPost(path);
    count += updated.length;
    if (updated.length > 0) onUpdated(updated);
    if (!remaining || updated.length === 0) break;
  }
  return count;
}

// Háttérben pótolja / frissíti az IMDb-értékeléseket (az IMDb adatfájljából) és a Metacritic-számot (OMDb, a
// szerver 25-ösével kéri); onUpdated a frissített mezőket kapja: [{ id, updated_at, imdb_rating?, imdb_votes?,
// imdb_rating_updated_at?, mc_rating?, mc_checked_at? }].
export async function refreshImdbRatings(titles, onUpdated, isCancelled = () => false) {
  const today = budapestToday();
  if (!titles.some((t) => imdbDue(t, today) || mcDue(t))) return;
  await refreshRounds('/api/imdb/refresh', 10, onUpdated, isCancelled);
}

// Hiányzó háttérképek pótlása a háttérben (a szerver 40-esével dolgozik); onUpdated a
// frissített mezőket kapja: [{ id, backdrop_path, backdrop_checked_at }].
export async function refreshBackdrops(titles, onUpdated, isCancelled = () => false) {
  if (!titles.some(backdropDue)) return;
  await refreshRounds('/api/tmdb/backdrops', 30, onUpdated, isCancelled);
}

// Hol nézhető a háttérben (terv-3 144, a „Hol nézhető?” szűrő; /api/tmdb/watch-providers, adagonként): csak ha a
// betöltött listában van esedékes (lib/refreshDue.js providersDue). onUpdated: [{ id, watch_providers, providers_checked_at }].
export async function refreshWatchProviders(titles, onUpdated, isCancelled = () => false) {
  if (!titles.some((t) => providersDue(t))) return;
  await refreshRounds('/api/tmdb/watch-providers', 30, onUpdated, isCancelled);
}

// A címek TMDB-adatai a háttérben (terv-3 83, /api/tmdb/details-refresh, adagonként): csak ha a betöltött
// listában van esedékes (lib/refreshDue.js detailsDue).
// onUpdated: a változott címek teljes sora; onChecked: a csak ellenőrzöttek { id, updated_at, details_checked_at } (R29)
export async function refreshDetails(titles, onUpdated, onChecked, isCancelled = () => false) {
  const today = budapestToday();
  if (!titles.some((t) => detailsDue(t, today))) return;
  for (let round = 0; round < 15; round++) {
    if (isCancelled()) break;
    const { updated, checked = [], remaining } = await apiPost('/api/tmdb/details-refresh');
    if (updated.length > 0) onUpdated(updated);
    if (checked.length > 0) onChecked(checked);
    if (!remaining) break;
  }
}

// egy cím frissítése kézzel (az adatlap „Frissítés a TMDB-ről” linkje) → { row, changed, gone }
export function refreshTitleDetails(id) {
  return apiPost('/api/tmdb/details-refresh', { id });
}

// A filmek TMDB-gyűjteménye a háttérben (/api/tmdb/title-collections, adagonként) – a
// franchise-javaslathoz (terv-3 35). onUpdated: [{ id, tmdb_collection_id, collection_checked_at }].
export async function refreshTitleCollections(titles, onUpdated, isCancelled = () => false) {
  const today = budapestToday();
  if (!titles.some((t) => collectionDue(t, today))) return;
  await refreshRounds('/api/tmdb/title-collections', 40, onUpdated, isCancelled);
}

// Új rész a franchise-ok TMDB-gyűjteményeiben (terv-3 36, /api/tmdb/collection-parts, adagonként):
// csak ha van esedékes franchise (hetente). Visszaadja az új értesítések számát.
export async function refreshCollectionParts(franchises, isCancelled = () => false) {
  if (!franchises.some((f) => collectionPartsDue(f))) return 0;
  let count = 0;
  for (let round = 0; round < 10; round++) {
    if (isCancelled()) break;
    const { notified, remaining } = await apiPost('/api/tmdb/collection-parts');
    count += notified;
    if (!remaining) break;
  }
  return count;
}

// Filmek megjelenési dátumai a háttérben (/api/tmdb/releases, adagonként): a még meg nem
// nézett tavalyi / idei / jövőbeli filmekhez, 3 naponta. Visszaadja a frissített sorok számát.
export async function refreshReleases(titles, onUpdated, isCancelled = () => false) {
  const today = budapestToday();
  if (!titles.some((t) => releaseDue(t, today))) return 0;
  return refreshRounds('/api/tmdb/releases', 30, onUpdated, isCancelled);
}

// a /api/tmdb/details válaszának változata: a böngésző egy óráig tárolja a választ, ezért a mezők
// változásakor emeld (2: release_date – terv-3 55; 3: runtime, series_status – terv-3 125, 129; 4: rt_rating,
// mc_rating – terv-3 127; 5: watch_providers, providers_checked_at – terv-3 144; 6: rt_rating kivéve – az OMDb
// már nem adja; 7: mc_checked_at, OMDb-értékelés nélkül az imdb_rating_updated_at üres – az IMDb adatfájlja pótolja)
export const DETAILS_V = 7;
// a többi, a böngészőben egy napig tárolt TMDB-válasz változata – a válasz (szűrés, mezők) változásakor emeld;
// minden kérő hely innen veszi, így az előtöltés és az adatlap ugyanazt az URL-t kéri (átnézés J10)
// credits: 2026-10-12 – 20 szereplő (91), M4 – a rendező is; 4: basis (159); a TitleEditor és a lib/prefetch.js
export const CREDITS_V = 4;
// similar: 2026-10-07 – 2000 utáni, 6,0+; 2026-10-12 – animáció nélkül; a SimilarTitles és a Discover
export const SIMILAR_V = 3;

// Megjelenés szerinti rendezési kulcs (ISO dátum szövegként; terv-3 55): előbb a TMDB elsődleges
// dátuma (release_date – film: világpremier, sorozat: az első rész), aztán a mozis / digitális,
// sorozatnál az 1. évad dátuma; ha csak az év ismert, az év végére kerül ("2008-12-32" minden
// 2008-as dátum után, 2009 előtt áll); semmi: null. Évadnál (season) az évad dátuma. A fő lista
// rendezése és a nézési sorrend (lib/watchOrder.js) is ezt használja.
export function releaseKey(t, season = null) {
  if (season) return season.air_date ?? null;
  const date =
    t.release_date ?? t.theatrical_release ?? t.digital_release ?? (t.media_type === 'tv' ? t.seasons?.[0]?.air_date : null);
  if (date) return date;
  return t.release_year ? `${t.release_year}-12-32` : null;
}

const CINEMA_WINDOW_DAYS = 120; // a mozis bemutató után ennyi ideig várjuk a digitális dátumot

// A még meg nem jelent film állapota (a szaggatott kerethez és a jelvényhez), vagy null, ha
// megjelent (illetve sorozat / megnézett). { kind: 'soon', date, year } – a moziba sem került
// még (vagy csak digitálisan jön); { kind: 'cinema', digital } – moziban már, digitálisan még
// nem (a digitális dátum, ha ismert). Dátum nélkül az évből: jövőbeli év (vagy nincs év) → soon.
export function releaseState(t, today = todayDate()) {
  if (t.media_type !== 'movie' || t.status === 'watched') return null;
  const th = t.theatrical_release;
  const dg = t.digital_release;
  if (dg && dg <= today) return null;
  if (th && th > today) return { kind: 'soon', date: th };
  if (dg) return th ? { kind: 'cinema', digital: dg } : { kind: 'soon', date: dg };
  if (th) {
    const since = (Date.parse(today) - Date.parse(th)) / 864e5;
    return since <= CINEMA_WINDOW_DAYS ? { kind: 'cinema', digital: null } : null;
  }
  const year = Number(today.slice(0, 4));
  if (t.release_year == null || t.release_year > year) return { kind: 'soon', year: t.release_year };
  return null;
}

// "okt. 15." (idén) / "2027. márc. 3."
export function formatReleaseDate(iso, today = todayDate()) {
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return new Date(`${iso}T12:00:00`).toLocaleDateString('hu-HU', {
    ...(sameYear ? {} : { year: 'numeric' }),
    month: 'short',
    day: 'numeric',
  });
}

// a jelvény szövege részenként: { word: "Hamarosan" | "Moziban", when: "okt. 15." | "2027" | null,
// sub: "digitálisan: nov. 20." | null } – egyben: „Hamarosan · okt. 15.”, „Moziban · digitálisan: …”
export function releaseLabel(state) {
  if (!state) return null;
  if (state.kind === 'cinema') {
    return { word: 'Moziban', when: null, sub: `digitálisan: ${state.digital ? formatReleaseDate(state.digital) : 'még nincs dátum'}` };
  }
  if (state.kind === 'season') {
    // telefonon rövidebben (short): idén a nap, más évben csak az év
    const when = state.date ? formatReleaseDate(state.date) : 'hamarosan';
    const sameYear = state.date?.slice(0, 4) === todayDate().slice(0, 4);
    const short = state.date && !sameYear ? state.date.slice(0, 4) : when;
    return { word: `${state.season}. évad`, when, short, sub: null };
  }
  const when = state.date ? formatReleaseDate(state.date) : state.year ? String(state.year) : null;
  return { word: 'Hamarosan', when, sub: null };
}

// a sorozat legkorábbi bejelentett (még meg nem jelent vagy dátum nélküli) évada (terv-3 84):
// { kind: 'season', season, date } / null; abbahagyott sorozatnál nincs, a megnézettnél van
// (épp ott érdekes, hogy jön a folytatás)
export function nextSeason(t, today = todayDate()) {
  if (t.media_type !== 'tv' || t.status === DROPPED_STATUS || !t.seasons?.length) return null;
  let next = null;
  for (const s of t.seasons) {
    if (seasonAired(s, today)) continue;
    if (!next || s.season_number < next.season_number) next = s;
  }
  return next && { kind: 'season', season: next.season_number, date: next.air_date ?? null };
}

// Hiányzó franchise-logók lekérése (a szerver a franchise első filmjének logóját keresi):
// [{ id, logo_path }]
export async function refreshFranchiseLogos() {
  const { updated } = await apiPost('/api/franchises/logos');
  return updated;
}

// mai dátum YYYY-MM-DD formában, budapesti idő szerint (a svéd formátum pont ilyen) – a szerveren
// (a megosztott sorrend oldala, Vercel: UTC) is, hogy éjfél után a ma megjelenő évad ne
// „Bejelentve” legyen (kódaudit #31)
export function todayDate() {
  return budapestToday();
}

// egy időpont (pl. created_at) napja YYYY-MM-DD formában, budapesti idő szerint
export function budapestDay(iso) {
  return iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' }) : null;
}

function saveError(error) {
  reportError(error);
  return new Error(
    'Nem sikerült menteni a címet. Ellenőrizd az internetkapcsolatot, és próbáld újra.'
  );
}

// Keresési találat felvétele a listára.
// Visszaadja az új sort a titles_with_genres nézetből, ahogy a lista is használja.
// details: a /api/tmdb/details már lekérdezett válasza (az előnézeti adatlapé), ha van – akkor
// nem kérdezzük le újra. watched (terv-3 80, „Már láttam”): megnézettként kerül fel (ma); sorozatnál a már
// megjelent évadok megnézettek (a sorozat állapotát az adatbázis számolja), a bejelentettek nem.
// franchise_id: már a beszúráskor ebbe a franchise-ba kerül (a gyűjtemény-ablak – egy lépésben, így
// nem maradhat a listán franchise nélkül, ha a második mentés elbukna; kódaudit #16).
export async function addTitle(item, details = null, options = {}) {
  const row = await insertTitle(item, details, options);
  added.set(titleKey(row), Date.now());
  return row;
}

// a most felvett címek (kulcs → időpont): a „✓ A listán” pipája ezeknél rajzolódik meg (terv-3 134, OnList)
const added = new Map();
const FRESH_MS = 3000;

export function justAdded(item) {
  const at = added.get(titleKey(item));
  return at != null && Date.now() - at < FRESH_MS;
}

async function insertTitle({ media_type, tmdb_id }, details, { watched = false, franchise_id = null }) {
  // épp törölt, még visszavonható cím: a törlés visszavonása, a meglévő sor jön vissza
  const pending = pendingDeletes.get(titleKey({ media_type, tmdb_id }));
  if (pending) {
    pending.cancel();
    const row = await fetchTitleRow(pending.id);
    const changes = {
      ...(watched && row.status !== 'watched' && !row.seasons?.length && {
        status: 'watched',
        watched_at: todayDate(),
        is_downloaded: false,
      }),
      ...(franchise_id && row.franchise_id !== franchise_id && { franchise_id }),
    };
    return Object.keys(changes).length ? updateTitle(row.id, changes) : row;
  }
  const today = todayDate();

  const { genres, seasons = [], ...title } =
    details ?? (await apiGet('/api/tmdb/details', { type: media_type, id: tmdb_id, v: DETAILS_V }));

  // 1. műfajok: a TMDB ID a kulcs, a név magyarul frissül
  if (genres.length > 0) {
    const { error } = await supabase.from('genres').upsert(genres);
    if (error) throw saveError(error);
  }

  // 2. maga a cím (user_id és status az adatbázis alapértéke); sorozatnál az évadok most
  //    kerülnek fel, a háttérfrissítés csak egy hét múlva nézi meg újra őket
  const { data: inserted, error: insertError } = await supabase
    .from('titles')
    .insert({
      ...title,
      ...(media_type === 'tv' && { seasons_checked_at: new Date().toISOString() }),
      ...(franchise_id && { franchise_id }),
      // évadok nélkül maga a cím megnézett; évadosnál az évadokból számolódik
      ...(watched && !seasons.length && { status: 'watched', watched_at: today }),
    })
    .select('id')
    .single();
  if (insertError) {
    if (insertError.code === '23505') throw new Error('Ez a cím már a listádon van.');
    throw saveError(insertError);
  }

  // 3. cím ↔ műfaj kapcsolatok és a sorozat évadai; ha nem sikerül, a címet is
  //    visszavonjuk, hogy ne maradjon félig mentett sor
  const undo = async (error) => {
    const { error: undoError } = await supabase.from('titles').delete().eq('id', inserted.id);
    if (!undoError) return saveError(error);
    // a visszavonás sem sikerült: a cím műfajok / évadok nélkül a listán maradt (kódaudit #25)
    reportError(error, undoError);
    return new Error(
      'A cím csak félig mentődött (műfajok vagy évadok nélkül). Frissítsd az oldalt (F5), töröld a címet, és vedd fel újra.'
    );
  };
  if (genres.length > 0) {
    const { error } = await supabase
      .from('title_genres')
      .insert(genres.map((g) => ({ title_id: inserted.id, genre_id: g.id })));
    if (error) throw await undo(error);
  }
  if (seasons.length > 0) {
    // a már megjelent évadokról nem kell értesítés, csak a bejelentettek megjelenéséről
    const { error } = await supabase
      .from('title_seasons')
      .insert(
        seasons.map((s) => ({
          title_id: inserted.id,
          ...s,
          aired_notified: seasonAired(s),
          ...(watched && seasonAired(s, today) && { status: 'watched', watched_at: today }),
        }))
      );
    if (error) throw await undo(error);
  }

  // a záró lekérés: a cím már felkerült – egy újrapróbálás, utána ezt mondjuk (ne „nem sikerült”-et,
  // mert az újbóli felvétel „már a listádon van”-nal bukna el – kódaudit #25)
  try {
    return await fetchTitleRow(inserted.id);
  } catch {
    await new Promise((r) => setTimeout(r, 800));
    try {
      return await fetchTitleRow(inserted.id);
    } catch {
      throw new Error('A cím felkerült a listádra, de a lista nem frissült. Frissítsd az oldalt (F5).');
    }
  }
}

// ---------- Évadok (sorozatoknál) ----------
// A sorozat állapotát, "Letöltve" jelzőjét és megnézési dátumát az adatbázis számolja az
// évadokból (trigger); minden évadművelet a sorozat friss sorát adja vissza a nézetből.

// kattintásra: üres → Folyamatban → Megnézve → üres
export const NEXT_SEASON_STATUS = { to_watch: 'watching', watching: 'watched', watched: 'to_watch' };

// Megjelent-e már az évad; a bejelentett (jövőbeli vagy dátum nélküli) nem jelölhető.
export function seasonAired(season, today = todayDate()) {
  return season.air_date != null && season.air_date <= today;
}

function seasonError(error) {
  reportError(error);
  return new Error(
    'Nem sikerült menteni az évadot. Ellenőrizd az internetkapcsolatot, és próbáld újra.'
  );
}

// Évadok visszaállítása (visszavonás): [{ season_number, status, is_downloaded }]
async function writeSeasons(titleId, seasons) {
  const groups = new Map();
  for (const s of seasons) {
    const key = `${s.status}|${s.is_downloaded}`;
    groups.set(key, [...(groups.get(key) ?? []), s.season_number]);
  }
  for (const [key, numbers] of groups) {
    const [status, downloaded] = key.split('|');
    const { error } = await supabase
      .from('title_seasons')
      .update({ status, is_downloaded: downloaded === 'true' })
      .eq('title_id', titleId)
      .in('season_number', numbers);
    if (error) throw seasonError(error);
  }
}

const snapshot = (title, numbers) =>
  title.seasons
    .filter((s) => numbers.includes(s.season_number))
    .map(({ season_number, status, is_downloaded }) => ({ season_number, status, is_downloaded }));

// Egy évad állapota. Megnézettre állításkor az előtte lévő, még üres (megjelent) évadok is
// megnézettek lesznek. Visszaad: { row, filled: [kitöltött évadszámok], previous } – a
// previous-szal a restoreSeasons() visszavonja.
export async function setSeasonStatus(title, seasonNumber, status) {
  const filled =
    status === 'watched'
      ? title.seasons
          .filter((s) => s.season_number < seasonNumber && s.status === 'to_watch' && seasonAired(s))
          .map((s) => s.season_number)
      : [];
  const numbers = [seasonNumber, ...filled];
  const previous = snapshot(title, numbers);
  const { error } = await supabase
    .from('title_seasons')
    .update({ status })
    .eq('title_id', title.id)
    .in('season_number', numbers);
  if (error) throw seasonError(error);
  return { row: await fetchTitleRow(title.id), filled, previous };
}

// "Mind megnézve": minden megjelent évad megnézett lesz (visszavonható, mint fent)
export async function markAllSeasonsWatched(title) {
  const numbers = title.seasons
    .filter((s) => seasonAired(s) && s.status !== 'watched')
    .map((s) => s.season_number);
  const previous = snapshot(title, numbers);
  if (numbers.length > 0) {
    const { error } = await supabase
      .from('title_seasons')
      .update({ status: 'watched' })
      .eq('title_id', title.id)
      .in('season_number', numbers);
    if (error) throw seasonError(error);
  }
  return { row: await fetchTitleRow(title.id), filled: numbers, previous };
}

// changes: a cím visszaírandó saját mezői is (az „Abbahagyva”, a lekerült kiemelés – lostFlag), ha vannak
export async function restoreSeasons(titleId, previous, changes = null) {
  await writeSeasons(titleId, previous);
  return Object.keys(changes ?? {}).length ? updateTitle(titleId, changes) : fetchTitleRow(titleId);
}

export async function setSeasonDownloaded(titleId, seasonNumber, value) {
  const { error } = await supabase
    .from('title_seasons')
    .update({ is_downloaded: value })
    .eq('title_id', titleId)
    .eq('season_number', seasonNumber);
  if (error) throw seasonError(error);
  return fetchTitleRow(titleId);
}

// Kézi "+ Évad": a következő évadszám, mai megjelenéssel (ha a TMDB még nem tud róla;
// a háttérfrissítés később pontosítja a nevét és a dátumát)
export async function addSeason(title) {
  const next = Math.max(0, ...title.seasons.map((s) => s.season_number)) + 1;
  const { error } = await supabase
    .from('title_seasons')
    .insert({ title_id: title.id, season_number: next, air_date: todayDate(), aired_notified: true });
  // 23505: az évad már megvan (dupla kattintás, vagy közben máshol került fel) – a friss sor mutatja
  if (error && error.code !== '23505') throw seasonError(error);
  return fetchTitleRow(title.id);
}

// Az utolsó évad törlése (pl. tévesen hozzáadott évad). Ha a TMDB-n is szerepel, a heti
// háttérfrissítés üresen visszahozza. A sorozat állapota a maradékból számolódik újra.
export async function removeLastSeason(title) {
  const last = Math.max(...title.seasons.map((s) => s.season_number));
  const { error } = await supabase
    .from('title_seasons')
    .delete()
    .eq('title_id', title.id)
    .eq('season_number', last);
  if (error) throw seasonError(error);
  return fetchTitleRow(title.id);
}

// Hiányzó / egy hétnél régebbi évadadatok pótlása a háttérben (a szerver 10-esével
// dolgozik); onUpdated a frissített sorokat kapja (titles_with_genres).
// Visszaadja a frissített sorok számát.
export async function refreshSeasons(titles, onUpdated, isCancelled = () => false) {
  if (!titles.some((t) => seasonsDue(t))) return 0;
  return refreshRounds('/api/tmdb/seasons', 10, onUpdated, isCancelled);
}

// Egy cím friss sora csendben: a sor, vagy null (hibánál / ha már nincs) – pl. a törlés visszavonása után (R17)
export async function freshTitleRow(id) {
  const { data, error } = await supabase.from('titles_with_genres').select('*').eq('id', id).maybeSingle();
  if (error) console.warn('A cím frissítése sikertelen:', error.message);
  return data ?? null;
}

// Egy cím friss sora a titles_with_genres nézetből (status_name, genres is benne van).
async function fetchTitleRow(id) {
  const { data, error } = await supabase
    .from('titles_with_genres')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    reportError(error);
    throw new Error('A módosítás mentve, de a lista nem frissült. Frissítsd az oldalt (F5).');
  }
  // közben máshol (pl. másik lapon) törölték: a módosítás sem mentődött (kódaudit #50)
  if (!data) {
    throw new Error('Ez a cím már nincs a listádon (talán máshol törölted). Frissítsd az oldalt (F5).');
  }
  return data;
}

// A „Megnézve” visszaállításakor (undoValues) a „Letöltve” visszaírása, külön kérésben: a trigger az állapot váltásakor
// akkor is leveszi, ha ugyanaz a kérés írná (06_watched_clears_downloaded.sql).
const needsDownloaded = (changes) => changes.status === 'watched' && changes.is_downloaded === true;
async function restoreDownloaded(ids) {
  const { error } = await supabase.from('titles').update({ is_downloaded: true }).in('id', ids);
  if (!error) return;
  reportError(error);
  throw new Error('Az állapot mentve, de a „Letöltve” jelölés nem. Frissítsd az oldalt (F5), és jelöld be újra.');
}

// Saját adatok módosítása (status, is_downloaded, mama_status, franchise_id, my_rating,
// notes, watched_at, priority_at).
// Visszaadja a frissített sort a nézetből.
export async function updateTitle(id, changes) {
  const { error } = await supabase.from('titles').update(changes).eq('id', id);
  if (error) {
    reportError(error);
    throw new Error(
      'Nem sikerült menteni a módosítást. Ellenőrizd az internetkapcsolatot, és próbáld újra.'
    );
  }
  if (needsDownloaded(changes)) await restoreDownloaded([id]);
  return fetchTitleRow(id);
}

// Javasolt franchise-ok hozzárendelése egyben (terv-3 35): items = [{ id, franchise_id }];
// franchise-onként egy módosítás, a friss sorokat adja vissza.
export async function assignFranchises(items) {
  const groups = new Map();
  for (const { id, franchise_id } of items) groups.set(franchise_id, [...(groups.get(franchise_id) ?? []), id]);
  for (const [franchise_id, ids] of groups) {
    const { error } = await supabase.from('titles').update({ franchise_id }).in('id', ids);
    if (error) {
      reportError(error);
      throw new Error('Nem sikerült a hozzárendelés. Próbáld újra; ha továbbra sem megy, frissítsd az oldalt (F5).');
    }
  }
  const { data, error } = await supabase
    .from('titles_with_genres')
    .select('*')
    .in('id', items.map((i) => i.id));
  if (error) {
    reportError(error);
    throw new Error('A hozzárendelés mentve, de a lista nem frissült. Frissítsd az oldalt (F5).');
  }
  return data;
}

// Új franchise felvétele; visszaadja: { id, name }.
export async function createFranchise(name) {
  const { data, error } = await supabase
    .from('franchises')
    .insert({ name })
    .select('id, name')
    .single();
  if (error) {
    if (error.code === '23505') throw new Error('Ilyen nevű franchise már van.');
    reportError(error);
    throw new Error('Nem sikerült menteni a franchise-t. Próbáld újra pár másodperc múlva.');
  }
  return data;
}

// Franchise átnevezése; visszaadja: { id, name }. A cím-hozzárendelések és a logó maradnak.
export async function renameFranchise(id, name) {
  const { data, error } = await supabase
    .from('franchises')
    .update({ name })
    .eq('id', id)
    .select('id, name')
    .single();
  if (error) {
    if (error.code === '23505') throw new Error('Ilyen nevű franchise már van.');
    reportError(error);
    throw new Error('Nem sikerült átnevezni a franchise-t. Próbáld újra pár másodperc múlva.');
  }
  return data;
}

// A franchise-hoz kézzel hozzárendelt TMDB-gyűjtemények (13_franchise_collections.sql);
// visszaadja: { id, tmdb_collection_ids }.
export async function setFranchiseCollections(id, collectionIds) {
  const { data, error } = await supabase
    .from('franchises')
    .update({ tmdb_collection_ids: collectionIds })
    .eq('id', id)
    .select('id, tmdb_collection_ids')
    .single();
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült menteni a gyűjteményt. Próbáld újra pár másodperc múlva.');
  }
  return data;
}

// A franchise logójának kézi választása (átnézés J8): a TMDB-logó útvonala, vagy '' – „Csak a név” (logó nélkül;
// az automatikus logókeresés csak az üres – null – logójúakat nézi, így egyiket sem írja felül). { id, logo_path }.
export async function setFranchiseLogo(id, logoPath) {
  const { data, error } = await supabase
    .from('franchises')
    .update({ logo_path: logoPath, logo_checked_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, logo_path')
    .single();
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült menteni a logót. Próbáld újra pár másodperc múlva.');
  }
  return data;
}

// Saját értékelések tömeges beírása (IMDb-importból): [{ id, to }].
// Csillagértékenként egy kérés, így legfeljebb 10, akárhány címről van szó.
export async function applyMyRatings(changes) {
  const idsByRating = new Map();
  for (const c of changes) idsByRating.set(c.to, [...(idsByRating.get(c.to) ?? []), c.id]);
  for (const [rating, ids] of idsByRating) {
    const { error } = await supabase.from('titles').update({ my_rating: rating }).in('id', ids);
    if (error) {
      reportError(error);
      throw new Error(
        'Nem sikerült beírni az értékeléseket. Próbáld újra; a már beírtak megmaradnak.'
      );
    }
  }
}

// Franchise törlése; az adatbázis minden címnél üresre állítja (on delete set null).
export async function deleteFranchise(id) {
  const { error } = await supabase.from('franchises').delete().eq('id', id);
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült törölni a franchise-t. Próbáld újra pár másodperc múlva.');
  }
}

// A visszavonható (még az adatbázisban lévő) törlések: titleKey → { id, cancel }. Ha a 8 mp
// alatt ugyanazt a címet újra felveszed, az addTitle nem próbál új sort beszúrni (az egyedi
// kulcs miatt „Ez a cím már a listádon van.” lenne), hanem visszavonja a törlést – mintha a
// „Visszavonás”-ra kattintottál volna (kódaudit #22). A Watchlist.requestDelete tartja karban.
const pendingDeletes = new Map();

export function registerPendingDelete(title, cancel) {
  pendingDeletes.set(titleKey(title), { id: title.id, cancel });
}

export function unregisterPendingDelete(title) {
  const key = titleKey(title);
  if (pendingDeletes.get(key)?.id === title.id) pendingDeletes.delete(key);
}

// függő törlésű-e a cím (az élő szinkron – terv-3 86 – ne hozza vissza a listára)
export function isPendingDelete(id) {
  for (const p of pendingDeletes.values()) if (p.id === id) return true;
  return false;
}

// kilépéskor (a függő törlések elmaradnak, lásd clearToasts)
export function clearPendingDeletes() {
  pendingDeletes.clear();
}

// mentés visszaállítása után (B7): a függő törlések elmaradnak (a sávjuk is eltűnik) – különben a lejáratkor a
// visszaállított címet törölnék
export function cancelPendingDeletes() {
  for (const p of [...pendingDeletes.values()]) p.cancel();
  pendingDeletes.clear();
}

// Törlés a listáról; a műfaj-hozzárendelések az adatbázisban automatikusan törlődnek.
export async function deleteTitle(id) {
  const { error } = await supabase.from('titles').delete().eq('id', id);
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült törölni a címet. Próbáld újra pár másodperc múlva.');
  }
}

// ---------- Tömeges szerkesztés (terv-3 145) ----------
const BATCH = 200; // ennyi azonosító egy kérésben (a szűrő az URL-be kerül)

function inBatches(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += BATCH) out.push(ids.slice(i, i + BATCH));
  return out;
}

// groups = [{ ids, changes }]: csoportonként (azonos módosítás) egy kérés, utána a friss sorok egyben. Nem dob;
// visszaad: { saved: a mentett címek azonosítói (Set), rows: Map(id → friss sor) vagy null, ha a friss sorok nem
// jöttek, error: az első hiba (mentés vagy lekérés) vagy null }. A közben máshol törölt cím hiányzik a Map-ből.
export async function updateTitlesBatch(groups) {
  const saved = new Set();
  let failed = null;
  try {
    for (const { ids, changes } of groups) {
      for (const part of inBatches(ids)) {
        const { error } = await supabase.from('titles').update(changes).in('id', part);
        if (error) {
          reportError(error);
          throw new Error('Nem minden módosítás mentődött. Próbáld újra; ha továbbra sem megy, frissítsd az oldalt (F5).');
        }
        for (const id of part) saved.add(id);
        if (needsDownloaded(changes)) await restoreDownloaded(part);
      }
    }
  } catch (err) {
    failed = err;
  }
  let rows = new Map();
  for (const part of inBatches([...new Set(groups.flatMap((g) => g.ids))])) {
    const { data, error } = await supabase.from('titles_with_genres').select('*').in('id', part);
    if (error) {
      reportError(error);
      rows = null;
      failed ??= new Error('A módosítás mentve, de a lista nem frissült. Frissítsd az oldalt (F5).');
      break;
    }
    for (const row of data) rows.set(row.id, row);
  }
  return { saved, rows, error: failed };
}

// Több cím friss sora egyszerre (a tömeges törlés visszavonása után): Map(id → sor), hibánál null
export async function freshTitleRows(ids) {
  const rows = new Map();
  for (const part of inBatches(ids)) {
    const { data, error } = await supabase.from('titles_with_genres').select('*').in('id', part);
    if (error) {
      console.warn('A címek frissítése sikertelen:', error.message);
      return null;
    }
    for (const row of data) rows.set(row.id, row);
  }
  return rows;
}

// Több cím törlése egyszerre (a tömeges törlés visszavonási ideje után). Hibánál a dobott hiba `deleted` mezője a
// már törölt címek azonosítói (azok ne kerüljenek vissza a listára)
export async function deleteTitles(ids) {
  const deleted = [];
  for (const part of inBatches(ids)) {
    const { error } = await supabase.from('titles').delete().in('id', part);
    if (error) {
      reportError(error);
      throw Object.assign(new Error('Nem sikerült törölni a címeket. Próbáld újra pár másodperc múlva.'), { deleted });
    }
    deleted.push(...part);
  }
}
