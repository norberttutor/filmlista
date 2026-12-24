// Külső adatforrások figyelése: megvannak-e a TMDB és az OMDb válaszában azok a mezők, amelyekre az app épít.
// Az OMDb egyszer csendben elhagyta a Rotten Tomatoes-értéket – ez csak a tesztkörből derült ki. Néhány ismert
// próbacímen nézi (ezeknél minden adatnak meg kell lennie); a hiányt a kliens a ⋮ „Hibák” naplóba írja
// (lib/sourceCheck.js, 38_source_errors.sql). Kérés: 4 TMDB + 1 OMDb + az IMDb adatfájlja (a frissítővel közös, 6 óráig
// tárolt letöltés – lib/server/imdbDataset.js).
import 'server-only';
import { tmdbFetch, pickBasis, pickCast, pickDirectors, pickFacts, pickReleaseDates, pickSeasons } from '@/lib/server/tmdb';
import { omdbEnabled, fetchImdbRating } from '@/lib/server/omdb';
import { imdbDatasetRatings } from '@/lib/server/imdbDataset';

// a próbacímek: régóta meglévő, sok adattal rendelkező címek (a magyar leírás, a HU-szolgáltató is megvan)
const MOVIE = { id: 693134, imdb: 'tt15239678', name: 'Dűne: Második rész' };
const TV = { id: 100088, name: 'The Last of Us' };
const PERSON = { id: 1190668, name: 'Timothée Chalamet' };

// ideiglenes hiba (nincs net, időtúllépés, 5xx, napi keret): aznap még újra próbálható, nem a forrás változása
class Transient extends Error {}

async function tmdb(path, params) {
  try {
    return await tmdbFetch(path, params);
  } catch (err) {
    // 401 / 404: a kulcs vagy a végpont változott – ez jelzendő; a többi ideiglenes
    if (err.status === 401 || err.status === 404 || err.status === null) throw err;
    throw new Transient(err.message);
  }
}

// Visszaad: { problems: [szöveg], incomplete } – incomplete: valamelyik forrás most nem volt elérhető (aznap újra)
export async function checkSources() {
  const problems = [];
  let incomplete = false;
  const missing = (source, what, sample) =>
    problems.push(`${source}: ${what} (próbacím: ${sample}). Az app ezt az adatot nem kapja meg – szólj Claude-nak.`);

  const run = async (source, fn) => {
    try {
      await fn();
    } catch (err) {
      if (err instanceof Transient) incomplete = true;
      else problems.push(`${source}: a kérés hibát adott (${String(err.message).slice(0, 160)}). Szólj Claude-nak.`);
    }
  };

  await Promise.all([
    run('TMDB – film', async () => {
      const d = await tmdb(`/movie/${MOVIE.id}`, {
        language: 'hu-HU',
        append_to_response: 'external_ids,release_dates,watch/providers,credits,keywords',
      });
      const s = MOVIE.name;
      if (!d.title) missing('TMDB – film', 'nincs cím', s);
      if (!d.overview) missing('TMDB – film', 'nincs magyar leírás', s);
      if (!d.poster_path) missing('TMDB – film', 'nincs borító', s);
      if (!d.backdrop_path) missing('TMDB – film', 'nincs háttérkép', s);
      if (!d.genres?.length) missing('TMDB – film', 'nincsenek műfajok', s);
      if (!/^tt\d+$/.test(d.external_ids?.imdb_id ?? '')) missing('TMDB – film', 'nincs IMDb-azonosító', s);
      if (!pickFacts('movie', d).runtime) missing('TMDB – film', 'nincs játékidő', s);
      const rel = pickReleaseDates(d.release_dates?.results);
      if (!rel.theatrical_release || !rel.digital_release) missing('TMDB – film', 'hiányzik a mozis vagy a digitális megjelenés', s);
      if (!d['watch/providers']?.results?.HU) missing('TMDB – film', 'nincs magyarországi „Hol nézhető?” adat', s);
      if (!pickCast(d.credits ?? {}).length) missing('TMDB – film', 'nincsenek szereplők', s);
      if (!pickDirectors(d.credits ?? {}).length) missing('TMDB – film', 'nincs rendező', s);
      if (!pickBasis(d).includes('book')) missing('TMDB – film', 'nincs „Könyvből készült” kulcsszó', s);
      const coll = d.belongs_to_collection?.id;
      if (!coll) missing('TMDB – film', 'nincs gyűjtemény (franchise-javaslat)', s);
      else {
        const c = await tmdb(`/collection/${coll}`, { language: 'hu-HU' });
        if (!c.parts?.length) missing('TMDB – gyűjtemény', 'nincsenek részek', s);
      }
    }),
    run('TMDB – sorozat', async () => {
      const d = await tmdb(`/tv/${TV.id}`, { language: 'hu-HU', append_to_response: 'external_ids,watch/providers,keywords' });
      const s = TV.name;
      if (!pickSeasons(d).length) missing('TMDB – sorozat', 'nincsenek évadok', s);
      if (!d.status) missing('TMDB – sorozat', 'nincs a sorozat állapota', s);
      if (!pickFacts('tv', d).runtime) missing('TMDB – sorozat', 'nincs a rész hossza', s);
      if (!pickBasis(d).includes('game')) missing('TMDB – sorozat', 'nincs „Videójátékból készült” kulcsszó', s);
      if (!/^tt\d+$/.test(d.external_ids?.imdb_id ?? '')) missing('TMDB – sorozat', 'nincs IMDb-azonosító', s);
    }),
    run('TMDB – személy', async () => {
      const d = await tmdb(`/person/${PERSON.id}`, { language: 'hu-HU', append_to_response: 'combined_credits' });
      if (!d.combined_credits?.cast?.length) missing('TMDB – személy', 'nincsenek filmjei', PERSON.name);
    }),
    run('IMDb-adatfájl', async () => {
      let found;
      try {
        found = await imdbDatasetRatings([MOVIE.imdb]);
      } catch (err) {
        // 403 / 404 / más formátum: a fájl helye vagy szerkezete változott; a hálózati hiba / 5xx ideiglenes
        if (err.status === 403 || err.status === 404 || (!err.status && /formátum/.test(err.message))) throw err;
        throw new Transient(err.message);
      }
      const r = found.get(MOVIE.imdb);
      if (!r) missing('IMDb-adatfájl', 'nincs IMDb-értékelés', MOVIE.name);
      else if (r.votes < 1000) missing('IMDb-adatfájl', 'gyanúsan kevés IMDb-szavazat', MOVIE.name);
    }),
    run('OMDb', async () => {
      if (!omdbEnabled()) return; // kulcs nélkül az app Metacritic nélkül megy (CLAUDE.md)
      let r;
      try {
        r = await fetchImdbRating(MOVIE.imdb);
      } catch (err) {
        // a napi keret elfogyása ideiglenes; a rossz kulcs nem
        if (/limit/i.test(err.message) || !/api key/i.test(err.message)) throw new Transient(err.message);
        throw err;
      }
      if (r.imdb_rating == null) missing('OMDb', 'nincs IMDb-értékelés', MOVIE.name);
      if (r.imdb_votes == null) missing('OMDb', 'nincs az IMDb-szavazatok száma', MOVIE.name);
      if (r.mc_rating == null) missing('OMDb', 'nincs Metacritic-érték', MOVIE.name);
    }),
  ]);

  return { problems, incomplete };
}
