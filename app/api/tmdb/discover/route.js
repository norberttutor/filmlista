import { checkAuth } from '@/lib/server/auth';
import { tmdbErrorResponse, cachedResponse, HOUR_S } from '@/lib/server/tmdb';
import { DISCOVER_LISTS, discoverList } from '@/lib/server/discover';
import { parseRules } from '@/lib/discoverRules';

// GET /api/tmdb/discover?list=cinema|upcoming|digital|tv&r=1000 (r: a Felfedezés szabályai – lib/discoverRules.js)
// A „Cím hozzáadása” panel felfedező sorai (üres keresőnél). Egy óráig gyorsítótárazva.
export async function GET(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;

  const params = new URL(request.url).searchParams;
  const name = params.get('list');
  if (!DISCOVER_LISTS.includes(name)) {
    return Response.json(
      { error: 'Hibás kérés: a list értéke cinema, upcoming, digital vagy tv legyen.' },
      { status: 400 }
    );
  }
  try {
    const results = await discoverList(name, parseRules(params.get('r')));
    return cachedResponse({ results }, HOUR_S);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
