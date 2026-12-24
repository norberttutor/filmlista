import 'server-only'; // kliens-komponensből importálva a build hibát ad (kódaudit #45)
import { tmdbFetch, yearOf } from '@/lib/server/tmdb';
import { mapLimit, ratingsFor } from '@/lib/server/toplists';
import { normalizeTitle, parseRelease, splitFeedTitle } from '@/lib/ncoreName';

// „Döntésre vár” (terv-3 150): az ncore „Filmlista” könyvjelző-csoportjának hírcsatornája (RSS 0.91).
// A hírcsatorna címe titkos (aki ismeri, látja a könyvjelzőket), a tételek <link> / <source> mezője pedig a
// személyes letöltési kulcsot tartalmazza: a címet csak a szerver környezeti változója tartja (az ncore_feeds
// sor csak a változó NEVÉT), a tételekből csak a név, a kategória, az ncore-id és a dátum kerül ki – a link soha
// nem tárolódik, nem naplózódik, és a hibaüzenetbe sem kerül.

const FEED_TIMEOUT_MS = 10_000;
const MAX_NEW = 12; // egy futásban legfeljebb ennyi új feltöltés (a TMDB-keresések ideje) – a többi a következőn
const PARALLEL = 4;

// a hírcsatorna hibája – az üzenet csak általános ok, soha nem a cím
export class FeedError extends Error {}

export async function readFeed(url) {
  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (filmlista)' },
      cache: 'no-store',
      redirect: 'manual', // átirányítás (pl. a belépőoldalra) = hibás cím, nem követjük
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    });
  } catch (err) {
    throw new FeedError(err?.name === 'TimeoutError' ? 'időtúllépés' : 'nem érhető el');
  }
  if (res.status !== 200) throw new FeedError(`válasz: ${res.status}`);
  let xml;
  try {
    xml = await res.text(); // a törzs olvasása is lejárhat (az időkorlát a teljes kérésre szól)
  } catch (err) {
    throw new FeedError(err?.name === 'TimeoutError' ? 'időtúllépés' : 'olvasási hiba');
  }
  if (xml.length > MAX_FEED_CHARS) throw new FeedError('túl nagy válasz');
  if (!/<rss[\s>]/.test(xml)) throw new FeedError('nem RSS');
  return parseFeed(xml);
}

const MAX_FEED_CHARS = 5_000_000;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
// csak érvényes, nem vezérlő és nem helyettesítő (surrogate) kódpont alakul át – a többi szövegként marad (a Postgres
// a NUL-t / magányos surrogate-et elutasítaná, és az egész köteg elbukna)
const validCode = (c) => Number.isInteger(c) && c >= 0x20 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff);
function decode(s) {
  return s
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return validCode(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim();
}

function tag(item, name) {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(item);
  return m ? decode(m[1]) : '';
}

// a tételek: [{ ncore_id, name, category, bookmarked_at }] – a link / source mezőhöz nem nyúl
export function parseFeed(xml) {
  const out = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    // az ncore-id a <comments> címéből (…torrents.php?a=download/id=2066574) – nem a linkből
    const id = /id=(\d+)/.exec(tag(item, 'comments'))?.[1];
    const { name, category } = splitFeedTitle(tag(item, 'title'));
    if (!id || !name) continue;
    const date = new Date(tag(item, 'pubDate'));
    out.push({
      ncore_id: Number(id),
      name: name.slice(0, 300).toWellFormed(), // a vágás nem hagyhat fél emojit (magányos surrogate)
      category,
      bookmarked_at: Number.isNaN(date.getTime()) ? null : date.toISOString(),
    });
  }
  return out;
}

async function search(type, query, year) {
  const params = { query, language: 'hu-HU', include_adult: 'false' };
  if (year) params[type === 'tv' ? 'first_air_date_year' : 'year'] = year;
  const data = await tmdbFetch(`/search/${type}`, params);
  return data.results ?? [];
}

// a TMDB-találat: a pontosan egyező cím (magyar vagy eredeti), különben az első; az év ±1 (a feltöltés neve és a
// TMDB éve eltérhet – White Snail: 2025 / 2026), sorozatnál végül év nélkül is. Nincs találat: null.
export async function matchRelease({ media_type, query, year }) {
  const years = year ? [year, year + 1, year - 1, ...(media_type === 'tv' ? [null] : [])] : [null];
  const q = normalizeTitle(query);
  let first = null;
  for (const y of years) {
    const results = await search(media_type, query, y);
    const exact = results.find((r) =>
      [r.title, r.original_title, r.name, r.original_name].some((t) => t && normalizeTitle(t) === q)
    );
    if (exact) return exact;
    first ??= results[0] ?? null;
  }
  return first;
}

