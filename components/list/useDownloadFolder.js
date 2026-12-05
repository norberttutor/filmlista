'use client';

// Letöltési mappa (terv-3 151) a fő listán: az app megnyitásakor (és ha a lap legalább 10 percig rejtve volt) az
// asztali Chrome végignézi a kiválasztott mappa almappáit (filmenként egy), és csak a változásra reagál:
//   – új mappa, a listán lévő film (biztos találat: cím + év ±1) → „Letöltve” magától; értesítősáv „Visszavonás”-sal
//     és filmenként harangbejegyzés (Norbi döntése: ne legyen „vakon”). A megnézett filmhez nem nyúl.
//   – bizonytalan találat / listán nem lévő film / a TMDB-n sem talált → kérdés a „Döntésre vár” tálcán.
//   – eltűnt mappa, a film még „Letöltve” → „Megnézted?” a tálcán (Megnéztem → csillagok / Csak töröltem / Hagyd).
// A mostani állapothoz nem igazít (a kézzel levett „Letöltve” nem kerül vissza). Az első ellenőrzésnél (még nincs
// látott mappa) a biztos találatok egy sávval jelölődnek, harangbejegyzés nélkül. Ha egyszerre sok mappa tűnik el,
// egyetlen kérdés jön (addig mindet jelenlévőnek veszi). Sorozat (évadjelölés a névben) kimarad.
import { useEffect, useMemo, useRef, useState } from 'react';
import { addTitle, titleKey, todayDate, updateTitle } from '@/lib/titles';
import { saveRow } from '@/lib/rowSaves';
import { toast } from '@/lib/toast';
import { afterDialogs } from '@/lib/afterDialogs';
import { flyToList } from '@/lib/flyPoster';
import { reportError } from '@/lib/errorLog';
import { diffFolder, isMassGone, matchOnList, parseFolder } from '@/lib/folderName';
import {
  clearFolderRows,
  clearHandle,
  folderPermission,
  folderSupported,
  loadFolderInfo,
  loadFolderRows,
  loadHandle,
  matchFolders,
  notifyDownloaded,
  pickFolder,
  readFolderNames,
  requestFolderPermission,
  saveFolderInfo,
  saveFolderRows,
  saveHandle,
  updateFolderRow,
} from '@/lib/downloadFolder';
import { dismissNotifications } from '@/lib/notifications';

const AGAIN_MS = 10 * 60 * 1000;
const OPEN = new Set(['to_watch', 'watching']); // ezeknél jelöl / kérdez (a megnézetthez, abbahagyotthoz nem nyúl)

