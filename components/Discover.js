'use client';

import { useEffect, useRef, useState } from 'react';
import { apiGet } from '@/lib/api';
import { titleKey, SIMILAR_V } from '@/lib/titles';
import { unhideSuggestion, useHiddenSuggestions } from '@/lib/hiddenSuggestions';
import { HideButton, HideNote, useHideSuggestion } from '@/components/HideSuggestion';
import FeaturedBand from '@/components/FeaturedBand';
import OnList from '@/components/OnList';
import Reflow, { HIDE_EXIT } from '@/components/Reflow';

const hideExit = () => HIDE_EXIT;
import { mapLimit } from '@/lib/bulkImport';
import { useUserSettings } from '@/lib/userSettings';
import { discoverRules, rulesParam } from '@/lib/discoverRules';

const POSTER_BASE = 'https://image.tmdb.org/t/p/w185';

// a „Cím hozzáadása” panel felfedező sorai (üres keresőnél); /api/tmdb/discover
// sub(hu): a sor alcíme – hu: a „Csak Magyarországon megjelent címek” szabály be van kapcsolva (terv-3 158.8)
const SECTIONS = [
  {
    list: 'cinema',
    title: 'Most a mozikban',
    sub: (hu) => `Az utóbbi hónapok ${hu ? 'magyarországi ' : ''}bemutatói, népszerűség szerint`,
  },
  { list: 'upcoming', title: 'Hamarosan a mozikban', sub: (hu) => `A következő három hónap ${hu ? 'magyarországi ' : ''}bemutatói` },
  { list: 'digital', title: 'Új digitálisan', sub: () => 'Az utóbbi hetekben lett letölthető, streamelhető' },
  {
    list: 'tv',
    title: 'Népszerű sorozatok',
    sub: (hu) => (hu ? 'Magyar streamingen elérhető, most futó sorozatok' : 'Most futó sorozatok'),
  },
  // terv-3 37: a saját 8+ értékelések TMDB-ajánlásaiból (nem a /api/tmdb/discover adja – lent)
  { list: 'foryou', title: 'Neked ajánlott', sub: () => 'A 8+ értékeléseid alapján – itt a Felfedezés szabályai nem érvényesek' },
];

const SEEDS = 10; // ennyi saját értékelés ajánlásaiból
const FOR_YOU = 16; // a sor legfeljebb ennyi címe
const ROW = 16; // a többi sor legfeljebb ennyi címe (a szerver ~30 jelöltet ad – M2)
const DISCOVER_V = 3; // a /api/tmdb/discover és /featured válaszának változásakor emeld (böngésző-gyorsítótár)

// a „Neked ajánlott” sor kiinduló címei: a 8+ csillagos saját értékelések, a legjobbak, azon belül a
// legutóbb megnézettek elöl, legfeljebb 10
export function recommendSeeds(titles) {
  const when = (t) => t.watched_at ?? t.created_at ?? '';
  return titles
    .filter((t) => t.my_rating >= 8 && t.tmdb_id != null)
    .sort((a, b) => b.my_rating - a.my_rating || when(b).localeCompare(when(a)))
    .slice(0, SEEDS)
    .map((t) => ({ media_type: t.media_type, tmdb_id: t.tmdb_id }));
}

// a kiinduló címek ajánlásai (/api/tmdb/similar – ugyanaz, mint az adatlap Hasonló címei, a szerver és
// a böngésző is tárolja) 3-asával; a gyakoriság szerint (ami több kedvencedhez is ajánlott, elöl),
// egyenlőségnél az ajánlásokban elfoglalt jobb hely szerint; a listán lévők (exclude) nélkül
async function loadForYou(seeds, exclude, signal) {
  const found = new Map(); // titleKey → { r, count, rank }
  let failed = 0;
  await mapLimit(
    seeds,
    3,
    async (s) => {
      try {
        const { results } = await apiGet('/api/tmdb/similar', { type: s.media_type, id: s.tmdb_id, v: SIMILAR_V }, { signal });
        results.forEach((r, pos) => {
          const key = titleKey(r);
          if (exclude.has(key)) return;
          const hit = found.get(key) ?? { r, count: 0, rank: 0 };
          hit.count += 1;
          hit.rank += pos;
          found.set(key, hit);
        });
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        failed += 1;
      }
    },
    () => {}
  );
  if (failed === seeds.length) throw new Error('Nem sikerült betölteni az ajánlásokat. Próbáld újra később.');
  return [...found.values()]
    .sort((a, b) => b.count - a.count || a.rank / a.count - b.rank / b.count)
    .slice(0, FOR_YOU)
    .map((h) => h.r);
}

const shortDate = (iso) => new Date(iso).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
const THUMB = 'https://image.tmdb.org/t/p/w92';
const FEATURED = 6; // a kiemelt sáv címei (terv-3 46)