// a találat megjelenítéshez szükséges adatai: magyar cím, borító, év – és az IMDb-azonosító az értékeléshez
async function describe(media_type, tmdbId) {
  const d = await tmdbFetch(`/${media_type}/${tmdbId}`, { language: 'hu-HU', append_to_response: 'external_ids' });
  return {
    imdb_id: d.imdb_id ?? d.external_ids?.imdb_id ?? null, // az ncore_items-ben nincs ilyen oszlop
    title: d.title ?? d.name ?? null,
    poster_path: d.poster_path ?? null,
    release_year: yearOf(d.release_date ?? d.first_air_date),
  };
}

// az IMDb-értékelések: Map(azonosító → értékelés | null). Egyszerre kérd őket: minden hívás az egész adatfájlt
// kibontja (lib/server/imdbDataset.js). Hibánál üres – a film értékelés nélkül is felkerül.
async function imdbRatings(db, imdbIds) {
  if (!imdbIds.length) return new Map();
  try {
    const { result } = await ratingsFor(db, imdbIds);
    return new Map([...result].map(([id, r]) => [id, r.rating]));
  } catch (err) {
    console.error(err);
    return new Map();
  }
}

// „Nem ez?” (terv-3 153): a kézzel javított párosítások – a kinyert cím (normalizálva) + év szerint, a legutóbbi
// javítás számít. A később érkező, azonos nevű feltöltés így TMDB-keresés nélkül a javított filmet kapja.
const correctionKey = (query, year) => `${normalizeTitle(query ?? '')}|${year ?? ''}`;

