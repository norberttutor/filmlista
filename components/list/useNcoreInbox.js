'use client';

// „Döntésre vár” (terv-3 150) a fő listán: az ncore-könyvjelzők beolvasása az app megnyitásakor (és ha a lap
// legalább 10 percig rejtve volt), a gyűjtő sorai és a két döntés. A felülete: components/NcoreInbox.js.
import { useEffect, useMemo, useRef, useState } from 'react';
import { addTitle, titleKey } from '@/lib/titles';
import { hiddenLoaded, hideSuggestion, unhideSuggestion, useHiddenSuggestions } from '@/lib/hiddenSuggestions';
import { inboxEntries, loadNcoreItems, markDecided, mergeItems, repointNcore, syncNcore } from '@/lib/ncore';
import { flyToList } from '@/lib/flyPoster';
import { toast } from '@/lib/toast';

const AGAIN_MS = 10 * 60 * 1000;

// ready: betöltött, írható lista; existingKeys: a listán lévő címek kulcsai; onAdded: a Watchlist handleAdded-je
export function useNcoreInbox({ ready, existingKeys, onAdded }) {
  const [enabled, setEnabled] = useState(false); // van hírcsatornája (különben a gomb sem jelenik meg)
  const [items, setItems] = useState([]);
  const [gone, setGone] = useState(() => new Set()); // most eldöntött sorok (azonnal eltűnnek)
  const [busy, setBusy] = useState(() => new Set()); // épp felvett sorok
  const hidden = useHiddenSuggestions();
  const lastRun = useRef(0);
  const touched = useRef(new Set()); // a futó szinkron közben eldöntött / javított feltöltések (ncore_id)
  const touch = (entry) => entry.ncoreIds.forEach((id) => touched.current.add(id));

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    // a döntésre várók az adatbázisból → sikerült-e
    async function load(show) {
      try {
        const [rows] = await Promise.all([loadNcoreItems(), hiddenLoaded()]);
        if (!cancelled) show(rows);
        return true;
      } catch (err) {
        console.warn('A döntésre váró filmek nem tölthetők be:', err.message);
        return false;
      }
    }
    const showAll = (rows) => {
      setItems(rows);
      setGone(new Set());
      if (rows.length) setEnabled(true);
    };
    async function run() {
      lastRun.current = Date.now();
      touched.current.clear();
      // a már beolvasottak a szinkron előtt látszanak (az ncore lassan is válaszolhat)
      const early = load(showAll);
      let on = true;
      try {
        on = await syncNcore();
      } catch (err) {
        // a hírcsatorna most nem olvasható: a már beolvasottak látszanak
        console.warn('ncore-könyvjelzők:', err.message);
      }
      const shown = await early;
      if (cancelled) return;
      if (!on) {
        setEnabled(false);
        return;
      }
      // a szinkron utáni állapot – a közben hozott döntés, „Visszavonás”, „Nem ez?” megmarad
      const ok = await load(shown ? (rows) => setItems((list) => mergeItems(list, rows, touched.current)) : showAll);
      if (ok && !cancelled) setEnabled(true);
    }
    run();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRun.current >= AGAIN_MS) run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ready]);

  const entries = useMemo(
    () => inboxEntries(items, existingKeys, hidden).filter((e) => !gone.has(e.key) || busy.has(e.key)),
    [items, existingKeys, hidden, gone, busy]
  );

  const setIn = (setter, key, on) =>
    setter((s) => {
      const next = new Set(s);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  // „Érdekel”: felkerül a listára (megnézendő); a borító a fejléc számához repül
  async function interested(entry, posterEl) {
    if (busy.has(entry.key)) return;
    touch(entry);
    setIn(setBusy, entry.key, true);
    try {
      const row = await addTitle({ media_type: entry.media_type, tmdb_id: entry.tmdb_id });
      if (posterEl && entry.poster_path) flyToList(posterEl, posterEl.currentSrc || posterEl.src);
      setIn(setGone, entry.key, true);
      onAdded(row);
      markDecided(entry).catch((err) => console.warn(err.message)); // a listán lévő úgyis kimarad
    } catch (err) {
      toast({ text: err.message });
    } finally {
      setIn(setBusy, entry.key, false);
    }
  }

  // „Nem érdekel”: a Felfedezés és a Hasonló címek sem ajánlja többé; visszavonható
  async function notInterested(entry) {
    touch(entry);
    setIn(setGone, entry.key, true);
    const item = {
      media_type: entry.media_type,
      tmdb_id: entry.tmdb_id,
      title: entry.title,
      poster_path: entry.poster_path,
      release_year: entry.release_year,
    };
    try {
      await hideSuggestion(item);
      await markDecided(entry);
    } catch (err) {
      setIn(setGone, entry.key, false);
      toast({ text: err.message });
      return;
    }
    toast({
      kind: 'delete',
      text: `${entry.title} – nem érdekel.`,
      action: {
        label: 'Visszavonás',
        onClick: async () => {
          touch(entry);
          try {
            await unhideSuggestion(item);
            await markDecided(entry, false);
            setIn(setGone, entry.key, false);
          } catch (err) {
            toast({ text: err.message });
          }
        },
      },
      needsNet: 'action',
    });
  }

  // „Nem ez?” (terv-3 153): a sor a választott filmre vált, és a tálcán marad („javítva”) – Norbi döntése: ott dönt
  // róla. Ha a választott film már a listán van, a sor eldöntött; ha korábban „Nem érdekel” volt, a választás feloldja
  // (épp most mondta, hogy ezt könyvjelzőzte). Hibánál dob (a választó mutatja). → az új sor kulcsa
  async function repoint(entry, pick) {
    touch(entry);
    const item = await repointNcore(entry, pick);
    const ids = new Set(entry.ncoreIds);
    setItems((list) => list.map((it) => (ids.has(it.ncore_id) ? { ...it, ...item } : it)));
    const key = titleKey(item);
    setIn(setGone, key, existingKeys.has(key)); // ha a filmet az imént elutasította, a javított sor akkor is látszik
    if (hidden.has(key)) await unhideSuggestion(item).catch((err) => toast({ text: err.message }));
    if (existingKeys.has(key)) {
      markDecided({ matched: true, ...item }).catch((err) => console.warn(err.message));
      toast({ text: `${item.title} már a listádon van.` });
    }
    return key;
  }

  // a TMDB-n nem talált feltöltés elvetése
  async function dismiss(entry) {
    touch(entry);
    setIn(setGone, entry.key, true);
    try {
      await markDecided(entry);
    } catch (err) {
      setIn(setGone, entry.key, false);
      toast({ text: err.message });
      return;
    }
    toast({
      kind: 'delete',
      text: 'Elvetve.',
      action: {
        label: 'Visszavonás',
        onClick: async () => {
          touch(entry);
          try {
            await markDecided(entry, false);
            setIn(setGone, entry.key, false);
          } catch (err) {
            toast({ text: err.message });
          }
        },
      },
      needsNet: 'action',
    });
  }

  return { enabled, entries, busy, interested, notInterested, dismiss, repoint };
}
