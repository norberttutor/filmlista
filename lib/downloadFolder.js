import { supabase } from '@/lib/supabase';
import { apiPost } from '@/lib/api';
import { fetchAll } from '@/lib/fetchAll';
import { reportError } from '@/lib/errorLog';
import { isSkippedFolder } from '@/lib/folderName';
import { budapestDay, formatDate, todayDate } from '@/lib/titles';

// Letöltési mappa (terv-3 151): a kiválasztott mappa (File System Access API – csak asztali Chrome / Edge) eszközönként
// és felhasználónként IndexedDB-ben; a látott almappák és a függő kérdések a folder_items táblában
// (supabase/39_download_folder.sql). A felület: components/list/useDownloadFolder.js.

export const folderSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// --- a kiválasztott mappa (IndexedDB: felhasználónként egy) ---

const DB_NAME = 'filmlista-mappa';
const STORE = 'handles';
// ha a tárolás nem megy (privát ablak; a teszt mappája nem tárolható), a munkamenet végéig a memóriában
const memory = new Map();

function withStore(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(STORE, mode);
        const req = run(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req?.result);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      } catch (err) {
        db.close();
        reject(err);
      }
    };
  });
}

export async function loadHandle(userId) {
  if (memory.has(userId)) return memory.get(userId);
  try {
    return (await withStore('readonly', (s) => s.get(userId))) ?? null;
  } catch {
    return null;
  }
}

export async function saveHandle(userId, handle) {
  memory.set(userId, handle);
  try {
    await withStore('readwrite', (s) => s.put(handle, userId));
  } catch (err) {
    console.warn('A letöltési mappa nem tárolható ezen a gépen:', err?.message);
  }
}

export async function clearHandle(userId) {
  memory.delete(userId);
  try {
    await withStore('readwrite', (s) => s.delete(userId));
  } catch {
    // nincs mit törölni
  }
}

// a mappa kiválasztása (felhasználói kattintásra); mégse: null
export async function pickFolder() {
  try {
    return await window.showDirectoryPicker({ id: 'filmlista-letoltes', mode: 'read' });
  } catch (err) {
    if (err?.name === 'AbortError') return null;
    throw new Error('A mappa nem választható ki. Próbáld újra, vagy válassz másik mappát.');
  }
}

// 'granted' | 'prompt' | 'denied'
export async function folderPermission(handle) {
  try {
    return await handle.queryPermission({ mode: 'read' });
  } catch {
    return 'denied';
  }
}

// csak felhasználói kattintásra hívható (a böngésző kérdez)
export async function requestFolderPermission(handle) {
  try {
    return await handle.requestPermission({ mode: 'read' });
  } catch {
    return 'denied';
  }
}

// az almappák neve (a fájlok és a rejtett / rendszermappák nélkül)
export async function readFolderNames(handle) {
  const names = [];
  try {
    for await (const entry of handle.values()) {
      if (entry.kind === 'directory' && !isSkippedFolder(entry.name)) names.push(entry.name);
    }
  } catch (err) {
    const gone = err?.name === 'NotFoundError';
    throw new Error(
      gone
        ? 'A letöltési mappa nem található (áthelyezted, vagy a meghajtó nincs csatlakoztatva). Válaszd ki újra a Beállítások „Letöltési mappa” szakaszában (⋮ menü).'
        : 'A letöltési mappa most nem olvasható. Később magától újrapróbálom.'
    );
  }
  return names;
}

// --- utolsó ellenőrzés (eszközönként: a menüpont leírásához és az ablakhoz) ---

// „ma 21:40” / „tegnap 21:40” / „2026. 12. 01. 21:40”
export function checkedText(iso) {
  const time = new Date(iso).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Budapest' });
  const diff = Math.round((Date.parse(todayDate()) - Date.parse(budapestDay(iso))) / 864e5);
  return `${diff <= 0 ? 'ma' : diff === 1 ? 'tegnap' : formatDate(iso)} ${time}`;
}

const infoKey = (userId) => `filmlista-mappa:${userId}`;

export function loadFolderInfo(userId) {
  try {
    return JSON.parse(localStorage.getItem(infoKey(userId)) ?? 'null');
  } catch {
    return null;
  }
}

export function saveFolderInfo(userId, info) {
  try {
    if (info) localStorage.setItem(infoKey(userId), JSON.stringify(info));
    else localStorage.removeItem(infoKey(userId));
  } catch {
    // nem baj: a következő ellenőrzés újra kiszámolja
  }
}

// --- adatbázis ---

const COLUMNS = 'name, query, query_year, title_id, tmdb_id, title, poster_path, release_year, ask, seen_at, gone_at, corrected_at';

const saveError = (error) => {
  reportError(error);
  return new Error('Nem sikerült menteni a letöltési mappa változását. Próbáld újra.');
};

export async function loadFolderRows() {
  const { data, error } = await fetchAll(() => supabase.from('folder_items').select(COLUMNS).order('name'));
  if (error) {
    reportError(error);
    throw new Error('A letöltési mappa adatai nem tölthetők be. Később magától újrapróbálom.');
  }
  return data;
}

// új / változott sorok (a teljes sor; név szerint felülír)
export async function saveFolderRows(userId, rows) {
  if (!rows.length) return;
  const { error } = await supabase
    .from('folder_items')
    .upsert(rows.map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,name' });
  if (error) throw saveError(error);
}

export async function updateFolderRow(name, changes) {
  const { error } = await supabase.from('folder_items').update(changes).eq('name', name);
  if (error) throw saveError(error);
}

// másik mappa / kikapcsolás: a régi mappa sorai nem számítanak (különben mind „eltűntnek” látszana)
export async function clearFolderRows() {
  const { error } = await supabase.from('folder_items').delete().not('name', 'is', null);
  if (error) throw saveError(error);
}

// a listán nem lévő mappák filmje a TMDB-n, 12-esével
const MATCH_BATCH = 12;
export async function matchFolders(items) {
  const out = [];
  for (let i = 0; i < items.length; i += MATCH_BATCH) {
    const part = items.slice(i, i + MATCH_BATCH);
    const { results } = await apiPost('/api/folder/match', {
      items: part.map(({ query, year }) => ({ query, year: year ?? null })),
    });
    out.push(...results);
  }
  return out;
}

// harangbejegyzés filmenként (Norbi döntése); újraletöltésnél a régi bejegyzés éled fel. → az írt sorok:
// [{ id, title_id }]
export async function notifyDownloaded(titleIds) {
  if (!titleIds.length) return [];
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('notifications')
    .upsert(
      titleIds.map((title_id) => ({
        title_id,
        season_number: 0,
        kind: 'downloaded',
        created_at: now,
        read_at: null,
        dismissed_at: null,
      })),
      { onConflict: 'title_id,season_number,kind' }
    )
    .select('id, title_id');
  if (error) {
    reportError(error);
    return [];
  }
  return data;
}
