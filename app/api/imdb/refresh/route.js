import { checkAuth, supabaseAsUser } from '@/lib/server/auth';
import { omdbEnabled, fetchImdbRating } from '@/lib/server/omdb';
import { imdbDatasetRatings } from '@/lib/server/imdbDataset';
import { budapestToday, imdbDue, mcDue } from '@/lib/refreshDue';
import { afterId, fetchAll } from '@/lib/fetchAll';

export const maxDuration = 60; // az adatfájl letöltése + kicsomagolása néhány másodperc
const BATCH = 200; // egy kérésben legfeljebb ennyi értékelés (az adatfájlból – nem kér címenként)
const PARALLEL = 10; // párhuzamos adatbázis-írás
const MC_BATCH = 25; // egy kérésben legfeljebb ennyi OMDb-kérés (a Metacritic-számhoz)
const MC_PARALLEL = 5;
// az app saját OMDb-kerete az utolsó 24 órában (átnézés 3, R20): az OMDb ingyen napi 1000-et ad, a toplisták
// 400-at vihetnek (lib/server/toplists.js DAILY_OMDB) – torlódáskor (pl. sok új cím) ez se vigye el a teljes keretet
const DAILY_OMDB = 500;
const DUE_FIELDS = 'id, imdb_id, imdb_rating, release_date, imdb_rating_updated_at, mc_checked_at'; // = imdbDue / mcDue mezői
const oldestFirst = (at) => (a, b) => (at(a) ?? '').localeCompare(at(b) ?? '');

// POST /api/imdb/refresh
// A belépett felhasználó esedékes címeinél (lib/refreshDue.js – a böngésző is azzal dönti el, hív-e), a felhasználó
// jogosultságaival (RLS):
//   - IMDb-értékelés + szavazatszám az IMDb napi adatfájljából (imdbDue: az értékelés nélküli / friss cím naponta);
//     ami nincs benne (még nincs értékelése), annál a meglévő érték marad, csak az időbélyeg frissül;
//   - Metacritic-szám az OMDb-ből (mcDue: 14 naponta, napi kerettel); ha az OMDb most nem ad, a meglévő marad.
// Az adatfájl hibájánál az értékelések most kimaradnak (a következő betöltés újra próbálja), az OMDb hibájánál
// (pl. elfogyott a napi keret) ma már nem kérdezünk tovább.
// Válasz: { updated: [{ id, updated_at, ...a változott mezők }], remaining }
export async function POST(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;
  const db = supabaseAsUser(request);

  const { data: titles, error } = await fetchAll(() => db.from('titles').select(DUE_FIELDS).order('id'), afterId);
  if (error) {
    console.error(error);
    return Response.json({ error: 'Nem sikerült lekérdezni a címeket.' }, { status: 500 });
  }
  const today = budapestToday();
  const now = Date.now();
  const dueRatings = titles.filter((t) => imdbDue(t, today, now)).sort(oldestFirst((t) => t.imdb_rating_updated_at));
  const dueMc = omdbEnabled()
    ? titles.filter((t) => mcDue(t, now)).sort(oldestFirst((t) => t.mc_checked_at ?? t.imdb_rating_updated_at))
    : [];

  let mcBudget = 0;
  if (dueMc.length) {
    const since = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const { count: used, error: usedError } = await db
      .from('titles')
      .select('id', { count: 'exact', head: true })
      .gte('mc_checked_at', since);
    if (usedError) {
      console.error(usedError);
      return Response.json({ error: 'Nem sikerült lekérdezni a címeket.' }, { status: 500 });
    }
    mcBudget = Math.min(MC_BATCH, Math.max(0, DAILY_OMDB - (used ?? 0))); // 0: holnap folytatja
  }

  const fields = new Map(); // címazonosító → írandó mezők
  const add = (id, f) => fields.set(id, { ...fields.get(id), ...f });

  // 1. IMDb-értékelések az adatfájlból
  const ratingBatch = dueRatings.slice(0, BATCH);
  let ratingsFailed = false;
  if (ratingBatch.length) {
    try {
      const found = await imdbDatasetRatings(ratingBatch.map((t) => t.imdb_id));
      const stamp = new Date().toISOString();
      for (const t of ratingBatch) {
        const r = found.get(t.imdb_id);
        add(t.id, {
          ...(r && { imdb_rating: r.rating, imdb_votes: r.votes }),
          imdb_rating_updated_at: stamp,
          // a 40_mc_checked.sql előtti sor: az MC eddigi ideje az értékelésé volt – átvesszük, mert az értékelés
          // ideje mostantól (a friss címeknél naponta) lép, és az MC soha nem lenne esedékes
          ...(t.mc_checked_at == null && t.imdb_rating_updated_at && { mc_checked_at: t.imdb_rating_updated_at }),
        });
      }
    } catch (err) {
      console.error(err);
      ratingsFailed = true;
    }
  }

  // 2. Metacritic-szám az OMDb-ből
  const mcBatch = dueMc.slice(0, mcBudget);
  let mcFailed = false;
  for (let i = 0; i < mcBatch.length && !mcFailed; i += MC_PARALLEL) {
    await Promise.all(
      mcBatch.slice(i, i + MC_PARALLEL).map(async (t) => {
        try {
          const { mc_rating } = await fetchImdbRating(t.imdb_id);
          add(t.id, { ...(mc_rating != null && { mc_rating }), mc_checked_at: new Date().toISOString() });
        } catch (err) {
          console.error(err);
          mcFailed = true;
        }
      })
    );
  }

  // 3. írás – az új updated_at is visszamegy: e nélkül a helyben tárolt lista leírása elavultnak látszana (R29)
  const updated = [];
  const entries = [...fields];
  let writeFailed = false;
  for (let i = 0; i < entries.length && !writeFailed; i += PARALLEL) {
    await Promise.all(
      entries.slice(i, i + PARALLEL).map(async ([id, f]) => {
        const { data: row, error: updateError } = await db
          .from('titles')
          .update(f)
          .eq('id', id)
          .select('updated_at')
          .maybeSingle(); // a közben törölt cím: nincs sora, kimarad (K2.3)
        if (updateError) {
          console.error(updateError);
          writeFailed = true;
        } else if (row) updated.push({ id, ...f, updated_at: row.updated_at });
      })
    );
  }

  const remaining =
    writeFailed
      ? 0
      : (ratingsFailed ? 0 : dueRatings.length - ratingBatch.length) +
        (mcFailed || mcBudget < MC_BATCH ? 0 : dueMc.length - mcBatch.length);
  return Response.json({ updated, remaining });
}
