import { supabase } from '@/lib/supabase';
import { apiPost } from '@/lib/api';
import { titleKey } from '@/lib/titles';
import { reportError } from '@/lib/errorLog';

// „Döntésre vár” (terv-3 150): az ncore „Filmlista” könyvjelzőiből érkező filmek. A hírcsatornát a szerver olvassa
// (/api/ncore/sync → ncore_items); itt a betöltés, a csoportosítás és a döntés megjegyzése.

const SYNC_ROUNDS = 3; // ha sok az új feltöltés, a szerver adagokban dolgozza fel

// a hírcsatorna új feltöltései az adatbázisba; false: ennek a fióknak nincs hírcsatornája
export async function syncNcore() {
  for (let i = 0; i < SYNC_ROUNDS; i++) {
    const r = await apiPost('/api/ncore/sync');
    if (!r.enabled) return false;
    if (!r.more) break;
  }
  return true;
}

// a döntésre váró feltöltések (legújabb könyvjelző elöl)
export async function loadNcoreItems() {
  const { data, error } = await supabase
    .from('ncore_items')
    .select('ncore_id, name, media_type, query, query_year, tmdb_id, title, poster_path, release_year, imdb_rating, bookmarked_at')
    .is('decided_at', null)
    .order('bookmarked_at', { ascending: false, nullsFirst: false })
    .order('ncore_id', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}

// a gyűjtő sorai: filmenként egy (több változat / sorozatrész egy sorban, a legutóbbi könyvjelző ideje), a
// TMDB-n nem talált feltöltés külön; ami már a listán van, vagy „Nem érdekel”, az kimarad
export function inboxEntries(items, existingKeys, hidden) {
  const byKey = new Map();
  const unmatched = [];
  for (const it of items) {
    if (it.tmdb_id == null) {
      unmatched.push({ key: `ncore:${it.ncore_id}`, matched: false, ncoreIds: [it.ncore_id], ...it });
      continue;
    }
    const key = titleKey(it);
    if (existingKeys.has(key) || hidden.has(key)) continue;
    const entry = byKey.get(key);
    if (entry) entry.ncoreIds.push(it.ncore_id);
    else byKey.set(key, { key, matched: true, ncoreIds: [it.ncore_id], ...it });
  }
  return [...byKey.values(), ...unmatched];
}

// a döntés: a film minden feltöltése eldöntött (a később érkező újabb változata is – azt a szerver a listán
// lévőként, vagy a „Nem érdekel” szűrése rejti el); undo: vissza döntésre várónak
export async function markDecided(entry, decided = true) {
  const q = supabase.from('ncore_items').update({ decided_at: decided ? new Date().toISOString() : null });
  const { error } = entry.matched
    ? await q.eq('media_type', entry.media_type).eq('tmdb_id', entry.tmdb_id)
    : await q.eq('ncore_id', entry.ncore_id);
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült menteni a döntést. Próbáld újra.');
  }
}
