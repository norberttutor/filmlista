import { checkAuth, supabaseAsUser } from '@/lib/server/auth';
import { refreshTitles } from '@/lib/server/titleWrites';
import { tmdbOrNull } from '@/lib/server/tmdb';
import { budapestToday, collectionDue } from '@/lib/refreshDue';
import { afterId, fetchAll } from '@/lib/fetchAll';

const BATCH = 40; // egy kérésben legfeljebb ennyi film (a szerverfüggvény időkorlátja miatt)
// melyik filmet kell (újra) megnézni: lib/refreshDue.js collectionDue() (a böngésző is azzal dönti
// el, hív-e egyáltalán)

// POST /api/tmdb/title-collections
// A belépett felhasználó filmjeinél elmenti, melyik TMDB-gyűjteménybe tartoznak
// (tmdb_collection_id) – a franchise-javaslathoz (terv-3 35). A felhasználó jogaival (RLS); a
// Watchlist betöltéskor hívja, adagonként. Ha a film már nincs a TMDB-n, csak megjelöli.
// Válasz: { updated: [{ id, tmdb_collection_id, collection_checked_at }], remaining }
export async function POST(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;

  const db = supabaseAsUser(request);
  // az összes film (ezres adagokban: egy kérés legfeljebb 1000 sort ad – lib/fetchAll.js)
  const { data: movies, error } = await fetchAll(() =>
    db
      .from('titles')
      .select('id, media_type, tmdb_id, release_year, tmdb_collection_id, collection_checked_at')
      .eq('media_type', 'movie')
      .order('id'),
    afterId
  );
  if (error) {
    console.error(error);
    return Response.json({ error: 'Nem sikerült lekérdezni a filmeket.' }, { status: 500 });
  }
  const today = budapestToday();
  const todo = movies.filter((t) => collectionDue(t, today));
  const batch = todo.slice(0, BATCH);

  const { updated, failed } = await refreshTitles(db, batch, async (t) => {
    const data = await tmdbOrNull(`/movie/${t.tmdb_id}`, { language: 'hu-HU' });
    return { tmdb_collection_id: data?.belongs_to_collection?.id ?? null, collection_checked_at: new Date().toISOString() };
  });

  return Response.json({ updated, remaining: failed ? 0 : todo.length - batch.length });
}
