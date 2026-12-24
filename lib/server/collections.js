import 'server-only';

import { cached, tmdbFetch, yearOf } from '@/lib/server/tmdb';

const DAY = 24 * 60 * 60 * 1000;
export const MAX_COLLECTIONS = 40; // franchise-onként legfeljebb ennyi (a gyűjtemény-ablakban és a heti ellenőrzésben)

// Egy TMDB-gyűjtemény részei megjelenési sorrendben (a dátum nélküli – bejelentett – a végén),
// egy napig tárolva. A gyűjtemény-ablak (/api/tmdb/collection) és a heti „új rész” ellenőrzés
// (/api/tmdb/collection-parts, terv-3 36) is ezt használja – loadCollections(). Csak route handlerben.
const loadCollection = (id) =>
  cached(`collection:${id}`, DAY, async () => {
    const c = await tmdbFetch(`/collection/${id}`, { language: 'hu-HU' });
    return {
      id: c.id,
      name: c.name,
      backdrop_path: c.backdrop_path ?? null,
      parts: (c.parts ?? [])
        .filter((p) => !p.adult)
        .sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999'))
        .map((p) => ({
          media_type: 'movie',
          tmdb_id: p.id,
          title: p.title,
          original_title: p.original_title,
          release_year: yearOf(p.release_date),
          release_date: p.release_date || null,
          poster_path: p.poster_path ?? null,
        })),
    };
  });

// Több gyűjtemény, tízesével (egyszerre sok kérésre a TMDB 429-et adhat). Ha az egyik nem tölthető le, a helyére az
// onError(hiba, azonosító) értéke kerül.
export async function loadCollections(ids, onError) {
  const loaded = [];
  for (let i = 0; i < ids.length; i += 10) {
    const batch = ids.slice(i, i + 10).map((id) => loadCollection(id).catch((err) => onError(err, id)));
    loaded.push(...(await Promise.all(batch)));
  }
  return loaded;
}
