import { supabase } from '@/lib/supabase';
import { reportError } from '@/lib/errorLog';
import { saveUserSettings, userSettings } from '@/lib/userSettings';

// Az értesítések fajtái (terv-3 158.9, a Beállítások Értesítések szakasza): fajtánként kikapcsolható
// (user_settings.notify_off: { fajta: mióta }). A kikapcsolt fajta a harangban nem látszik (a gyűjtők tovább írják);
// visszakapcsoláskor a kikapcsolt idő alatt jöttek olvasottak lesznek (nem zúdulnak a harangba).
// icon: MoreMenu ICONS; color: a fajta színe (a harang data-kind színeivel egyezik)
export const NOTIFY_KINDS = [
  { kind: 'season_announced', name: 'Új évadot jelentettek be', description: 'A listádon lévő sorozat következő évadáról, a várható dátummal', icon: 'cal', color: 'var(--c-indigo)' },
  { kind: 'season_aired', name: 'Megjelent egy új évad', description: 'A bejelentett évad első része megjelent', icon: 'play', color: 'var(--c-sage)' },
  { kind: 'movie_digital', name: 'Digitálisan is megjelent', description: 'A moziban futó film már letölthető vagy streamelhető', icon: 'download', color: 'var(--c-sky)' },
  { kind: 'downloaded', name: 'Letöltve', description: 'Megjelent a letöltési mappádban', icon: 'folderCheck', color: 'var(--c-sky)' },
  { kind: 'collection_new', name: 'Új rész egy franchise-ban', description: 'Új film a franchise TMDB-gyűjteményében', icon: 'clap', color: 'var(--c-coral)' },
  { kind: 'person_new', name: 'Követett alkotó új filmje', description: 'A követett színészek és rendezők bejelentett filmjei', icon: 'user', color: 'var(--c-indigo)' },
  { kind: 'mama_interested', name: 'Mamát érdekli', description: 'Mama a saját oldalán jelölte', icon: 'mama', color: 'var(--accent-2)' },
];

// a kikapcsolt fajták (a mostani beállításokból)
export const mutedKinds = () => Object.keys(userSettings().notify_off ?? {});

// A harangban megjelenők: a törölt (pl. épp visszavonható törlés alatt álló) cím / franchise
// értesítése nem látszik. A harang és az app ikonjának száma is ebből számol (kódaudit #20).
// Mama visszavont „Érdekel”-je (vagy utólagos „Nem érdekel”-je) után a „Mamát érdekli” sem látszik (S4).
// titles: Map (id → sor); franchises: amin a .has(id) működik (Map / Set)
export function shownNotifications(notifications, titles, franchises) {
  const muted = new Set(mutedKinds()); // a Beállításokban kikapcsolt fajták (terv-3 158.9)
  return notifications.filter((n) => {
    if (muted.has(n.kind)) return false;
    if (n.kind === 'person_new') return true; // a követett személy új filmje (M4) nem címhez kötődik: mindig látszik
    if (n.kind === 'collection_new') return franchises.has(n.franchise_id);
    if (n.kind === 'mama_interested') return MAMA_WANTED.has(titles.get(n.title_id)?.mama_status);
    return titles.has(n.title_id);
  });
}
const MAMA_WANTED = new Set(['interested', 'received']);

// Értesítések (új évad – 10_notifications.sql; film digitális megjelenése –
// 14_release_dates.sql; új rész egy franchise TMDB-gyűjteményében – 21_collection_parts.sql, ezt a
// lib/titles.js refreshCollectionParts() írja). Betöltéskor előbb az adatbázis megírja a közben megjelent évadokról és
// filmekről szólókat, aztán jön a legutóbbi 30 (a töröltek – dismissed_at – nélkül). collect: false – csak a
// lista (az élő szinkron – terv-3 86 – egy már megírt értesítésre tölt újra; a gyűjtés újabb sort írna)
export async function loadNotifications({ collect = true } = {}) {
  if (collect) {
    const collected = await Promise.all([
      supabase.rpc('collect_season_notifications'),
      supabase.rpc('collect_release_notifications'),
    ]);
    for (const { error: collectError } of collected) {
      if (collectError) console.warn('Értesítések gyűjtése sikertelen:', collectError.message);
    }
  }

  let query = supabase
    .from('notifications')
    .select('id, title_id, season_number, kind, air_date, created_at, read_at, franchise_id, part_tmdb_id, part_title, part_poster_path, part_year, person_id, person_name, person_profile_path')
    .is('dismissed_at', null);
  // a kikapcsolt fajták ne foglalják a 30 helyet (terv-3 158.9)
  const muted = mutedKinds();
  if (muted.length) query = query.not('kind', 'in', `(${muted.join(',')})`);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(30);
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült betölteni az értesítéseket.');
  }
  return data;
}

