import { checkAuth } from '@/lib/server/auth';
import { matchRelease } from '@/lib/server/ncore';
import { yearOf } from '@/lib/server/tmdb';

export const maxDuration = 60;

const MAX_ITEMS = 12; // egy kérésben legfeljebb ennyi (a kliens adagolja)
const PARALLEL = 4;

// POST /api/folder/match  { items: [{ query, year }] }
// Letöltési mappa (terv-3 151): a listán nem lévő mappák filmje a TMDB-n (csak film; a keresés az ncore-é –
// pontos cím, különben az első, az év ±1). Csak a felhasználó saját mappaneveiből kinyert cím jön ide.
// Válasz: { results: [{ hit: { tmdb_id, title, poster_path, release_year } | null } | { error: true }] } – a
// kérés sorrendjében; a TMDB hibájánál az adott tétel { error: true } (a kliens később újra próbálja).
export async function POST(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;

  const body = await request.json().catch(() => null);
  const items = Array.isArray(body?.items) ? body.items : null;
  if (
    !items ||
    items.length === 0 ||
    items.length > MAX_ITEMS ||
    !items.every((i) => typeof i?.query === 'string' && i.query.trim() && i.query.length <= 300 && (i.year == null || Number.isInteger(i.year)))
  ) {
    return Response.json({ error: 'Hibás kérés.' }, { status: 400 });
  }

  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          const hit = await matchRelease({ media_type: 'movie', query: items[i].query.trim(), year: items[i].year ?? null });
          results[i] = {
            hit: hit && {
              tmdb_id: hit.id,
              title: hit.title ?? hit.original_title ?? null,
              poster_path: hit.poster_path ?? null,
              release_year: yearOf(hit.release_date),
            },
          };
        } catch (err) {
          console.error('letöltési mappa: TMDB-keresés:', err.message);
          results[i] = { error: true };
        }
      }
    })
  );
  return Response.json({ results });
}
