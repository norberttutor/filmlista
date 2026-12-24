import { checkAuth, supabaseAsUser } from '@/lib/server/auth';
import { refreshTitles } from '@/lib/server/titleWrites';
import { pickReleaseDates, tmdbOrNull } from '@/lib/server/tmdb';
import { budapestToday, releaseDue } from '@/lib/refreshDue';
import { afterId, fetchAll } from '@/lib/fetchAll';

const BATCH = 40; // egy kérésben legfeljebb ennyi film (a szerverfüggvény időkorlátja miatt)
// melyik filmet kell (újra) megnézni: lib/refreshDue.js releaseDue() (a böngésző is azzal dönti el,
// hív-e egyáltalán)

// POST /api/tmdb/releases
// A belépett felhasználó filmjeinél frissíti a megjelenési dátumokat a TMDB-ről (mozi,
// digitális – magyar, ha nincs, amerikai), a felhasználó jogaival (RLS). A Watchlist betöltéskor
// hívja, adagonként. Válasz: { updated: [{ id, theatrical_release, digital_release,
// release_checked_at }], remaining }
export async function POST(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;

  const db = supabaseAsUser(request);
  // az összes film (ezres adagokban: egy kérés legfeljebb 1000 sort ad – lib/fetchAll.js)
  const { data: movies, error } = await fetchAll(() =>
    db
      .from('titles')
      .select('id, media_type, tmdb_id, status, release_year, digital_release, release_checked_at')
      .eq('media_type', 'movie')
      .order('id'),
    afterId
  );
  if (error) {
    console.error(error);
    return Response.json({ error: 'Nem sikerült lekérdezni a filmeket.' }, { status: 500 });
  }
  const today = budapestToday();
  const todo = movies.filter((t) => releaseDue(t, today));
  const batch = todo.slice(0, BATCH);

  const { updated, failed } = await refreshTitles(db, batch, async (t) => {
    const data = await tmdbOrNull(`/movie/${t.tmdb_id}/release_dates`);
    return { ...pickReleaseDates(data?.results), release_checked_at: new Date().toISOString() };
  });

  return Response.json({ updated, remaining: failed ? 0 : todo.length - batch.length });
}