// a harang kinyitásakor a látott (betöltött) olvasatlanok olvasottak lesznek – csak ezek: ami közben
// keletkezett (pl. Mama jelölése), de még nem töltődött be, olvasatlan marad
export async function markNotificationsRead(ids) {
  if (ids.length === 0) return;
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
    .is('read_at', null);
  if (error) console.warn('Az értesítések olvasottra állítása sikertelen:', error.message);
}

// törlés a harangból (18_notification_dismiss.sql): a sor csak elrejtett lesz, így a gyűjtők nem
// írják újra; a visszavonás (restore) újra láthatóvá teszi
export async function dismissNotifications(ids) {
  const { error } = await supabase.from('notifications').update({ dismissed_at: new Date().toISOString() }).in('id', ids);
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült törölni az értesítést. Próbáld újra.');
  }
}

export async function restoreNotifications(ids) {
  const { error } = await supabase.from('notifications').update({ dismissed_at: null }).in('id', ids);
  if (error) {
    reportError(error);
    throw new Error('Nem sikerült visszahozni az értesítést. Próbáld újra.');
  }
}

// Fajtánként az utolsó 5 értesítés (terv-3 158.9, a Beállítások Értesítések szakaszának előzménye) – a töröltek is
// (dismissed_at), a címhez kötődőknél a cím neve és borítója, a gyűjteményénél a franchise neve.
// Válasz: { fajta: [értesítés…] }
export async function notificationHistory() {
  const results = await Promise.all(
    NOTIFY_KINDS.map(({ kind }) =>
      supabase
        .from('notifications')
        .select('id, kind, title_id, season_number, air_date, created_at, dismissed_at, franchise_id, part_title, part_poster_path, part_year, person_name, titles(title, poster_path), franchises(name)')
        .eq('kind', kind)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(5)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed) {
    reportError(failed.error);
    throw new Error('Nem sikerült betölteni az értesítések előzményét. Próbáld újra.');
  }
  return Object.fromEntries(NOTIFY_KINDS.map(({ kind }, i) => [kind, results[i].data]));
}

// egy fajta be- / kikapcsolása. Visszakapcsoláskor a kikapcsolt idő alatt jöttek olvasottak lesznek (előbb ez, és
// csak utána látszanak újra – különben egy pillanatra a harang számába kerülnének). A „mióta” a fajta legutóbbi
// értesítésének created_at-je, nem a gép órája: az az adatbáziséhoz képest siethet / késhet.
// Sorban egymás után: minden fajta egy mezőben van, két gyors kapcsolás különben felülírná egymást.
let kindQueue = Promise.resolve();
export function setKindMuted(kind, muted) {
  const run = kindQueue.then(() => applyKindMuted(kind, muted));
  kindQueue = run.catch(() => {});
  return run;
}

async function applyKindMuted(kind, muted) {
  let since = userSettings().notify_off?.[kind];
  if (muted) {
    const { data, error } = await supabase
      .from('notifications')
      .select('created_at')
      .eq('kind', kind)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) {
      reportError(error);
      throw new Error('Nem sikerült kikapcsolni. Ellenőrizd az internetkapcsolatot, és próbáld újra.');
    }
    since = data[0]?.created_at ?? new Date(0).toISOString();
  } else if (since) {
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('kind', kind)
      .is('read_at', null)
      .gt('created_at', since);
    if (error) {
      reportError(error);
      throw new Error('Nem sikerült visszakapcsolni. Ellenőrizd az internetkapcsolatot, és próbáld újra.');
    }
  }
  // a többi fajta a mostani beállításból (a várakozás alatt a friss sor is megjöhetett)
  const off = { ...(userSettings().notify_off ?? {}) };
  if (muted) off[kind] = since;
  else delete off[kind];
  await saveUserSettings({ notify_off: Object.keys(off).length ? off : null });
}