async function loadCorrections(db) {
  const { data, error } = await db
    .from('ncore_items')
    .select('media_type, query, query_year, tmdb_id, title, poster_path, release_year, imdb_rating')
    .not('corrected_at', 'is', null)
    .not('tmdb_id', 'is', null)
    .order('corrected_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  const map = new Map();
  for (const r of data) {
    const key = correctionKey(r.query, r.query_year);
    if (r.query && !map.has(key)) map.set(key, r);
  }
  return map;
}

// „Nem ez?”: a döntésre váró feltöltések átírása a választott filmre (a felhasználó jogaival; a már eldöntöttekhez
// nem nyúl). → { updated, item: { media_type, tmdb_id, title, poster_path, release_year, imdb_rating, corrected_at } }
export async function repointNcore(db, { ncoreIds, media_type, tmdbId }) {
  const { imdb_id, ...info } = await describe(media_type, tmdbId);
  const ratings = await imdbRatings(db, imdb_id ? [imdb_id] : []);
  const item = { media_type, tmdb_id: tmdbId, ...info, imdb_rating: ratings.get(imdb_id) ?? null, corrected_at: new Date().toISOString() };
  const { data, error } = await db
    .from('ncore_items')
    .update(item)
    .in('ncore_id', ncoreIds)
    .is('decided_at', null)
    .select('ncore_id');
  if (error) throw new Error(`ncore_items: ${error.message}`); // nem TMDB-hiba (a route ebből tudja)
  return { updated: data.length, item };
}

// a döntésre váró tételek közül a máshonnan (kereső, Felfedezés …) listára vett filmeké is eldöntött – Norbi döntése:
// ha később törlöd a listáról, ne kérdezzen újra. Hibánál csendben kimarad (a következő futás pótolja).
async function decideListed(db) {
  const { data: open, error } = await db
    .from('ncore_items')
    .select('media_type, tmdb_id')
    .is('decided_at', null)
    .not('tmdb_id', 'is', null)
    .limit(1000);
  if (error || !open?.length) return;
  const ids = [...new Set(open.map((r) => r.tmdb_id))];
  const { data: listed, error: listError } = await db.from('titles').select('media_type, tmdb_id').in('tmdb_id', ids);
  if (listError) return;
  const now = new Date().toISOString();
  for (const type of ['movie', 'tv']) {
    const hit = listed.filter((t) => t.media_type === type && open.some((r) => r.media_type === type && r.tmdb_id === t.tmdb_id));
    if (!hit.length) continue;
    const { error: updateError } = await db
      .from('ncore_items')
      .update({ decided_at: now })
      .is('decided_at', null)
      .eq('media_type', type)
      .in('tmdb_id', hit.map((t) => t.tmdb_id));
    if (updateError) console.error('ncore: listán lévők eldöntése:', updateError.message);
  }
}

// a hírcsatorna új feltöltései az ncore_items-be (a felhasználó jogaival). A már listán lévő cím rögtön
// eldöntött. TMDB-hibánál az adott feltöltés kimarad (a következő futás újra próbálja).
// → { enabled: false } (nincs hírcsatornája) | { enabled: true, added, more }
export async function syncNcore(db, userId) {
  const { data: feedRow, error: feedError } = await db.from('ncore_feeds').select('feed').maybeSingle();
  if (feedError) throw feedError;
  const url = feedRow ? process.env[feedRow.feed] : null;
  if (!url) return { enabled: false };

  await decideListed(db);
  const items = await readFeed(url);
  if (!items.length) return { enabled: true, added: 0, more: false };

  const { data: known, error: knownError } = await db
    .from('ncore_items')
    .select('ncore_id')
    .in('ncore_id', items.map((i) => i.ncore_id));
  if (knownError) throw knownError;
  const knownIds = new Set(known.map((k) => Number(k.ncore_id)));
  const fresh = items.filter((i) => !knownIds.has(i.ncore_id));
  const batch = fresh.slice(0, MAX_NEW);

  // ugyanaz a film több változatban: egy keresés (cím + év + fajta szerint)
  const searches = new Map();
  const matchOnce = (p) => {
    const key = `${p.media_type}|${normalizeTitle(p.query)}|${p.year ?? ''}`;
    if (!searches.has(key)) searches.set(key, matchRelease(p).then(async (hit) => hit && { id: hit.id, ...(await describe(p.media_type, hit.id)) }));
    return searches.get(key);
  };

  const corrections = batch.length ? await loadCorrections(db) : new Map();
  const now = new Date().toISOString();

  const rows = [];
  const imdbIds = new Map(); // sor → a film IMDb-azonosítója
  await mapLimit(batch, PARALLEL, async (item) => {
    const parsed = parseRelease(item.name, item.category);
    let hit = null;
    // a korábbi kézi javítás (terv-3 153): a film fajtája is onnan jön
    const fixed = parsed ? corrections.get(correctionKey(parsed.query, parsed.year)) : null;
    if (fixed) {
      hit = { id: fixed.tmdb_id, title: fixed.title, poster_path: fixed.poster_path, release_year: fixed.release_year, imdb_rating: fixed.imdb_rating };
    } else if (parsed) {
      try {
        hit = await matchOnce(parsed);
      } catch (err) {
        console.error('ncore: TMDB-keresés:', err.message);
        return; // a következő futás újra próbálja
      }
    }
    const row = {
      user_id: userId,
      ncore_id: item.ncore_id,
      name: item.name,
      media_type: fixed?.media_type ?? parsed?.media_type ?? 'movie',
      query: parsed?.query ?? null,
      query_year: parsed?.year ?? null,
      tmdb_id: hit?.id ?? null,
      title: hit?.title ?? null,
      poster_path: hit?.poster_path ?? null,
      release_year: hit?.release_year ?? null,
      imdb_rating: hit?.imdb_rating ?? null,
      bookmarked_at: item.bookmarked_at,
      corrected_at: fixed ? now : null,
    };
    rows.push(row);
    if (hit?.imdb_id) imdbIds.set(row, hit.imdb_id); // a kézzel javítottnak saját értékelése van
  });
  const ratings = await imdbRatings(db, [...new Set(imdbIds.values())]);
  for (const [row, id] of imdbIds) row.imdb_rating = ratings.get(id) ?? null;

  // ami már a listán van, arról nem kell dönteni
  const matched = rows.filter((r) => r.tmdb_id != null);
  if (matched.length) {
    const { data: onList, error: listError } = await db
      .from('titles')
      .select('media_type, tmdb_id')
      .in('tmdb_id', [...new Set(matched.map((r) => r.tmdb_id))]);
    if (listError) throw listError;
    const keys = new Set(onList.map((t) => `${t.media_type}:${t.tmdb_id}`));
    for (const r of matched) if (keys.has(`${r.media_type}:${r.tmdb_id}`)) r.decided_at = now;
  }

  if (rows.length) {
    const upsert = (list) =>
      db
        .from('ncore_items')
        .upsert(list.map((r) => ({ decided_at: null, ...r })), { onConflict: 'user_id,ncore_id', ignoreDuplicates: true });
    const { error } = await upsert(rows);
    if (error) {
      // egy hibás tétel ne akassza el a többit (különben minden futásnál újra a sor elején állna): egyenként
      let saved = 0;
      for (const r of rows) {
        const { error: rowError } = await upsert([r]);
        if (rowError) console.error('ncore: a tétel nem menthető:', r.ncore_id, rowError.message);
        else saved++;
      }
      if (!saved) throw error;
    }
  }
  return { enabled: true, added: rows.length, more: fresh.length > batch.length };
}
