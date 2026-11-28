import { checkAuth, supabaseAsUser } from '@/lib/server/auth';
import { FeedError, syncNcore } from '@/lib/server/ncore';

export const maxDuration = 60;

// POST /api/ncore/sync
// „Döntésre vár” (terv-3 150): a belépett felhasználó ncore-könyvjelzőinek új feltöltései az ncore_items táblába
// (lib/server/ncore.js), a felhasználó jogaival. A Watchlist hívja az app megnyitásakor. A válaszban soha nincs a
// hírcsatorna címe vagy tartalma. Válasz: { enabled: false } (nincs hírcsatornája) | { enabled: true, added, more }
export async function POST(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;

  try {
    return Response.json(await syncNcore(supabaseAsUser(request), auth.user.id));
  } catch (err) {
    if (err instanceof FeedError) {
      console.error('ncore-hírcsatorna:', err.message); // csak az ok, a cím soha
      return Response.json(
        { error: 'Az ncore-könyvjelzőid most nem tölthetők le. Később magától újrapróbálom.' },
        { status: 502 }
      );
    }
    console.error(err);
    return Response.json(
      { error: 'Az ncore-könyvjelzők feldolgozása nem sikerült. Később magától újrapróbálom.' },
      { status: 500 }
    );
  }
}
