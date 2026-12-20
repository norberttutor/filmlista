'use client';

// Felhasználói beállítások (terv-3 158.5): felhasználónként, minden eszközön ugyanazok – a user_settings táblában
// (43_user_settings.sql; egy sor felhasználónként, minden oszlop NULL = az alapérték). A Beállítások ablak Lista
// (alapszűrő), Ajánlások (Felfedezés, A nap filmje) és Értesítések szakasza írja.
// Indításkor a helyben megjegyzett érték (localStorage filmlista-beallitasok:<userId>) azonnal érvényes – így az
// alapszűrő már az első rajzolásnál a saját –, a friss a háttérben jön (loadUserSettings: betöltéskor és csendes
// újratöltéskor). Módosítás optimistán, sorba állítva (saveUserSettings); hibánál a régi érték jön vissza.
import { useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import { reportError } from '@/lib/errorLog';

const COLUMNS = ['pick_source', 'default_filters', 'discover', 'notify_off'];
const KEY = (userId) => `filmlista-beallitasok:${userId}`;
const EMPTY = Object.freeze({});

let userId = null;
let values = EMPTY; // a tárolt oszlopok (ami nincs benne vagy null: alapérték)
const listeners = new Set();

function emit(next) {
  values = Object.freeze(next);
  try {
    localStorage.setItem(KEY(userId), JSON.stringify(values));
  } catch {
    // privát ablak / tiltott tároló: csak a memóriában
  }
  for (const l of listeners) l();
}

// az adott felhasználó helyben megjegyzett beállításai (első híváskor, felhasználónként egyszer)
function ensureUser(id) {
  if (id === undefined || id === userId) return; // azonosító nélkül: a már betöltött felhasználóé
  if (typeof window === 'undefined') return;
  userId = id;
  try {
    values = Object.freeze(JSON.parse(localStorage.getItem(KEY(id)) ?? 'null') ?? {});
  } catch {
    values = EMPTY;
  }
}

// a mostani értékek (nem hookból – pl. a harang betöltője), a már betöltött felhasználóé
export function userSettings() {
  return values;
}

export function useUserSettings(id) {
  ensureUser(id);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => values,
    () => EMPTY
  );
}

// a friss sor az adatbázisból (nincs sor: minden alapérték). Hibánál a helyben tárolt marad.
export async function loadUserSettings(id) {
  ensureUser(id);
  const { data, error } = await supabase.from('user_settings').select(COLUMNS.join(', ')).maybeSingle();
  if (error) {
    console.warn('A beállítások betöltése sikertelen:', error.message);
    return;
  }
  if (id !== userId || pending) return; // közben kilépett / épp ment – a mentés eredménye a frissebb
  const next = data ?? {};
  if (COLUMNS.some((c) => JSON.stringify(next[c] ?? null) !== JSON.stringify(values[c] ?? null))) emit(next);
}

// módosítás: { oszlop: érték } (null: vissza az alapra) – azonnal érvényes, a mentés sorban egymás után
let queue = Promise.resolve();
let pending = 0;
export function saveUserSettings(patch) {
  const id = userId;
  const before = values;
  emit({ ...values, ...patch });
  pending++;
  const run = queue.then(async () => {
    const { error } = await supabase.from('user_settings').upsert({ user_id: id, ...patch }, { onConflict: 'user_id' });
    if (error) {
      reportError(error);
      // csak a most mentett mezők állnak vissza (a közben mentett többi marad)
      if (id === userId)
        emit({ ...values, ...Object.fromEntries(Object.keys(patch).map((k) => [k, before[k] ?? null])) });
      throw new Error('Nem sikerült menteni a beállítást. Ellenőrizd az internetkapcsolatot, és próbáld újra.');
    }
  });
  queue = run.catch(() => {}).finally(() => pending--);
  return run;
}