// a Felfedezés szabályai egy mondatban (a sorok fölött) – a Beállítások Ajánlások szakasza állítja
function rulesText(rules) {
  const where = rules.hu_only ? 'Csak Magyarországon megjelent' : 'Bárhol megjelent';
  const lang = rules.other_lang ? 'bármilyen eredeti nyelvű' : 'angol vagy magyar nyelvű';
  const dub = rules.hu_only && !rules.other_lang ? ' – ezek többnyire szinkronosak' : '';
  const skip = [!rules.animation && 'animációs címeket', !rules.docs && 'dokumentum- és valóságműsorokat'].filter(Boolean);
  const list = skip.join(' és ');
  const skipText = list ? ` ${list[0].toUpperCase()}${list.slice(1)} nem ajánlunk.` : '';
  return `${where}, ${lang} címek${dub}.${skipText} (Beállítások → Ajánlások)`;
}

// existingKeys: a listán lévők; rowState / onAdd: a kereső panel felvétele (ugyanaz, mint a
// találatoknál); onPreview(cím, borítóElem): a borítóra kattintva a cím adatlapja (előnézet). A borítón ×
// („Nem érdekel”, terv-3 39): az elrejtett címek nem látszanak; alul „Elrejtett ajánlások” –
// „Mégis érdekel”. Fölül a kiemelt sáv (`FeaturedBand`, terv-3 46): a „Most a mozikban” első 6
// (nem elrejtett) címe nagyban – a lenti mozis sor ezek nélkül, a következőtől folytatódik.
// seeds: a „Neked ajánlott” sor kiinduló címei (recommendSeeds); ha nincs, a sor nem látszik.
// A megnyitáskor már listán lévők minden sorból és a kiemelt sávból kimaradnak (M2, Norbi kérése); a most
// felvettek „✓ A listán”-nal a helyükön maradnak.
export default function Discover({ existingKeys, seeds = [], rowState, onAdd, onPreview }) {
  const [onListAtOpen] = useState(() => new Set(existingKeys));
  // a megnyitáskori szabályok (terv-3 158.8) – a panel nyitva tartása alatt nem változnak
  const settings = useUserSettings();
  const [rules] = useState(() => discoverRules(settings.discover));
  const r = rulesParam(rules);
  const [lists, setLists] = useState({}); // list → { results } | { error }
  const [featured, setFeatured] = useState(undefined); // undefined: tölt, null: nincs / hiba
  const hidden = useHiddenSuggestions();
  const { note, hide, undo } = useHideSuggestion();
  const [showHidden, setShowHidden] = useState(false);
  // soronként a lista eleme (a Reflow méri)
  const listRefs = useRef({});
  const listRef = (list) => (listRefs.current[list] ??= { current: null });
  const [hiddenError, setHiddenError] = useState('');

  async function unhide(h) {
    setHiddenError('');
    try {
      await unhideSuggestion(h);
    } catch (err) {
      setHiddenError(err.message);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    for (const s of SECTIONS) {
      if (s.list === 'foryou') continue; // ezt a böngésző gyűjti (lent)
      apiGet('/api/tmdb/discover', { list: s.list, r, v: DISCOVER_V }, { signal: controller.signal })
        .then((data) => setLists((l) => ({ ...l, [s.list]: { results: data.results } })))
        .catch((err) => {
          if (err.name !== 'AbortError') setLists((l) => ({ ...l, [s.list]: { error: err.message } }));
        });
    }
    apiGet('/api/tmdb/featured', { r, v: DISCOVER_V }, { signal: controller.signal })
      .then((data) => setFeatured(data.results))
      .catch((err) => {
        // hibánál a sáv elmarad, a sorok attól még működnek
        if (err.name !== 'AbortError') setFeatured(null);
      });
    return () => controller.abort();
  }, []);

  // „Neked ajánlott”: a megnyitáskor listán lévők kimaradnak (a most felvettek „✓ A listán”-nal maradnak)
  const seedKey = seeds.map(titleKey).join(',');
  useEffect(() => {
    if (!seedKey) return;
    const controller = new AbortController();
    loadForYou(seeds, onListAtOpen, controller.signal)
      .then((results) => setLists((l) => ({ ...l, foryou: { results } })))
      .catch((err) => {
        if (err.name !== 'AbortError') setLists((l) => ({ ...l, foryou: { error: err.message } }));
      });
    return () => controller.abort();
    // a kiinduló címek kulcsa változásakor (seedKey) tölt újra, nem a tömb minden új példányánál
  }, [seedKey]);

  const featuredItems =
    featured?.filter((r) => !hidden.has(titleKey(r)) && !onListAtOpen.has(titleKey(r))).slice(0, FEATURED) ?? [];
  const featuredKeys = new Set(featuredItems.map(titleKey));

  return (
    <div className="discover">
      <p className="muted small">{rulesText(rules)}</p>
      <HideNote note={note} onUndo={undo} />
      {featured === undefined ? (
        <div className="sk featured-sk" role="img" aria-busy="true" aria-label="Kiemelések betöltése…" />
      ) : (
        featuredItems.length > 0 && (
          <FeaturedBand
            items={featuredItems}
            existingKeys={existingKeys}
            rowState={rowState}
            onAdd={onAdd}
            onPreview={onPreview}
            onHide={hide}
          />
        )
      )}
      {SECTIONS.map((s) => {
        if (s.list === 'foryou' && !seedKey) return null;
        const data = lists[s.list];
        const results = data?.results
          ?.filter(
            (r) =>
              !hidden.has(titleKey(r)) &&
              !onListAtOpen.has(titleKey(r)) &&
              !(s.list === 'cinema' && featuredKeys.has(titleKey(r)))
          )
          .slice(0, s.list === 'foryou' ? FOR_YOU : ROW);
        if (results?.length === 0) return null;
        return (
          <section key={s.list} className="discover-row" data-list={s.list} aria-labelledby={`discover-${s.list}`}>
            <h3 id={`discover-${s.list}`}>{s.title}</h3>
            <p className="discover-sub">{s.sub(rules.hu_only)}</p>
            {data?.error ? (
              <p className="error small" role="alert">
                {data.error}
              </p>
            ) : !data ? (
              <div className="discover-list" role="img" aria-busy="true" aria-label={`${s.title} betöltése…`}>
                {Array.from({ length: 8 }, (_, i) => (
                  <span key={i} className="sk discover-sk" />
                ))}
              </div>
            ) : (
              // „Nem érdekel”-re a sor többi tagja odacsúszik, visszavonáskor visszaúszik (terv-3 137)
              <Reflow trigger={results.map(titleKey).join()} boxRef={listRef(s.list)} exit={hideExit}>
                <ul className="discover-list" ref={listRef(s.list)}>
                  {results.map((r) => {
                    const key = titleKey(r);
                    const id = `discover-${r.media_type}-${r.tmdb_id}`;
                    const state = rowState[key] ?? {};
                    return (
                      <li key={key} className="discover-item" data-flip={key}>
                        <button
                          type="button"
                          className="discover-poster"
                          aria-label={`${r.title} adatlapja`}
                          onClick={(e) => onPreview(r, e.currentTarget)}
                        >
                          {/* CORS-szal (a vászonra rajzolhatóság miatt; a hangulatszín ma már külön, kisebb képből számol) */}
                          <img src={POSTER_BASE + r.poster_path} alt="" loading="lazy" crossOrigin="anonymous" />
                        </button>
                        {!existingKeys.has(key) && <HideButton item={r} onHide={hide} />}
                        <b className="discover-title" id={id}>
                          {r.title}
                        </b>
                        <span className="muted small">
                          {s.list === 'upcoming' && r.release_date ? shortDate(r.release_date) : r.release_year}
                          {' · '}
                          {r.media_type === 'tv' ? 'Sorozat' : 'Film'}
                        </span>
                        {existingKeys.has(key) ? (
                          <OnList item={r} />
                        ) : (
                          <button
                            type="button"
                            className="ghost"
                            aria-describedby={id}
                            disabled={state.busy}
                            onClick={(e) => onAdd(r, false, e.currentTarget)}
                          >
                            {state.busy ? 'Hozzáadás…' : '+ Hozzáadás'}
                          </button>
                        )}
                        {state.error && (
                          <p className="error small" role="alert">
                            {state.error}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Reflow>
            )}
          </section>
        );
      })}
      {hidden.size > 0 && (
        <section className="discover-hidden">
          <button
            type="button"
            className="link"
            aria-expanded={showHidden}
            aria-controls="discover-hidden-list"
            onClick={() => setShowHidden((v) => !v)}
          >
            Elrejtett ajánlások ({hidden.size})
          </button>
          {hiddenError && (
            <p className="error small" role="alert">
              {hiddenError}
            </p>
          )}
          {showHidden && (
            <ul id="discover-hidden-list" className="hidden-list">
              {[...hidden.values()].map((h) => (
                <li key={titleKey(h)}>
                  <span className="thumb">{h.poster_path && <img src={THUMB + h.poster_path} alt="" loading="lazy" />}</span>
                  <span className="hidden-text">
                    <b>{h.title ?? 'Ismeretlen cím'}</b>
                    <span className="muted small">
                      {[h.release_year, h.media_type === 'tv' ? 'Sorozat' : 'Film'].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="ghost mini"
                    aria-label={`Mégis érdekel: ${h.title ?? 'cím'}`}
                    onClick={() => unhide(h)}
                  >
                    Mégis érdekel
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
