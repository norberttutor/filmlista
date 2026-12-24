'use client';

// Felhasználói beállítások (terv-3 158.5): felhasználónként, minden eszközön ugyanazok – a user_settings táblában
// (43_user_settings.sql; egy sor felhasználónként, minden oszlop NULL = az alapérték). A Beállítások ablak Lista
// (alapszűrő), Ajánlások (Felfedezés, A nap filmje) és Értesítések szakasza írja.
// Indításkor a helyben megjegyzett érték (localStorage filmlista-beallitasok:<userId>) azonnal érvényes – így az
// alapszűrő már az első rajzolásnál a saját –, a friss a háttérben jön (loadUserSettings: betöltéskor, csendes
// újratöltéskor és a Beállítások megnyitásakor). Módosítás optimistán, sorba állítva (saveUserSettings); hibánál az
// utoljára mentett érték jön vissza.
import { useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import { reportError } from '@/lib/errorLog';

const COLUMNS = ['pick_source', 'default_filters', 'discover', 'notify_off'];
const KEY = (userId) => `filmlista-beallitasok:${userId}`;
const EMPTY = Object.freeze({});

let userId = null;
// a tárolt oszlopok (ami nincs benne vagy null: alapérték) = az adatbázis utolsó ismert állapota (confirmed) + a még
// nem mentett módosítások (pending), sorrendben
let values = EMPTY;
let confirmed = EMPTY;
let pending = [];
let writes = 0; // minden módosításnál lép: a közben indult betöltés válasza régebbi lehet
const listeners = new Set();
const merged = () => Object.assign({}, confirmed, ...pending);

function emit(next) {
  values = Object.freeze(next);
  try {
    localStorage.setItem(KEY(userId), JSON.stringify(values));
  } catch {
    // privát ablak / tiltott tároló: csak a memóriában
  }
  for (const l of listeners) l();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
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
  confirmed = values;
  pending = [];
}

// a mostani értékek (nem hookból – pl. a harang betöltője), a már betöltött felhasználóé
export function userSettings() {
  return values;
}

export function useUserSettings(id) {
  ensureUser(id);
  return useSyncExternalStore(subscribe, () => values, () => EMPTY);
}

// a friss sor az adatbázisból (nincs sor: minden alapérték). Hibánál a helyben tárolt marad.
export async function loadUserSettings(id) {
  ensureUser(id);
  const startedAt = writes;
  // csak élő belépéssel: lejárt, épp meg nem újítható tokennel a kérés névtelenül menne, és hiba nélkül „nincs sor” lenne
  // a válasz – minden beállítás visszaállna az alapra
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return;
  const { data, error } = await supabase.from('user_settings').select(COLUMNS.join(', ')).maybeSingle();
  if (error) {
    console.warn('A beállítások betöltése sikertelen:', error.message);
    return;
  }
  // közben kilépett, vagy módosított (akkor is, ha az már mentődött) – a módosítás a frissebb
  if (id !== userId || pending.length || writes !== startedAt) return;
  const next = data ?? {};
  confirmed = next;
  if (COLUMNS.some((c) => JSON.stringify(next[c] ?? null) !== JSON.stringify(values[c] ?? null))) emit(next);
}

// módosítás: { oszlop: érték } (null: vissza az alapra) – azonnal érvényes, a mentés sorban egymás után
let queue = Promise.resolve();
export function saveUserSettings(patch) {
  const id = userId;
  const entry = { ...patch };
  pending = [...pending, entry];
  writes++;
  emit(merged());
  const run = queue.then(async () => {
    const { error } = await supabase
      .from('user_settings')
      .upsert({ user_id: id, ...patch }, { onConflict: 'user_id' })
      .then(null, (err) => ({ error: err }));
    if (id === userId) {
      pending = pending.filter((p) => p !== entry);
      if (!error) confirmed = { ...confirmed, ...patch };
      // hibánál csak ez a módosítás esik ki: a közben indított újabb (ugyanarra a mezőre is) marad
      else emit(merged());
    }
    if (error) {
      reportError(error);
      throw new Error('Nem sikerült menteni a beállítást. Ellenőrizd az internetkapcsolatot, és próbáld újra.');
    }
  });
  queue = run.catch(() => {});
  return run;
}
