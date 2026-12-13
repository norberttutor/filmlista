import { checkAuth, supabaseAsUser } from '@/lib/server/auth';
import { repointNcore } from '@/lib/server/ncore';
import { tmdbErrorResponse } from '@/lib/server/tmdb';

const MAX_IDS = 50;

// POST /api/ncore/repoint  { ncore_ids: [szám], media_type: 'movie' | 'tv', tmdb_id: szám }
// „Nem ez?” (terv-3 153): a „Döntésre vár” rosszul felismert filmjének döntésre váró feltöltései a választott filmre
// (magyar cím, borító, év, IMDb – lib/server/ncore.js), a felhasználó jogaival; a javítást a szinkron megjegyzi.
// Válasz: { updated, item: { media_type, tmdb_id, title, poster_path, release_year, imdb_rating, corrected_at } }
export async function POST(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;

  const body = await request.json().catch(() => null);
  const ids = body?.ncore_ids;
  const ok =
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= MAX_IDS &&
    ids.every((id) => Number.isSafeInteger(id) && id > 0) &&
    (body.media_type === 'movie' || body.media_type === 'tv') &&
    Number.isSafeInteger(body.tmdb_id) &&
    body.tmdb_id > 0;
  if (!ok) return Response.json({ error: 'Hibás kérés.' }, { status: 400 });

  let result;
  try {
    result = await repointNcore(supabaseAsUser(request), { ncoreIds: ids, media_type: body.media_type, tmdbId: body.tmdb_id });
  } catch (err) {
    if (err?.status !== undefined) return tmdbErrorResponse(err); // a TMDB hibája (pl. 404: nincs ilyen cím)
    console.error(err);
    return Response.json({ error: 'A javítás nem mentődött. Próbáld újra.' }, { status: 500 });
  }
  if (!result.updated) {
    return Response.json({ error: 'Erről a filmről már döntöttél – frissítsd az oldalt.' }, { status: 409 });
  }
  return Response.json(result);
}
