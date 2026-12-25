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
import { addTitle, titleKey, todayDate, unflag, updateTitle } from '@/lib/titles';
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
const MARK_PARALLEL = 6; // az első ellenőrzés száz találatánál se induljon száz mentés egyszerre
// a futó ellenőrzés elavult (közben másik mappa / kikapcsolás): nem írhat tovább
const STALE = Symbol('stale');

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
  const runP = useRef(null); // a futó ellenőrzés (a mappaváltás / kikapcsolás megvárja)
  const gen = useRef(0); // mappaváltáskor / kikapcsoláskor lép: a régebbi ellenőrzés nem ír tovább
  const lastRun = useRef(0);
  const touched = useRef(new Map()); // a futó ellenőrzés alatt megválaszolt sorok (név → változás)
  const handleRef = useRef(null);
  handleRef.current = handle;

  // a tárolt mappa és az utolsó ellenőrzés adatai; a meglévő kérdések a mappa olvasása nélkül is látszanak
  // (lejárt engedélynél, leválasztott meghajtónál is megválaszolhatók)
  useEffect(() => {
    if (!folderSupported()) return;
    setSupported(true);
    setInfo(loadFolderInfo(userId));
    let cancelled = false;
    loadHandle(userId).then(async (h) => {
      if (cancelled || !h) return;
      setHandle(h);
      setPermission(await folderPermission(h));
      const known = await loadFolderRows().catch((err) => {
        reportError(err);
        return null;
      });
      // ha közben az ellenőrzés már betöltötte (vagy másik mappa jött), az az erősebb; a még futót nem várja meg (ha
      // elbukik, a kérdések nem jelennének meg)
      if (!cancelled && known && handleRef.current === h) setRows((rs) => (rs.length ? rs : known));
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  function setRow(name, changes) {
    if (running.current) touched.current.set(name, { ...touched.current.get(name), ...changes });
    setRows((rs) => rs.map((r) => (r.name === name ? { ...r, ...changes } : r)));
  }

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
        ...(changes.status && unflag(r, changes.status)),
      }),
      () => updateTitle(t.id, changes),
      onUpdated
    );
  }

  // „új a mappában” film, ami közben máshonnan (kereső, ncore, másik változat) került a listára: a mappa hozzá kötődik
  // (a sor az új kérdésével; null: nincs a listán)
  function linkToList(row) {
    const t = row.ask === 'new' && titlesRef.current.find((x) => x.media_type === 'movie' && x.tmdb_id === row.tmdb_id);
    return t ? { ...row, title_id: t.id, ask: OPEN.has(t.status) && !t.is_downloaded ? 'unsure' : null } : null;
  }

  // eltűnt sor kérdése: csak ha a film most is a listán, „Letöltve” és nincs megnézve – és nincs meg egy másik
  // mappában (presentIds: a jelen lévő mappák címei; pl. a 1080p eltűnt, de a 2160p megvan)
  function goneAsk(row, presentIds) {
    if (row.title_id && presentIds.has(row.title_id)) return null;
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
    // az engedély kérdezése alatt indulhatott másik ellenőrzés, vagy jöhetett másik mappa
    if (running.current || handleRef.current !== h) return;
    running.current = true;
    touched.current.clear();
    lastRun.current = Date.now();
    setChecking(true);
    const myGen = gen.current;
    const run = (async () => {
      try {
        await runCheck(h, myGen);
        setError(null);
      } catch (err) {
        if (err === STALE) return;
        setError(err.message);
        if (!quiet) toast({ text: err.message });
        else console.warn('Letöltési mappa:', err.message);
      } finally {
        running.current = false;
        setChecking(false);
      }
    })();
    runP.current = run;
    await run;
  }

  // a futó ellenőrzés leállítása (mappaváltás, kikapcsolás előtt): a következő várakozási pontján kilép
  async function stopCheck() {
    gen.current++;
    await runP.current;
  }

  async function runCheck(h, myGen) {
    const alive = () => {
      if (myGen !== gen.current) throw STALE;
    };
    // ami az ellenőrzés közben megválaszolódott, az a betöltött sorokban még kérdés – ne jöjjön vissza
    const answered = (rs) => rs.map((r) => ({ ...r, ...touched.current.get(r.name) }));
    const names = await readFolderNames(h);
    alive();
    const known = await loadFolderRows();
    alive();
    const first = known.length === 0;
    const present = known.filter((r) => !r.gone_at);
    // üres mappa (leválasztott meghajtó?): semmit nem változtat
    if (names.length === 0 && present.length > 0) {
      setRows(answered(known));
      throw new Error('A letöltési mappa most üres – nem változtattam semmit. Ha a meghajtó nincs csatlakoztatva, csatlakoztasd.');
    }

    const list = titlesRef.current;
    const { added, gone, back } = diffFolder(names, known);
    const now = new Date().toISOString();
    const write = [];
    const toMark = new Map(); // címenként egyszer (ugyanaz a film két változatban is lehet a mappában)
    // a jelölendő filmek mappái: csak a sikeres „Letöltve” után számítanak látottnak (különben, ha a mentés elbukik, a
    // film soha nem jelölődne) – a következő ellenőrzés újra próbálja
    const held = [];
    const toSearch = [];
    let tv = 0;
    const byKey = new Map(list.map((t) => [titleKey(t), t]));

    for (const r of present) {
      const linked = names.includes(r.name) && linkToList(r);
      if (linked) write.push(linked);
    }

    // (a sorozat- és a nem bontható mappa nem tárolódik: minden ellenőrzéskor újként jön, így számolható)
    for (const name of [...added, ...back.map((r) => r.name)]) {
      const parsed = parseFolder(name);
      if (!parsed) continue;
      if (parsed.tv) {
        tv++;
        continue;
      }
      // (a visszatért mappa korábbi kézi javítása is törlődik: a párosítás újra fut)
      const base = { name, query: parsed.query, query_year: parsed.year, seen_at: now, gone_at: null, tmdb_id: null, title: null, poster_path: null, release_year: null, corrected_at: null };
      const hit = matchOnList(parsed, list);
      if (hit?.sure) {
        const mark = OPEN.has(hit.sure.status) && !hit.sure.is_downloaded;
        if (mark) toMark.set(hit.sure.id, hit.sure);
        (mark ? held : write).push({ ...base, title_id: hit.sure.id, ask: null });
      } else if (hit?.unsure) {
        write.push({ ...base, title_id: hit.unsure.id, ask: OPEN.has(hit.unsure.status) && !hit.unsure.is_downloaded ? 'unsure' : null });
      } else {
        toSearch.push(base);
      }
    }
    if (toSearch.length) {
      const results = await matchFolders(toSearch.map((b) => ({ query: b.query, year: b.query_year })));
      alive();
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
      const goneNames = new Set(gone.map((r) => r.name));
      const presentIds = new Set(
        [...present.filter((r) => !goneNames.has(r.name)), ...write, ...held].map((r) => r.title_id).filter(Boolean)
      );
      for (const r of gone) {
        const row = linkToList(r) ?? r;
        write.push({ ...row, gone_at: now, ask: goneAsk(row, presentIds) });
      }
    }

    alive();
    setMassGone(mass);
    // a közben megválaszolt sort nem írja felül (a mappája változását a következő ellenőrzés veszi észre)
    const fresh = write.filter((w) => !touched.current.has(w.name));
    await saveFolderRows(userId, fresh);
    alive();
    const byName = new Map(known.map((r) => [r.name, r]));
    for (const w of fresh) byName.set(w.name, { ...byName.get(w.name), ...w });
    const next = answered([...byName.values()]);
    setRows(next);

    if (toMark.size) await markFound([...toMark.values()], held, first);
    alive();

    const heldNames = new Set(held.map((r) => r.name));
    const films = [...next.filter((r) => !r.gone_at && !heldNames.has(r.name)), ...held];
    const nextInfo = {
      checkedAt: now,
      films: films.length,
      onList: films.filter((r) => r.title_id && list.some((t) => t.id === r.title_id)).length,
      tv,
    };
    setInfo(nextInfo);
    saveFolderInfo(userId, nextInfo);
  }

  // a címek „Letöltve” jelölése / levétele, egyszerre legfeljebb MARK_PARALLEL mentéssel → { done: [cím], failed:
  // [{ t, err }] }
  async function setDownloaded(list, is_downloaded) {
    const done = [];
    const failed = [];
    const queue = [...list];
    const worker = async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        await saveTitle(t, { is_downloaded }).then(
          () => done.push(t),
          (err) => failed.push({ t, err })
        );
      }
    };
    await Promise.all(Array.from({ length: Math.min(MARK_PARALLEL, queue.length) }, worker));
    return { done, failed };
  }

  // a „Letöltve” sáv „Visszavonás”-a; hibánál csak az elbukott film marad „Letöltve” (és a harangban), és a sáv megnevezi
  async function undoFound(marked, notes) {
    const { done, failed } = await setDownloaded(marked, false);
    const ids = new Set(done.map((t) => t.id));
    const noteIds = notes.filter((n) => ids.has(n.title_id)).map((n) => n.id);
    if (noteIds.length) {
      await dismissNotifications(noteIds).then(reloadNotifications, (err) => toast({ text: err.message }));
    }
    if (failed.length) {
      const { message } = failed[0].err;
      toast({ text: marked.length > 1 ? `„Letöltve” maradt: ${nameList(failed.map((f) => f.t))}. ${message}` : message });
    }
  }

  // a biztos találatok „Letöltve”; a sáv egy, a harangban filmenként egy bejegyzés (az első ellenőrzésnél nem). A
  // sikeresen jelöltek mappasorai (held) a végén mentődnek.
  async function markFound(found, held, first) {
    const { done, failed } = await setDownloaded(found, true);
    for (const f of failed) reportError(f.err);
    if (!done.length) return;
    const notes = first ? [] : await notifyDownloaded(done.map((t) => t.id));
    if (notes.length) reloadNotifications();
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
        action: { label: 'Visszavonás', onClick: () => undoFound(done, notes) },
        needsNet: 'action',
      })
    );
    const marked = new Set(done.map((t) => t.id));
    const seen = held.filter((r) => marked.has(r.title_id));
    await saveFolderRows(userId, seen);
    const names = new Set(seen.map((r) => r.name));
    setRows((rs) => [...rs.filter((r) => !names.has(r.name)), ...seen]);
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

  // --- a mappa kiválasztása, engedély, kikapcsolás (a Beállítások „Letöltési mappa” szakaszából) ---

  async function choose() {
    const picked = await pickFolder();
    if (!picked) return false;
    const old = handleRef.current;
    const same = old ? await old.isSameEntry(picked).catch(() => false) : false;
    // a régi mappa futó ellenőrzése ne írja vissza a sorait a törlés után
    await stopCheck();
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
    await stopCheck();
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
        // a kérdés csak addig áll, amíg a feltétele (a létrehozásakori) most is igaz – közben máshol (adatlap,
        // másik gép) megválaszolódhatott
        const open = OPEN.has(t.status);
        if (r.ask === 'unsure' && !(open && !t.is_downloaded)) continue;
        if (r.ask === 'gone' && !(open && t.is_downloaded)) continue;
        if (r.ask === 'rate' && t.my_rating) continue;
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

  // a kérdés megválaszolása és a cím mentése: ha a mentés elbukik, a kérdés visszajön (az answer hibája már szólt)
  async function answerAndSave(entry, changes, save) {
    let undo;
    try {
      undo = await answer(entry, changes);
    } catch {
      return;
    }
    try {
      await save();
    } catch (err) {
      toast({ text: err.message });
      await undo();
    }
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
        // a cím már fent van: a „Letöltve” hibája se hagyja ki a listából (különben az újrapróbálás „már a
        // listádon van” hibát adna)
        let row = added;
        try {
          row = await updateTitle(added.id, { is_downloaded: true });
        } catch (err) {
          toast({ text: `${added.title} felkerült a listára, de a „Letöltve” nem mentődött: ${err.message}` });
        }
        if (posterEl && entry.poster_path) flyToList(posterEl, posterEl.currentSrc || posterEl.src);
        onAdded(row);
        await answer(entry, { ask: null, title_id: row.id }).catch(() => {}); // az answer már szólt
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
      await answerAndSave(entry, { ask: null }, () => saveTitle(entry.row, { is_downloaded: true }));
    },
    async notThis(entry) {
      const undo = await answer(entry, { ask: null, title_id: null }).catch(() => null);
      if (undo) undoToast(`${entry.name} – nem ${entry.row.title}.`, undo);
    },
    // eltűnt: „Megnéztem” (utána csillagok, ha még nincs értékelése) / „Csak töröltem” / „Hagyd”
    async watched(entry) {
      await answerAndSave(entry, { ask: entry.row.my_rating ? null : 'rate' }, () =>
        saveTitle(entry.row, { status: 'watched', watched_at: entry.row.watched_at ?? todayDate() })
      );
    },
    async deleted(entry) {
      await answerAndSave(entry, { ask: null }, () => saveTitle(entry.row, { is_downloaded: false }));
    },
    async keep(entry) {
      await answer(entry, { ask: null }).catch(() => {});
    },
    async rate(entry, n) {
      if (!n) return;
      await answerAndSave(entry, { ask: null }, () => saveTitle(entry.row, { my_rating: n }));
    },
    async later(entry) {
      await answer(entry, { ask: null }).catch(() => {});
    },
    async dismiss(entry) {
      const undo = await answer(entry, { ask: null }).catch(() => null);
      if (undo) undoToast('Elvetve.', undo);
    },
    // „Nem ez?” (terv-3 153; az „ez az?” kérdés „Nem ez”-je is): a mappa filmje a választott film (csak film). Ha az
    // a listán van: a mappa hozzá kötődik, és ha megnézendő / folyamatban, „Letöltve” – sáv „Visszavonás”-sal; ha
    // nincs: „új a mappában” kérdés lesz, „javítva” jelöléssel (Norbi döntése: a tálcán dönt róla). Hibánál dob (a
    // választó mutatja). → a sor kulcsa
    async repoint(entry, pick) {
      const before = {
        ask: entry.ask,
        title_id: entry.title_id ?? null,
        tmdb_id: entry.tmdb_id ?? null,
        title: entry.title ?? null,
        poster_path: entry.poster_path ?? null,
        release_year: entry.release_year ?? null,
        corrected_at: entry.corrected_at ?? null,
      };
      const corrected_at = new Date().toISOString();
      const onList = titlesRef.current.find((t) => t.media_type === 'movie' && t.tmdb_id === pick.tmdb_id);
      if (!onList) {
        const changes = {
          ask: 'new',
          title_id: null,
          tmdb_id: pick.tmdb_id,
          title: pick.title ?? null,
          poster_path: pick.poster_path ?? null,
          release_year: pick.release_year ?? null,
          corrected_at,
        };
        await updateFolderRow(entry.name, changes);
        setRow(entry.name, changes);
        return entry.key;
      }
      const changes = { ask: null, title_id: onList.id, tmdb_id: null, title: null, poster_path: null, release_year: null, corrected_at };
      await updateFolderRow(entry.name, changes);
      setRow(entry.name, changes);
      const restore = () =>
        updateFolderRow(entry.name, before)
          .then(() => setRow(entry.name, before))
          .catch((err) => toast({ text: err.message }));
      if (!(OPEN.has(onList.status) && !onList.is_downloaded)) {
        toast({ text: `${onList.title} – megvan a listádon, a mappa hozzá tartozik.` });
        return entry.key;
      }
      try {
        await saveTitle(onList, { is_downloaded: true });
      } catch (err) {
        toast({ text: err.message });
        await restore();
        return entry.key;
      }
      toast({
        kind: 'downloaded',
        text: (
          <>
            Letöltve jelölve: <b>{onList.title}</b>.
          </>
        ),
        action: {
          label: 'Visszavonás',
          onClick: async () => {
            try {
              await saveTitle(onList, { is_downloaded: false });
            } catch (err) {
              toast({ text: err.message });
              return;
            }
            await restore();
          },
        },
        needsNet: 'action',
      });
      return entry.key;
    },
    // egyszerre sok eltűnt mappa: egyenként kérdez, vagy mind kérdés nélkül eltűntnek számít
    async massAnswer(askEach) {
      const list = massGone ?? [];
      const now = new Date().toISOString();
      const listNames = new Set(list.map((r) => r.name));
      const presentIds = new Set(
        rows.filter((r) => !r.gone_at && !listNames.has(r.name)).map((r) => r.title_id).filter(Boolean)
      );
      const write = list.map((r) => {
        const row = linkToList(r) ?? r;
        return { ...row, gone_at: now, ask: askEach ? goneAsk(row, presentIds) : null };
      });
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