// „A, B és C” / „A, B és még 3 film”
function nameList(titles) {
  const names = titles.map((t) => t.title);
  if (names.length <= 3) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} és ${names.at(-1)}`;
  return `${names.slice(0, 2).join(', ')} és még ${names.length - 2} film`;
}

export function useDownloadFolder({ userId, ready, titles, titlesRef, statuses, existingKeys, onAdded, onUpdated, reloadNotifications }) {
  const [supported, setSupported] = useState(false);
  const [handle, setHandle] = useState(null);
  const [permission, setPermission] = useState(null); // 'granted' | 'prompt' | 'denied'
  const [rows, setRows] = useState([]);
  const [info, setInfo] = useState(null); // { checkedAt, films, onList, tv, waiting }
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(false);
  const [massGone, setMassGone] = useState(null); // egyszerre eltűnt sorok (a döntésig nem íródnak)
  const [busy, setBusy] = useState(() => new Set()); // épp felvett sorok
  const running = useRef(false);
  const lastRun = useRef(0);
  const handleRef = useRef(null);
  handleRef.current = handle;

  // a tárolt mappa és az utolsó ellenőrzés adatai
  useEffect(() => {
    if (!folderSupported()) return;
    setSupported(true);
    setInfo(loadFolderInfo(userId));
    let cancelled = false;
    loadHandle(userId).then(async (h) => {
      if (cancelled || !h) return;
      setHandle(h);
      setPermission(await folderPermission(h));
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const setRow = (name, changes) => setRows((rs) => rs.map((r) => (r.name === name ? { ...r, ...changes } : r)));

  // egy cím mentése a lista többi mentésével sorban (optimista)
  function saveTitle(t, changes) {
    const current = titlesRef.current.find((x) => x.id === t.id) ?? t;
    const statusName = changes.status && statuses.find((s) => s.code === changes.status)?.name;
    return saveRow(
      current,
      (r) => ({
        ...r,
        ...changes,
        ...(statusName && { status_name: statusName }),
        ...(changes.status === 'watched' && { is_downloaded: false }),
      }),
      () => updateTitle(t.id, changes),
      onUpdated
    );
  }

  // eltűnt sor kérdése: csak ha a film most is a listán, „Letöltve” és nincs megnézve
  function goneAsk(row) {
    const t = row.title_id && titlesRef.current.find((x) => x.id === row.title_id);
    return t && t.is_downloaded && OPEN.has(t.status) ? 'gone' : null;
  }

  async function check({ quiet = true } = {}) {
    const h = handleRef.current;
    if (!h || running.current) return;
    if ((await folderPermission(h)) !== 'granted') {
      setPermission('prompt');
      return;
    }
    running.current = true;
    lastRun.current = Date.now();
    setChecking(true);
    try {
      await runCheck(h, quiet);
      setError(null);
    } catch (err) {
      setError(err.message);
      if (!quiet) toast({ text: err.message });
      else console.warn('Letöltési mappa:', err.message);
    } finally {
      running.current = false;
      setChecking(false);
    }
  }

  async function runCheck(h, quiet) {
    const names = await readFolderNames(h);
    const known = await loadFolderRows();
    const first = known.length === 0;
    const present = known.filter((r) => !r.gone_at);
    // üres mappa (leválasztott meghajtó?): semmit nem változtat
    if (names.length === 0 && present.length > 0) {
      setRows(known);
      throw new Error('A letöltési mappa most üres – nem változtattam semmit. Ha a meghajtó nincs csatlakoztatva, csatlakoztasd.');
    }

    const list = titlesRef.current;
    const { added, gone, back } = diffFolder(names, known);
    const now = new Date().toISOString();
    const write = [];
    const toMark = [];
    const toSearch = [];
    let tv = 0;

    // (a sorozat- és a nem bontható mappa nem tárolódik: minden ellenőrzéskor újként jön, így számolható)
    for (const name of [...added, ...back.map((r) => r.name)]) {
      const parsed = parseFolder(name);
      if (!parsed) continue;
      if (parsed.tv) {
        tv++;
        continue;
      }
      const base = { name, query: parsed.query, query_year: parsed.year, seen_at: now, gone_at: null, tmdb_id: null, title: null, poster_path: null, release_year: null };
      const hit = matchOnList(parsed, list);
      if (hit?.sure) {
        write.push({ ...base, title_id: hit.sure.id, ask: null });
        if (OPEN.has(hit.sure.status) && !hit.sure.is_downloaded) toMark.push(hit.sure);
      } else if (hit?.unsure) {
        write.push({ ...base, title_id: hit.unsure.id, ask: OPEN.has(hit.unsure.status) && !hit.unsure.is_downloaded ? 'unsure' : null });
      } else {
        toSearch.push(base);
      }
    }
    if (toSearch.length) {
      const results = await matchFolders(toSearch.map((b) => ({ query: b.query, year: b.query_year })));
      const byKey = new Map(list.map((t) => [titleKey(t), t]));
      toSearch.forEach((b, i) => {
        const r = results[i];
        if (!r || r.error) return; // a következő ellenőrzés újra próbálja
        if (!r.hit) {
          write.push({ ...b, title_id: null, ask: 'unmatched' });
          return;
        }
        const onList = byKey.get(titleKey({ media_type: 'movie', tmdb_id: r.hit.tmdb_id }));
        if (onList) {
          write.push({ ...b, title_id: onList.id, ask: OPEN.has(onList.status) && !onList.is_downloaded ? 'unsure' : null });
        } else {
          write.push({ ...b, ...r.hit, title_id: null, ask: 'new' });
        }
      });
    }

    // eltűnt mappák – egyszerre sok: egy kérdés, addig nem íródik
    let mass = null;
    if (gone.length && !first && isMassGone(gone.length, present.length)) {
      mass = gone;
    } else {
      for (const r of gone) write.push({ ...r, gone_at: now, ask: goneAsk(r) });
    }
    setMassGone(mass);

    await saveFolderRows(userId, write);
    const byName = new Map(known.map((r) => [r.name, r]));
    for (const w of write) byName.set(w.name, { ...byName.get(w.name), ...w });
    const next = [...byName.values()];
    setRows(next);

    if (toMark.length) await markFound(toMark, first);

    const films = next.filter((r) => !r.gone_at);
    const nextInfo = {
      checkedAt: now,
      films: films.length,
      onList: films.filter((r) => r.title_id && list.some((t) => t.id === r.title_id)).length,
      tv,
    };
    setInfo(nextInfo);
    saveFolderInfo(userId, nextInfo);
  }

  // a biztos találatok „Letöltve”; a sáv egy, a harangban filmenként egy bejegyzés (az első ellenőrzésnél nem)
  async function markFound(found, first) {
    const done = [];
    await Promise.all(
      found.map((t) =>
        saveTitle(t, { is_downloaded: true }).then(
          () => done.push(t),
          (err) => reportError(err)
        )
      )
    );
    if (!done.length) return;
    const noteIds = first ? [] : await notifyDownloaded(done.map((t) => t.id));
    if (noteIds.length) reloadNotifications();
    afterDialogs(() =>
      toast({
        kind: 'downloaded',
        text: first ? (
          <>
            <b>{done.length} film</b> Letöltve jelölve – megvannak a letöltési mappádban.
          </>
        ) : (
          <>
            Letöltve jelölve: <b>{nameList(done)}</b> – {done.length === 1 ? 'megjelent' : 'megjelentek'} a mappádban.
          </>
        ),
        action: {
          label: 'Visszavonás',
          onClick: async () => {
            try {
              await Promise.all(done.map((t) => saveTitle(t, { is_downloaded: false })));
              if (noteIds.length) {
                await dismissNotifications(noteIds);
                reloadNotifications();
              }
            } catch (err) {
              toast({ text: err.message });
            }
          },
        },
        needsNet: 'action',
      })
    );
  }

  // megnyitáskor és ≥ 10 perc rejtés után
  useEffect(() => {
    if (!ready || !handle || permission !== 'granted') return;
    check();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRun.current >= AGAIN_MS) check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [ready, handle, permission]);

  // --- a mappa kiválasztása, engedély, kikapcsolás (a ⋮ „Letöltési mappa” ablakból) ---

  async function choose() {
    const picked = await pickFolder();
    if (!picked) return false;
    const old = handleRef.current;
    const same = old ? await old.isSameEntry(picked).catch(() => false) : false;
    if (!same) {
      // másik mappa: a régi sorai nem számítanak (különben mind „eltűntnek” látszana)
      await clearFolderRows();
      setRows([]);
      setMassGone(null);
      setInfo(null);
      saveFolderInfo(userId, null);
    }
    await saveHandle(userId, picked);
    handleRef.current = picked;
    setHandle(picked);
    setPermission('granted');
    setError(null);
    await check({ quiet: false });
    return true;
  }

  async function grant() {
    const h = handleRef.current;
    if (!h) return;
    const p = await requestFolderPermission(h);
    setPermission(p);
    if (p === 'granted') await check({ quiet: false });
  }

  async function turnOff() {
    await clearFolderRows();
    await clearHandle(userId);
    saveFolderInfo(userId, null);
    setHandle(null);
    setPermission(null);
    setRows([]);
    setInfo(null);
    setMassGone(null);
    setError(null);
  }

  // --- a tálca sorai ---

  const byId = useMemo(() => new Map(titles.map((t) => [t.id, t])), [titles]);
  const entries = useMemo(() => {
    const out = [];
    for (const r of rows) {
      if (!r.ask) continue;
      const t = r.title_id ? byId.get(r.title_id) : null;
      if (r.ask === 'new') {
        if (existingKeys.has(titleKey({ media_type: 'movie', tmdb_id: r.tmdb_id })) && !busy.has(r.name)) continue;
        out.push({ ...r, key: `mappa:${r.name}` });
      } else if (r.ask === 'unmatched') {
        out.push({ ...r, key: `mappa:${r.name}` });
      } else if (t) {
        out.push({ ...r, key: `mappa:${r.name}`, row: t });
      }
    }
    return out.sort((a, b) => (b.gone_at ?? b.seen_at).localeCompare(a.gone_at ?? a.seen_at));
  }, [rows, byId, existingKeys, busy]);

  const waiting = entries.length + (massGone ? 1 : 0);

  // a kérdés megválaszolva: a sor azonnal eltűnik; hibánál visszajön
  async function answer(entry, changes) {
    const before = { ask: entry.ask, title_id: entry.title_id };
    setRow(entry.name, changes);
    try {
      await updateFolderRow(entry.name, changes);
    } catch (err) {
      setRow(entry.name, before);
      toast({ text: err.message });
      throw err;
    }
    return () =>
      updateFolderRow(entry.name, before)
        .then(() => setRow(entry.name, before))
        .catch((err) => toast({ text: err.message }));
  }

  const undoToast = (text, undo) =>
    toast({ kind: 'delete', text, action: { label: 'Visszavonás', onClick: undo }, needsNet: 'action' });

  const setIn = (key, on) =>
    setBusy((s) => {
      const next = new Set(s);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const actions = {
    // új, listán nem lévő film: felvétel letöltöttként
    async add(entry, posterEl) {
      if (busy.has(entry.name)) return;
      setIn(entry.name, true);
      try {
        const added = await addTitle({ media_type: 'movie', tmdb_id: entry.tmdb_id });
        const row = await updateTitle(added.id, { is_downloaded: true });
        if (posterEl && entry.poster_path) flyToList(posterEl, posterEl.currentSrc || posterEl.src);
        onAdded(row);
        await answer(entry, { ask: null, title_id: row.id });
      } catch (err) {
        toast({ text: err.message });
      } finally {
        setIn(entry.name, false);
      }
    },
    async skip(entry) {
      const undo = await answer(entry, { ask: null }).catch(() => null);
      if (undo) undoToast(`${entry.title ?? entry.query} – kihagyva.`, undo);
    },
    // bizonytalan találat: „Igen, letöltve” / „Nem ez”
    async confirm(entry) {
      try {
        await answer(entry, { ask: null });
        await saveTitle(entry.row, { is_downloaded: true });
      } catch (err) {
        toast({ text: err.message });
      }
    },
    async notThis(entry) {
      const undo = await answer(entry, { ask: null, title_id: null }).catch(() => null);
      if (undo) undoToast(`${entry.name} – nem ${entry.row.title}.`, undo);
    },
    // eltűnt: „Megnéztem” (utána csillagok, ha még nincs értékelése) / „Csak töröltem” / „Hagyd”
    async watched(entry) {
      try {
        await answer(entry, { ask: entry.row.my_rating ? null : 'rate' });
        await saveTitle(entry.row, { status: 'watched', watched_at: entry.row.watched_at ?? todayDate() });
      } catch (err) {
        toast({ text: err.message });
      }
    },
    async deleted(entry) {
      try {
        await answer(entry, { ask: null });
        await saveTitle(entry.row, { is_downloaded: false });
      } catch (err) {
        toast({ text: err.message });
      }
    },
    async keep(entry) {
      await answer(entry, { ask: null }).catch(() => {});
    },
    async rate(entry, n) {
      if (!n) return;
      try {
        await answer(entry, { ask: null });
        await saveTitle(entry.row, { my_rating: n });
      } catch (err) {
        toast({ text: err.message });
      }
    },
    async later(entry) {
      await answer(entry, { ask: null }).catch(() => {});
    },
    async dismiss(entry) {
      const undo = await answer(entry, { ask: null }).catch(() => null);
      if (undo) undoToast('Elvetve.', undo);
    },
    // egyszerre sok eltűnt mappa: egyenként kérdez, vagy mind kérdés nélkül eltűntnek számít
    async massAnswer(askEach) {
      const list = massGone ?? [];
      const now = new Date().toISOString();
      const write = list.map((r) => ({ ...r, gone_at: now, ask: askEach ? goneAsk(r) : null }));
      const names = new Map(write.map((w) => [w.name, w]));
      const before = new Map(list.map((r) => [r.name, r]));
      // egyszerre: a tömeges sor helyén rögtön az egyenkénti kérdések (közte ne legyen üres a tálca)
      setRows((rs) => rs.map((r) => names.get(r.name) ?? r));
      setMassGone(null);
      try {
        await saveFolderRows(userId, write);
      } catch (err) {
        setRows((rs) => rs.map((r) => before.get(r.name) ?? r));
        setMassGone(list);
        toast({ text: err.message });
      }
    },
  };

  return {
    supported,
    handle,
    folderName: handle?.name ?? null,
    permission,
    info: info && { ...info, waiting },
    error,
    checking,
    entries,
    massGone: massGone?.length ?? 0,
    waiting,
    busy,
    check: () => check({ quiet: false }),
    choose,
    grant,
    turnOff,
    ...actions,
  };
}
