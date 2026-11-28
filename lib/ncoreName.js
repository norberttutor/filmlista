// „Döntésre vár” (terv-3 150): az ncore-feltöltés nevéből a keresendő cím, az év és a fajta.
//   Home.Alone.1990.720p.REMASTERED.BluRay.DD5.1.x264.HuN-TRiNiTY → { media_type: 'movie', query: 'Home Alone', year: 1990 }
//   Dexter.Resurrection.S01E05.1080p.WEB.h264-ETHEL                → { media_type: 'tv', query: 'Dexter Resurrection', year: null }
// A cím az évszám (több évszámnál az utolsó, de nem az első szó – Blade.Runner.2049.2017, 1917.2019) vagy a sorozat
// évad- / részjelölése (S02, S01E05, S01-S03) előtti rész; ha egyik sincs, a minőségjelölés (1080p, BluRay…) előtti.
// A kategória („Sorozat (HUN HD)”) vagy az évadjelölés teszi sorozattá. Tiszta függvények (a szerver és a teszt is
// használja) – a hírcsatorna címe, letöltési linkje ide nem jut el.

const SEASON = /^S\d{1,3}(?:[-E]+S?\d{1,4})*$/i;
const YEAR = /^(?:19|20)\d{2}$/;
// a cím után jövő műszaki jelölések: felbontás, forrás, kódolás
const QUALITY =
  /^(?:\d{3,4}[pi]|4k|uhd|bluray|blu-ray|bdrip|brrip|bdremux|remux|web|web-?dl|webrip|hdtv|hdrip|dvdrip|dvd|dvd5|dvd9|xvid|x26[45]|h26[45]|hevc|avc|hdr|hdr10|dv|amzn|nf|dsnp|hmax|atvp|hulu)$/i;
// a cím végéről levágandó kiadási jelölések (ha nincs évszám, a minőség előtt állnak)
const EDITION =
  /^(?:remastered|extended|unrated|uncut|directors|cut|theatrical|proper|repack|imax|open|matte|hun|eng|dubbed|limited|internal|complete|custom)$/i;

export function parseRelease(name, category = '') {
  const tokens = String(name ?? '')
    .trim()
    .split(/[.\s_]+/)
    .filter((t) => t && t !== '-');
  if (!tokens.length) return null;

  const seasonAt = tokens.findIndex((t, i) => i > 0 && SEASON.test(t));
  const qualityAt = tokens.findIndex((t, i) => i > 0 && QUALITY.test(t));
  const tv = seasonAt > 0 || /sorozat/i.test(category);

  // a cím vége: az évadjelölés, különben az első minőségjelölés (ha egyik sincs: a név vége)
  let end = seasonAt > 0 ? seasonAt : qualityAt > 0 ? qualityAt : tokens.length;
  let year = null;
  // évszám a cím végén (az évadjelölés / minőség előtt) – az utolsó, ami nem az első szó
  for (let i = end - 1; i > 0; i--) {
    if (YEAR.test(tokens[i])) {
      year = Number(tokens[i]);
      end = i;
      break;
    }
  }
  while (end > 1 && EDITION.test(tokens[end - 1])) end--;

  const query = tokens.slice(0, end).join(' ').trim();
  if (!query) return null;
  return { media_type: tv ? 'tv' : 'movie', query, year };
}

// a hírcsatorna egy tételének címe: „<név> [Film (HUN HD)]” → { name, category }
export function splitFeedTitle(title) {
  const m = /^(.*?)\s*\[([^\]]*)\]\s*$/.exec(String(title ?? '').trim());
  return m ? { name: m[1].trim(), category: m[2].trim() } : { name: String(title ?? '').trim(), category: '' };
}

// összehasonlításhoz: kisbetű, ékezet és írásjel nélkül
export function normalizeTitle(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
