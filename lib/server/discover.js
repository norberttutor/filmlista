import 'server-only';

import { cached, tmdbFetch, yearOf, ANIMATION_GENRE } from '@/lib/server/tmdb';
import { DISCOVER_DEFAULTS, rulesParam } from '@/lib/discoverRules';

// A Felfedezés listái (`/api/tmdb/discover`) és a kiemelt sáv (`/api/tmdb/featured`, terv-3 46) közös
// betöltője – csak route handlerben.

// ennyi jelölt egy sorban: a böngésző a listán lévőket és az elrejtetteket kihagyja, és 16-ot mutat (M2)
const LIMIT = 30;
const HOUR = 60 * 60 * 1000;
// Norbit csak a magyar szinkronos címek érdeklik. A TMDB nem tárolja, van-e szinkron, ezért
// közelítünk: Magyarországon megjelent (filmnél) / magyar streamingen elérhető (sorozatnál), és
// angol vagy magyar eredeti nyelvű – ezek túlnyomó része szinkronos. A szabályok a Beállításokban kapcsolhatók
// (terv-3 158.8, lib/discoverRules.js): rules.hu_only, other_lang, animation, docs – az alap a régi működés.
const LANGUAGES = new Set(['en', 'hu']);
// dokumentumfilm, hírek, valóságshow, szappanopera, talkshow – ezek ritkán szinkronosak (rules.docs)
const DOC_GENRES = [99, 10763, 10764, 10766, 10767];

const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

// a listák: TMDB discover; rules.hu_only mellett magyar régióval / magyar streaminggel
const LISTS = {
  // a mozikban az utóbbi hónapokban bemutatott, most népszerű filmek
  cinema: (hu) => ({
    path: '/discover/movie',
    params: {
      ...(hu && { region: 'HU' }),
      with_release_type: '2|3',
      'release_date.gte': day(-150),
      'release_date.lte': day(0),
      sort_by: 'popularity.desc',
    },
    type: 'movie',
  }),
  // a következő három hónapban érkező mozifilmek
  upcoming: (hu) => ({
    path: '/discover/movie',
    params: {
      ...(hu && { region: 'HU' }),
      with_release_type: '2|3',
      'release_date.gte': day(1),
      'release_date.lte': day(90),
      sort_by: 'popularity.desc',
    },
    type: 'movie',
  }),
  // az utóbbi hetekben digitálisan (letölthetően / streamelhetően) megjelent filmek
  digital: (hu) => ({
    path: '/discover/movie',
    params: {
      ...(hu && { region: 'HU' }),
      with_release_type: '4',
      'release_date.gte': day(-60),
      'release_date.lte': day(0),
      sort_by: 'popularity.desc',
    },
    type: 'movie',
  }),
  // (magyar) előfizetéses streamingen elérhető, mostanában futó (új részt kapott) sorozatok
  tv: (hu) => ({
    path: '/discover/tv',
    params: {
      ...(hu && { watch_region: 'HU', with_watch_monetization_types: 'flatrate' }),
      'air_date.gte': day(-90),
      'air_date.lte': day(0),
      sort_by: 'popularity.desc',
    },
    type: 'tv',
  }),
};

// a lista első LIMIT jelöltje (TMDB, a szabályok szerint)
async function loadList(name, rules) {
  const { path, params, type } = LISTS[name](rules.hu_only);
  const skip = new Set([...(rules.docs ? [] : DOC_GENRES), ...(rules.animation ? [] : [ANIMATION_GENRE])]);
  const results = [];
  for (let page = 1; page <= 8 && results.length < LIMIT; page++) {
    const data = await tmdbFetch(path, { language: 'hu-HU', ...params, page: String(page) });
    for (const r of data.results ?? []) {
      // magyar leírás nélkül (nincs magyar fordítása) a szinkron is valószínűtlen
      if (r.adult || !r.poster_path || !r.overview) continue;
      if (!rules.other_lang && !LANGUAGES.has(r.original_language)) continue;
      if ((r.genre_ids ?? []).some((g) => skip.has(g))) continue;
      results.push({
        media_type: type,
        tmdb_id: r.id,
        title: r.title ?? r.name,
        original_title: r.original_title ?? r.original_name,
        release_year: yearOf(r.release_date ?? r.first_air_date),
        release_date: r.release_date ?? r.first_air_date ?? null,
        poster_path: r.poster_path,
      });
    }
    if (page >= (data.total_pages ?? 1)) break;
  }
  return results.slice(0, LIMIT);
}

export const DISCOVER_LISTS = Object.keys(LISTS);

// a lista címei – naponta új kulccsal (a szabályonként külön), egy óráig a szerverpéldány memóriájában
export function discoverList(name, rules = DISCOVER_DEFAULTS) {
  return cached(`discover:v3:${name}:${rulesParam(rules)}:${day(0)}`, HOUR, () => loadList(name, rules));
}
