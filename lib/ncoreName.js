// „Döntésre vár” (terv-3 150): az ncore-feltöltés nevéből a keresendő cím, az év és a fajta.
//   Home.Alone.1990.720p.REMASTERED.BluRay.DD5.1.x264.HuN-TRiNiTY → { media_type: 'movie', query: 'Home Alone', year: 1990 }
//   Dexter.Resurrection.S01E05.1080p.WEB.h264-ETHEL                → { media_type: 'tv', query: 'Dexter Resurrection', year: null }
// A cím az évszám (több évszámnál az utolsó, de nem az első szó – Wonder.Woman.1984.2020, 1917.2019) vagy a sorozat
// évad- / részjelölése (S02, S01E05, S01-S03) előtti rész; ha egyik sincs, a minőségjelölés (1080p, BluRay…) előtti. A
// jövőbeli szám (5 évnél távolabbi) nem évszám, a cím része: Blade.Runner.2049.1080p.
// Évszám előtt a „Web”, „Cut”, „Open” a cím része marad (Charlotte's.Web.2006, The.Final.Cut.2004).
// A kategória („Sorozat (HUN HD)”) vagy az évadjelölés teszi sorozattá. Tiszta függvények (a szerver és a teszt is
// használja) – a hírcsatorna címe, letöltési linkje ide nem jut el.

const SEASON = /^S\d{1,3}(?:[-E]+S?\d{1,4})*$/i;
const YEAR = /^(?:19|20)\d{2}$/;
const isYear = (t) => YEAR.test(t) && Number(t) <= new Date().getFullYear() + 5;
// a cím után jövő műszaki jelölések: felbontás, forrás, kódolás
const QUALITY =
  /^(?:\d{3,4}[pi]|4k|uhd|bluray|blu-ray|bdrip|brrip|bdremux|remux|web|web-?dl|webrip|hdtv|hdrip|dvdrip|dvd|dvd5|dvd9|xvid|x26[45]|h26[45]|hevc|avc|hdr|hdr10|dv|amzn|nf|dsnp|hmax|atvp|hulu)$/i;
// a cím végéről levágandó kiadási jelölések (ha nincs évszám, a minőség előtt állnak)
const EDITION =
  /^(?:remastered|extended|unrated|uncut|directors|cut|theatrical|proper|repack|imax|open|matte|hun|eng|dubbed|limited|internal|complete|custom)$/i;
// évszám előtt csak ezek vágódnak le: a többi (Cut, Open, Complete, Hun …) címszó is lehet – The.Final.Cut.2004,
// Attila.the.Hun.1954; a nyelvjelölés csak csupa nagybetűvel (Movie.HUN.2010)
const EDITION_BEFORE_YEAR = /^(?:remastered|extended|unrated|uncut|theatrical|proper|repack|imax|dubbed|internal)$/i;
const LANGUAGE = /^(?:HUN|ENG)$/; // kis- és nagybetű számít
const editionBeforeYear = (t) => EDITION_BEFORE_YEAR.test(t) || LANGUAGE.test(t);

export function parseRelease(name, category = '') {
  const tokens = String(name ?? '')
    .trim()
    .split(/[.\s_]+/)
    .filter((t) => t && t !== '-');
  if (!tokens.length) return null;

  const seasonAt = tokens.findIndex((t, i) => i > 0 && SEASON.test(t));
  const qualityAt = tokens.findIndex((t, i) => i > 0 && QUALITY.test(t));
  const tv = seasonAt > 0 || /sorozat/i.test(category);

  // évszám a cím végén: az évadjelölésig, az első évszám utáni első minőségjelölés előtti utolsó (nem az első szó).
  // A minőségjelölést csak az évszám után keresi: a cím szava is lehet (Charlotte's.Web.2006, Unfriended.Dark.Web.2018).
  const limit = seasonAt > 0 ? seasonAt : tokens.length;
  const firstYear = tokens.findIndex((t, i) => i > 0 && i < limit && isYear(t));
  let yearAt = -1;
  if (firstYear > 0) {
    const q = tokens.findIndex((t, i) => i > firstYear && i < limit && QUALITY.test(t));
    for (let i = (q > 0 ? q : limit) - 1; i >= firstYear; i--) {
      if (isYear(tokens[i])) {
        yearAt = i;
        break;
      }
    }
  }
  let end, year = null;
  if (yearAt > 0) {
    // a cím vége az évszám; előtte csak az egyértelmű kiadási jelölés vágódik le
    year = Number(tokens[yearAt]);
    end = yearAt;
    while (end > 1 && editionBeforeYear(tokens[end - 1])) end--;
  } else {
    // évszám nélkül: az évadjelölés, különben az első minőségjelölés (ha egyik sincs: a név vége)
    end = seasonAt > 0 ? seasonAt : qualityAt > 0 ? qualityAt : tokens.length;
    while (end > 1 && EDITION.test(tokens[end - 1])) end--;
  }

  const query = tokens.slice(0, end).join(' ').trim();
  if (!query) return null;
  return { media_type: tv ? 'tv' : 'movie', query, year };
}

// a hírcsatorna egy tételének címe: „<név> [Film (HUN HD)]” → { name, category }
export function splitFeedTitle(title) {
  const m = /^(.*?)\s*\[([^\]]*)\]\s*$/.exec(String(title ?? '').trim());
  return m ? { name: m[1].trim(), category: m[2].trim() } : { name: String(title ?? '').trim(), category: '' };
}

// összehasonlításhoz: kisbetű, ékezet és írásjel nélkül. Az angol aposztrófos végződés (’s, ’t, ’ll…) a szóhoz tapad, mert
// a feltöltések nevéből az aposztróf többnyire kimarad: „Don't” = „Dont” = „Don.t”. Egybetűs szóhoz csak az I’m / I’ll /
// I’ve – az I.T. nem lehet azonos az Ittel.
export function normalizeTitle(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/(\p{L}{2,}) (s|t|d|m|ll|re|ve)(?= |$)/gu, '$1$2')
    .replace(/(^| )i (m|ll|ve)(?= |$)/g, '$1i$2');
}
