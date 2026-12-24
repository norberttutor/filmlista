// TMDB API hívások – csak route handlerből használható,
// mert a TMDB_READ_TOKEN nem kerülhet a böngészőbe.
import 'server-only'; // kliens-komponensből importálva a build hibát ad (kódaudit #45)

const TMDB_API = 'https://api.themoviedb.org/3';
// egy beragadt TMDB-kérés ne tartsa fel a route-ot (és a kliens háttérfrissítő ciklusát) –
// kódaudit #43; a túllépés „nem érhető el” hibaként jelenik meg (tmdbErrorResponse)
const FETCH_TIMEOUT_MS = 10_000;

class TmdbError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status; // a TMDB HTTP státusza, vagy null, ha nincs token
  }
}

export async function tmdbFetch(path, params = {}) {
  const token = process.env.TMDB_READ_TOKEN;
  if (!token) throw new TmdbError('A TMDB_READ_TOKEN nincs beállítva', null);

  const url = new URL(TMDB_API + path);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new TmdbError(`TMDB ${res.status}: ${await res.text()}`, res.status);
  return res.json();
}

// mint a tmdbFetch, de ha a cím már nincs a TMDB-n (404), null – a háttérfrissítők ilyenkor üres értéket mentenek
export async function tmdbOrNull(path, params) {
  try {
    return await tmdbFetch(path, params);
  } catch (err) {
    if (err.status !== 404) throw err;
    return null;
  }
}

// Egyszerű, memóriában tartott gyorsítótár (a szerverpéldány élete alatt): a ritkán változó
// TMDB-listákhoz (Felfedezés, gyűjtemények), hogy ne kérdezzük le őket minden megnyitáskor.
// A hibát nem tárolja.
const cache = new Map();

// Böngésző-gyorsítótár a nyilvános TMDB-adatot adó GET-válaszokra: a böngésző `seconds` ideig
// kérés nélkül a tárolt választ adja (újranyitott adatlap, Felfedezés). „private”: csak a
// böngésző tárolja (a kérés tokennel megy), a Vercel nem. Hibaválaszra nem kerül.
export const DAY_S = 24 * 60 * 60;
export const HOUR_S = 60 * 60;

// a TMDB „Animáció” műfaja (filmnél és sorozatnál is 16) – az ajánlásokból kimarad (terv-3 60)
export const ANIMATION_GENRE = 16;
export function cachedResponse(body, seconds) {
  return Response.json(body, { headers: { 'Cache-Control': `private, max-age=${seconds}` } });
}

// keep(érték): tárolja-e (pl. a részben hiányos eredményt ne – kódaudit #5)
// Az egyszerre érkező hiányok ugyanazt az egy betöltést várják (pl. a Felfedezés egyszerre kéri a „Most a
// mozikban” sort és a kiemelt sávot – mindkettő ugyanazt a listát tölti); hibánál mindegyik a hibát kapja,
// és a következő kérés újra próbál (kódaudit #29).
const inflight = new Map();
export async function cached(key, ttlMs, load, keep = () => true) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  let pending = inflight.get(key);
  if (!pending) {
    pending = (async () => {
      try {
        const value = await load();
        if (keep(value)) {
          cache.delete(key); // a frissített kulcs a sor végére kerül (a kiszorítás a legrégebbit veszi ki)
          cache.set(key, { value, until: Date.now() + ttlMs });
          if (cache.size > 500) cache.delete(cache.keys().next().value); // a legrégebbi ki
        }
        return value;
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, pending);
  }
  return pending;
}

// A hibát a felhasználónak szóló, magyar üzenetű válasszá alakítja.
export function tmdbErrorResponse(err) {
  console.error(err);

  if (err.status === null || err.status === 401) {
    return Response.json(
      {
        error:
          'A szerveren hiányzik vagy hibás a TMDB_READ_TOKEN. Ellenőrizd a .env.local fájlt (Vercelen: Settings → Environment Variables), majd indítsd újra az appot.',
      },
      { status: 500 }
    );
  }
  if (err.status === 404) {
    return Response.json({ error: 'Ez a cím nem található a TMDB-n.' }, { status: 404 });
  }
  return Response.json(
    { error: 'A TMDB most nem érhető el. Próbáld újra pár perc múlva.' },
    { status: 502 }
  );
}

// A ?type=movie|tv&id=<pozitív egész> paraméterek a címhez tartozó GET route-oknak (átnézés J10).
// Visszaad: { type, id } vagy { bad: 400-as válasz }.
export function titleParams(request) {
  const params = new URL(request.url).searchParams;
  const type = params.get('type');
  const id = Number(params.get('id'));
  if ((type !== 'movie' && type !== 'tv') || !Number.isInteger(id) || id <= 0) {
    return {
      bad: Response.json(
        { error: 'Hibás kérés: a type legyen movie vagy tv, az id pozitív egész szám.' },
        { status: 400 }
      ),
    };
  }
  return { type, id };
}

// Film/sorozat címlogója a TMDB images válaszából (logos tömb): a kompakt (legfeljebb 6:1
// arányú), angol vagy nyelv nélküli, legjobbra szavazott. Visszaad: file_path vagy null.
export function pickLogo(logos) {
  const compact = logos.filter((l) => l.aspect_ratio >= 1 && l.aspect_ratio <= 6);
  const pool = compact.length ? compact : logos;
  const lang = (l) => (l.iso_639_1 === 'en' ? 2 : l.iso_639_1 == null ? 1 : 0);
  return [...pool].sort((a, b) => lang(b) - lang(a) || b.vote_average - a.vote_average)[0]?.file_path ?? null;
}

// Film megjelenési dátumai a TMDB release_dates válaszából (results: országonként): a mozis
// (3 = mozi, ha nincs: 2 = korlátozott) és a digitális (4) bemutató – előbb a magyar, ha nincs,
// az amerikai; országon belül a legkorábbi. Visszaad: { theatrical_release, digital_release }
// ('YYYY-MM-DD' vagy null).
export function pickReleaseDates(results = []) {
  const of = (country, types) => {
    const dates = (results.find((r) => r.iso_3166_1 === country)?.release_dates ?? [])
      .filter((d) => types.includes(d.type) && d.release_date)
      .map((d) => d.release_date.slice(0, 10))
      .sort();
    return dates[0] ?? null;
  };
  const first = (types) => of('HU', types) ?? of('US', types);
  return { theatrical_release: first([3]) ?? first([2]), digital_release: first([4]) };
}

// Szereplők (terv-3 38): a top cast első 3 tagja a TMDB sorrendjében (`order`). Filmnél a credits,
// sorozatnál az aggregate_credits válasza (ott a szerep a roles[0].character).
// a szereplők a TMDB sorrendjében, legfeljebb 20 (terv-3 91: az adatlap az első 3-at mutatja, a többit
// „Összes szereplő (N)”-re)
const CAST_MAX = 20;
export function pickCast(data) {
  return [...(data.cast ?? [])]
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .slice(0, CAST_MAX)
    .map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character ?? c.roles?.[0]?.character ?? null,
      profile_path: c.profile_path ?? null,
    }));
}

