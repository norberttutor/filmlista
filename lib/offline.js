// Offline indulás (terv-3 44): a service worker (public/sw.js) regisztrálása, a legutóbbi lista
// helyben (IndexedDB) és a hálózat állapota. A lista így azonnal megjelenik a tárolt állapotból,
// net nélkül csak olvasható, és a friss adat a háttérben érkezik.
import { useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';

// a service worker csak a kiadott (production) változatban: fejlesztés közben a régi fájlokat adná
export function registerServiceWorker() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  const sendAssets = async () => {
    const reg = await navigator.serviceWorker.ready;
    const urls = performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((u) => u.includes('/_next/static/'));
    reg.active?.postMessage({ type: 'assets', urls });
  };
  // a lap betöltése után kicsivel: addigra minden programfájl és betűtípus megjött
  const later = () => setTimeout(() => sendAssets().catch(() => {}), 3000);
  navigator.serviceWorker
    .register('/sw.js')
    .then(() => (document.readyState === 'complete' ? later() : window.addEventListener('load', later, { once: true })))
    .catch((err) => console.warn('A service worker nem települt:', err.message));
}

// --- a lista helyben (IndexedDB: felhasználónként egy pillanatkép) ---

const DB_NAME = 'filmlista';
const STORE = 'snapshots';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(mode, run) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// { savedAt, titles, statuses, franchises, orders, notifications } vagy null; hibánál is null
// (privát ablak, letiltott tárhely – a lista ilyenkor egyszerűen a hálózatról jön)
export async function loadSnapshot(userId) {
  try {
    return (await withStore('readonly', (s) => s.get(userId))) ?? null;
  } catch {
    return null;
  }
}

export async function saveSnapshot(userId, data) {
  if (wiping) return; // ürítés után az újratöltésig ne kerüljön vissza (clearLocalData)
  try {
    await withStore('readwrite', (s) => s.put({ ...data, savedAt: new Date().toISOString() }, userId));
  } catch (err) {
    console.warn('A lista helyi mentése sikertelen:', err?.message);
  }
}

// kilépéskor: a gépen ne maradjon a lista
export async function clearSnapshots() {
  try {
    await withStore('readwrite', (s) => s.clear());
  } catch {
    // nincs mit törölni
  }
  // a lista borítói is (public/sw.js – a tárolt lista alapján igazítja a borítótárolót)
  navigator.serviceWorker?.controller?.postMessage({ type: 'posters' });
}

// --- helyben tárolt adatok (terv-3 158.4, Beállítások → Adatok → Ezen az eszközön) ---

const OWN_CACHE = 'filmlista-'; // a service worker tárolói (public/sw.js)
const IMAGE_CACHE = /^filmlista-(posters|images)-/;
let wiping = false;

// { bytes (null: a böngésző nem mondja meg), titles (a tárolt lista címei; null: nincs tárolt lista), images }
export async function localDataInfo(userId) {
  const [estimate, snap, images] = await Promise.all([
    navigator.storage?.estimate?.().catch(() => null),
    loadSnapshot(userId),
    countImages(),
  ]);
  return { bytes: estimate?.usage ?? null, titles: snap?.titles?.length ?? null, images };
}

async function countImages() {
  if (typeof caches === 'undefined') return 0;
  try {
    let n = 0;
    for (const name of await caches.keys()) {
      if (IMAGE_CACHE.test(name)) n += (await (await caches.open(name)).keys()).length;
    }
    return n;
  } catch {
    return 0;
  }
}

// A tárolt lista (minden felhasználóé ezen az eszközön) és a service worker tárolói törlődnek, utána újratölt: minden a
// netről jön, a service worker újra feltölti. Nem törlődik: a belépés, a beállítások (localStorage), a letöltési mappa
// (IndexedDB, saját adatbázis) – és a lista sem, az az adatbázisban van.
export async function clearLocalData() {
  wiping = true;
  try {
    await withStore('readwrite', (s) => s.clear());
  } catch {
    // nincs mit törölni
  }
  if (typeof caches !== 'undefined') {
    try {
      for (const name of await caches.keys()) if (name.startsWith(OWN_CACHE)) await caches.delete(name);
    } catch {
      // a tároló nem érhető el – ami maradt, azt a service worker használja tovább
    }
  }
  location.reload();
}

// --- a hálózat állapota ---

function subscribe(onChange) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

// true, ha a böngésző szerint van hálózat (a tényleges elérhetőséget a lekérdezés hibája mutatja)
export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

// a bejelentkezés helyben tárolt adatai (a Supabase kliens tárolójából) – net nélkül, lejárt
// tokennel a getSession() nem ad munkamenetet, de a tárolt lista megmutatható
export function storedSession(storageKey) {
  try {
    const s = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    return s?.user?.id ? s : null;
  } catch {
    return null;
  }
}

// Kilépés (S7). A kliens előbb helyben léptet ki (a munkamenet törlődik, SIGNED_OUT), és csak utána szól a szervernek.
// Net nélkül vagy lejárt tokennel viszont a supabase.auth.signOut() nem csinál semmit: előbb megújítaná a tokent, az
// nem sikerül (és sokáig újrapróbálja). Ilyenkor mi lépünk ki: a tárolt munkamenet és lista törlődik, és az oldal
// újratölt – a belépési oldal jön. A szerveren a token a lejáratáig érvényes marad, de nálunk már nincs meg (az adatot
// úgyis az RLS védi).
const SIGN_OUT_WAIT_MS = 5000;

export async function signOut() {
  const key = supabase.auth.storageKey;
  const before = storedSession(key)?.refresh_token;
  if (navigator.onLine) {
    const result = await Promise.race([
      supabase.auth.signOut({ scope: 'local' }).catch((error) => ({ error })),
      new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), SIGN_OUT_WAIT_MS)),
    ]);
    // a kliens már kiléptetett (a SIGNED_OUT a többit elintézte) – vagy a lassú válasz alatt új belépés történt: ahhoz
    // nem nyúlunk. Tároló nélkül (before üres) csak abból látszik, hogy sikerült, hogy a kérés véget ért
    if (before ? storedSession(key)?.refresh_token !== before : !result.timedOut) return;
    console.warn('Kilépés helyben:', result.timedOut ? 'a szerver nem válaszolt' : result.error?.message);
  }
  try {
    for (const suffix of ['', '-user', '-code-verifier']) localStorage.removeItem(key + suffix);
  } catch {
    // a tároló nem érhető el – az újratöltés után is belépve maradna; nincs mit tenni
  }
  await clearSnapshots();
  location.reload();
}

// Kilépés minden eszközről (terv-3 158.2, Beállítások → Fiók): a szerver a fiók minden munkamenetét visszavonja – a
// többi eszköz a tokenje lejártakor (legfeljebb egy óra) lép ki, ez rögtön (a SIGNED_OUT a többit elintézi, mint a
// sima kilépésnél). Hibánál (net, szerver) helyben sem lép ki: a hiba szövegét dobja, újrapróbálható.
export async function signOutEverywhere() {
  const result = await Promise.race([
    supabase.auth.signOut({ scope: 'global' }).catch((error) => ({ error })),
    new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), SIGN_OUT_WAIT_MS)),
  ]);
  if (result.timedOut || result.error) {
    throw new Error('Nem sikerült mindenhol kiléptetni: a szerver nem érhető el. Ellenőrizd az internetkapcsolatot, és próbáld újra.');
  }
}
