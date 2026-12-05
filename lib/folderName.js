// Letöltési mappa (terv-3 151): az almappa nevéből a cím és az év, és a párosítás a saját listával.
//   Gladiator.II.2024.1080p.WEB-DL.HUN.x264-FLX → { query: 'Gladiator II', year: 2024 }
//   Gladiátor II (2024)                          → { query: 'Gladiátor II', year: 2024 }
//   Dexter.Resurrection.S01.1080p.WEB            → { tv: true } (a sorozat kimarad)
// A bontás az ncore-nevekével közös (lib/ncoreName.js), a zárójelek nélkül. Tiszta függvények (a teszt is használja).
import { normalizeTitle, parseRelease } from './ncoreName.js'; // relatív: a teszt Node-ból tölti be

// rendszer- és rejtett mappák (Windows, Mac, NAS) – nem filmek
const SKIP = /^(?:[.$]|system volume information$|@eadir$|#recycle$|lost\+found$)/i;

export function isSkippedFolder(name) {
  return SKIP.test(String(name ?? '').trim());
}

// → { query, year } | { tv: true } | null (nem bontható)
export function parseFolder(name) {
  if (isSkippedFolder(name)) return null;
  const cleaned = String(name ?? '').replace(/[()[\]{}]/g, ' ');
  const parsed = parseRelease(cleaned);
  if (!parsed) return null;
  if (parsed.media_type === 'tv') return { tv: true };
  return { query: parsed.query, year: parsed.year };
}

const near = (a, b) => a != null && b != null && Math.abs(a - b) <= 1;

// a mappa filmje a listán: a magyar vagy az eredeti cím egyezik (kisbetű, ékezet, írásjel nélkül), csak filmek.
//   { sure: sor }   – egy egyező cím, az év ±1-en belül
//   { unsure: sor } – egyező cím, de nincs év a mappanévben, vagy több is egyezik
//   null            – nincs a listán (vagy csak más évvel – az egy másik film, pl. feldolgozás)
export function matchOnList({ query, year }, titles) {
  const q = normalizeTitle(query);
  if (!q) return null;
  const same = titles.filter(
    (t) => t.media_type === 'movie' && (normalizeTitle(t.title) === q || normalizeTitle(t.original_title) === q)
  );
  if (!same.length) return null;
  if (year == null) return { unsure: same[0] };
  const close = same.filter((t) => near(t.release_year, year));
  if (close.length === 1) return { sure: close[0] };
  if (close.length > 1) return { unsure: close.find((t) => t.release_year === year) ?? close[0] };
  return null;
}

// a mappa tartalmának összevetése a már látottakkal.
//   names: a mostani almappák neve; rows: a folder_items sorai
//   → { added: [név], gone: [sor], back: [sor] } – back: a korábban eltűnt, most újra megjelent mappa
export function diffFolder(names, rows) {
  const now = new Set(names);
  const byName = new Map(rows.map((r) => [r.name, r]));
  const added = [];
  const back = [];
  for (const name of now) {
    const row = byName.get(name);
    if (!row) added.push(name);
    else if (row.gone_at) back.push(row);
  }
  const gone = rows.filter((r) => !r.gone_at && !now.has(r.name));
  return { added, gone, back };
}

// egyszerre sok mappa tűnt el (pl. a meghajtó üres, átnevezett mappa): ilyenkor egyetlen kérdés
export const MASS_GONE_MIN = 5;
export function isMassGone(goneCount, presentBefore) {
  return goneCount >= MASS_GONE_MIN && goneCount * 2 > presentBefore;
}
