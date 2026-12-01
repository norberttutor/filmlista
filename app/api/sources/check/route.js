import { checkAuth } from '@/lib/server/auth';
import { checkSources } from '@/lib/server/sourceCheck';
import { cached } from '@/lib/server/tmdb';

// a teljes eredmény 6 óráig a szerver memóriájában (több eszköz / sok tesztböngésző se vigye az OMDb-keretet);
// a hiányos (valamelyik forrás nem volt elérhető) nem tárolódik
const KEEP_MS = 6 * 60 * 60 * 1000;

// POST /api/sources/check – a külső adatforrások (TMDB, OMDb) mezőinek ellenőrzése próbacímeken
// (lib/server/sourceCheck.js). A böngésző eszközönként naponta egyszer hívja (lib/sourceCheck.js).
// Válasz: { problems: [szöveg], incomplete } – incomplete: valamelyik forrás most nem volt elérhető.
export async function POST(request) {
  const auth = await checkAuth(request);
  if (auth.response) return auth.response;
  return Response.json(await cached('source-check', KEEP_MS, checkSources, (r) => !r.incomplete));
}