// Rendező(k) a film credits válaszából (M4): a crew „Director” tagjai, mindegyik egyszer, legfeljebb 3
export function pickDirectors(data) {
  const seen = new Map();
  for (const c of data.crew ?? []) {
    if (c.job !== 'Director' || seen.has(c.id)) continue;
    seen.set(c.id, { id: c.id, name: c.name, profile_path: c.profile_path ?? null });
  }
  return [...seen.values()].slice(0, 3);
}

// Miből készült (terv-3 159, components/StoryBasis.js) a TMDB kulcsszavaiból (append: keywords; filmnél a tömb neve
// keywords, sorozatnál results). A kulcsszavakat a TMDB felhasználói adják meg: a hiányuk nem jelent semmit.
// Visszaad: a talált kódok ebben a sorrendben, pl. ['real', 'book'].
const BASIS_KEYWORDS = {
  real: [9672], // based on true story
  book: [818, 246466, 15101, 14641], // regény, ifjúsági regény, gyerekkönyv, memoár / önéletrajz
  comic: [9717, 13141, 18712], // képregény, manga, graphic novel
  game: [41645], // videójáték
};
export function pickBasis(data) {
  const ids = new Set((data.keywords?.keywords ?? data.keywords?.results ?? []).map((k) => k.id));
  return Object.keys(BASIS_KEYWORDS).filter((kind) => BASIS_KEYWORDS[kind].some((id) => ids.has(id)));
}

// „Hol nézhető?” a TMDB watch/providers válaszából (az adatok forrása a JustWatch): a
// magyarországi előfizetéses (flatrate) és ingyenes (free, ads) szolgáltatók, a TMDB
// sorrendjében, mindegyik egyszer. Kölcsönzés / vásárlás nincs (Norbi döntése).
// Visszaad: [{ id, name, logo, free }]
export function pickProviders(results = {}) {
  const hu = results.HU ?? {};
  const seen = new Map();
  for (const [list, free] of [[hu.flatrate, false], [hu.free, true], [hu.ads, true]]) {
    for (const p of list ?? []) {
      if (!p.logo_path || seen.has(p.provider_id)) continue;
      seen.set(p.provider_id, {
        id: p.provider_id,
        name: p.provider_name,
        logo: p.logo_path,
        free,
        order: p.display_priority ?? 999,
      });
    }
  }
  return [...seen.values()].sort((a, b) => a.free - b.free || a.order - b.order).map(({ order, ...p }) => p);
}

// a leírás: ha nincs magyar, az angol (append_to_response=translations) – az is jobb a semminél
// (a details és a details-refresh route közös szabálya)
export function pickOverview(data) {
  if (data.overview) return data.overview;
  const english = data.translations?.translations?.find((t) => t.iso_639_1 === 'en');
  return english?.data?.overview || null;
}

// "2021-09-15" → 2021; üres dátumnál null
export function yearOf(date) {
  return date ? Number(date.slice(0, 4)) : null;
}

// Sorozat évadai a TMDB tv/{id} válaszából, a title_seasons tábla oszlopaival. A "0. évad"
// (különkiadások) kimarad; a bejelentett, még meg nem jelent évad air_date-je üres vagy
// jövőbeli – ez is felkerül (a felület "hamarosan" jelzéssel mutatja).
export function pickSeasons(data) {
  return (data.seasons ?? [])
    .filter((s) => s.season_number > 0)
    .map((s) => ({
      season_number: s.season_number,
      name: s.name || null,
      episode_count: s.episode_count ?? null,
      air_date: s.air_date || null,
    }));
}

// Játékidő és a sorozat állapota (terv-3 125, 129) a TMDB movie/{id} vagy tv/{id} válaszából, a titles
// tábla oszlopaival. Sorozatnál a rész hossza: az episode_run_time szinte mindig üres, ezért a legutóbbi
// (ha még nincs: a következő) részé. A series_status a TMDB szövege változatlanul (a kliens fordítja).
export function pickFacts(type, data) {
  if (type === 'movie') return { runtime: data.runtime || null };
  return {
    runtime: data.episode_run_time?.[0] || data.last_episode_to_air?.runtime || data.next_episode_to_air?.runtime || null,
    series_status: data.status || null,
  };
}
