// IMDb-értékelések az IMDb hivatalos, naponta frissülő adatfájljából (title.ratings.tsv.gz, ~9 MB; személyes, nem
// üzleti használatra szabad – https://developer.imdb.com/non-commercial-datasets/). Az OMDb a friss filmeknél nem
// frissült (hónapokig „N/A”, vagy a megjelenés utáni első napok száma ragadt be), az adatfájlban mind benne van.
// A letöltött fájl 6 óráig a memóriában marad (az egymás utáni adagok ugyanazt használják).
import 'server-only';
import { gunzipSync } from 'node:zlib';
import { cached } from '@/lib/server/tmdb';

const DATASET_URL = 'https://datasets.imdbws.com/title.ratings.tsv.gz';
const KEEP_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30_000;
const HEADER = 'tconst\taverageRating\tnumVotes';

async function download() {
  const res = await fetch(DATASET_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: 'no-store' });
  if (!res.ok) {
    const err = new Error(`IMDb-adatfájl: HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return Buffer.from(await res.arrayBuffer());
}

// ids: IMDb-azonosítók ('tt…'). Visszaad: Map(azonosító → { rating, votes }) – ami nincs az adatfájlban (még nincs
// értékelése, pl. meg nem jelent film), az kimarad. Letöltési vagy formátumhiba: kivétel (err.status: HTTP-kód).
export async function imdbDatasetRatings(ids) {
  const want = new Set(ids);
  const result = new Map();
  if (want.size === 0) return result;
  const text = gunzipSync(await cached('imdb-dataset', KEEP_MS, download)).toString('latin1');
  if (!text.startsWith(HEADER)) throw new Error('IMDb-adatfájl: ismeretlen formátum (a fejléc megváltozott)');

  // soronként: tconst \t averageRating \t numVotes – a 1,7 millió sorból csak a kértek kellenek
  let pos = HEADER.length + 1;
  while (pos < text.length && result.size < want.size) {
    let end = text.indexOf('\n', pos);
    if (end === -1) end = text.length;
    const tab = text.indexOf('\t', pos);
    if (tab !== -1 && tab < end) {
      const id = text.slice(pos, tab);
      if (want.has(id)) {
        const [r, v] = text.slice(tab + 1, end).trim().split('\t');
        const rating = Number(r);
        const votes = Number(v);
        if (rating >= 0 && rating <= 10 && Number.isInteger(votes) && votes >= 0) result.set(id, { rating, votes });
      }
    }
    pos = end + 1;
  }
  return result;
}
