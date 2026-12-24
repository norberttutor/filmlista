'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { popupSide } from '@/lib/popupSide';
import { usePhonePopup } from '@/lib/usePhonePopup';
import { useBackLayer } from '@/lib/backClose';
import { budapestDay, formatDate, titleKey, todayDate } from '@/lib/titles';
import StarRating from '@/components/StarRating';
import MatchPicker from '@/components/MatchPicker';

const THUMB_BASE = 'https://image.tmdb.org/t/p/w92';
const PANEL_W = 432; // a lista szélessége (27rem) – a popupSide-hoz

// a könyvjelzőzés / a mappa változásának ideje: „ma”, „tegnap”, „3 napja”, egy héten túl a dátum
function whenLabel(iso) {
  const day = budapestDay(iso);
  if (!day) return null;
  const diff = Math.round((Date.parse(todayDate()) - Date.parse(day)) / 864e5);
  if (diff <= 0) return 'ma';
  if (diff === 1) return 'tegnap';
  if (diff < 7) return `${diff} napja`;
  return formatDate(iso);
}

const imdbText = (r) => (r == null ? null : `IMDb ${Number(r).toFixed(1).replace('.', ',')}`);

const CHECK = (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

const FOLDER = (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

// könyvjelző: az ncore-feltöltés neve a „Nem ez?” választóban
const BOOKMARK = (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

// „javítva” a kézzel javított sor adatsorában (terv-3 153), amíg nem döntött róla
const FIXED = (
  <>
    {' · '}
    <span className="inbox-fixed">javítva</span>
  </>
);

// a cím sora: a cím (adatlap) és jobbra a „Nem ez?” – a sor alatt kinyíló választóhoz (terv-3 153)
function TitleLine({ title, onOpen, picking, onNotThis }) {
  return (
    <span className="inbox-titleline">
      <button type="button" className="inbox-title" onClick={onOpen}>
        {title}
      </button>
      <button
        type="button"
        className="inbox-notthis"
        aria-expanded={picking}
        aria-label={`Nem ez? Másik film választása: ${title}`}
        onClick={onNotThis}
      >
        Nem ez?
      </button>
    </span>
  );
}

// „Döntésre vár” (terv-3 150, Norbi választása: „A”, 2026-11-28 – látványterv:
// https://claude.ai/artifact/9iUvJAgNCE1SxdSs8wxAdT): tálca-ikon a harang előtt, a döntésre váró filmek számával;
// kinyitva a harang paneljének mintájára a lista – filmenként borító, cím, év · fajta · IMDb · a könyvjelzőzés
// ideje, „Érdekel” / „Nem érdekel”. A borítóra / címre kattintva az előnézet nyílik. A TMDB-n nem talált feltöltés
// a lista végén, „Keresés” (a „Cím hozzáadása” panel a névvel) / „Elvetés” gombbal. Ha nincs döntésre váró film, a
// gomb eltűnik (nyitva a lista a bezárásáig marad, „Mindenről döntöttél.”). Kattintás kívül / Esc / Vissza: bezár.
// A letöltési mappa kérdései (terv-3 151, Norbi választása: „A” – egy lista két szakasszal, látványterv:
// https://claude.ai/artifact/TGU83bVQHr2gs5qmbSmfM2): „Az ncore-ról · N” és „A mappából · N”; ha csak az ncore-ról
// van, szakaszcím nélkül (mint eddig). A gomb száma a kettő összege.
// „Nem ez?” (terv-3 153, Norbi választása: „A”): a felismert sor (ncore, mappa „új”; az „ez az?” kérdés „Nem ez”-je)
// alatt kinyíló választó (MatchPicker); a választott film a rossz helyére kerül „javítva” jelöléssel, és ott dönt róla.
// inbox: useNcoreInbox (enabled: van hírcsatornája); folder: useDownloadFolder
export default function NcoreInbox({ inbox, folder, onOpenTitle, onSearch }) {
  const ncore = inbox.enabled ? inbox.entries : [];
  const { busy } = inbox;
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(null); // a sor kulcsa, amelyiknél a „Nem ez?” választó nyitva van
  const [side, setSide] = useState('left');
  const panelId = useId();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const panelRef = useRef(null);

  const close = () => {
    setOpen(false);
    setPicking(null);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target) && !panelRef.current?.contains(e.target)) close();
    };
    // Esc: bárhol a fókusz (a döntés után a megnyomott gomb a sorával együtt eltűnik – a fókusz a body-ra esik,
    // mielőtt a következő sorra kerülne); nyitott ablak (előnézet) fölött nem a miénk; a nyitott választó a sajátját
    // előbb kapja (defaultPrevented)
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      close();
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useBackLayer(open, close);
  const phonePopup = usePhonePopup(open, buttonRef);

  const inFolder = folder.waiting;
  const n = ncore.length + inFolder;
  if (!n && !open) return null;

  function toggle() {
    if (open) {
      close();
      return;
    }
    setSide(popupSide(buttonRef.current, PANEL_W, 'left'));
    setOpen(true);
  }

  // a felvétel / mentés alatt bezárta a tálcát, vagy máshová lépett: a fókusz ott marad, ahol van
  const movedOn = () => !panelRef.current || (document.activeElement && document.activeElement !== document.body);

  // döntés után a fókusz a következő (különben az előző) sor első gombjára, ha nincs több, a gombra
  function decided(index) {
    requestAnimationFrame(() => {
      if (movedOn()) return;
      const rows = listRef.current?.querySelectorAll('.inbox-actions');
      const next = rows?.[Math.min(index, rows.length - 1)]?.querySelector('button, input');
      (next ?? buttonRef.current)?.focus();
    });
  }

  // a választó bezárása után a fókusz a sorra: javítás után az (új kulcsú) sor első döntőgombjára, „Mégse” után a
  // „Nem ez?” gombjára; ha a sor közben eltűnt (pl. a választott film már a listán van), a decided szerint
  function focusRow(key, sel, index) {
    requestAnimationFrame(() => {
      if (movedOn()) return;
      const row = [...(listRef.current?.querySelectorAll('.inbox-item') ?? [])].find((li) => li.dataset.key === key);
      const target = row?.querySelector(sel);
      if (target) target.focus();
      else decided(index);
    });
  }

  // a „Nem ez?” választó egy sorhoz (terv-3 153)
  function picker(e, index, { current, movieOnly, icon, repoint, extra }) {
    return (
      <MatchPicker
        query={e.query}
        current={current}
        movieOnly={movieOnly}
        source={{ icon, name: e.name }}
        extra={extra}
        onCancel={() => {
          setPicking(null);
          focusRow(e.key, '.inbox-notthis, .inbox-no', index);
        }}
        onPick={async (c) => {
          const key = await repoint(c);
          setPicking((p) => (p === e.key ? null : p)); // közben másik sor választóját nyithatta ki
          focusRow(key, '.inbox-actions button', index);
        }}
      />
    );
  }

  const openTitle = (t) => {
    close();
    onOpenTitle(t);
  };

  // a forrás szerint (ami be van kapcsolva), nem a mostani darabszám szerint
  const fromNcore = inbox.enabled;
  const fromFolder = !!folder.handle || inFolder > 0;
  const sub =
    fromNcore && fromFolder
      ? 'Az ncore „Filmlista” könyvjelzőidből és a letöltési mappádból – a címre kattintva megnyílik az adatlapja.'
      : fromFolder
        ? 'A letöltési mappádból – a címre kattintva megnyílik az adatlapja.'
        : 'Az ncore „Filmlista” könyvjelzőidből – a címre kattintva megnyílik az adatlapja.';
  const groups = inFolder > 0; // csak ncore-ral szakaszcím nélkül (mint eddig)

  return (
    <div className="notif inbox" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="notif-bell"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={n ? `Döntésre vár: ${n} film` : 'Döntésre vár'}
        title="Döntésre vár"
        data-unread={n ? '' : undefined}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 12h-6l-2 3h-4l-2-3H2" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </svg>
        {n > 0 && (
          <span className="notif-count" aria-hidden="true">
            {n > 9 ? '9+' : n}
          </span>
        )}
      </button>

      {phonePopup.render(
        open && (
          <div
            ref={panelRef}
            style={phonePopup.style}
            id={panelId}
            className={side === 'right' ? 'notif-panel inbox-panel to-right' : 'notif-panel inbox-panel'}
            role="region"
            aria-label="Döntésre vár"
          >
            <div className="notif-head">
              <p>Döntésre vár{n ? ` · ${n}` : ''}</p>
              <p className="inbox-sub">{sub}</p>
            </div>
            {n === 0 ? (
              <p className="notif-empty">Mindenről döntöttél.</p>
            ) : (
              <ul className="inbox-list" ref={listRef}>
                {groups && ncore.length > 0 && (
                  <li className="inbox-group" role="presentation">
                    Az ncore-ról · {ncore.length}
                  </li>
                )}
                {ncore.map((e, index) => {
                  const when = whenLabel(e.bookmarked_at);
                  if (!e.matched) {
                    const label = e.query ? `${e.query}${e.query_year ? ` (${e.query_year})` : ''}` : e.name;
                    return (
                      <li key={e.key} className="inbox-item" data-key={e.key} data-unmatched="">
                        <span className="notif-thumb inbox-thumb" aria-hidden="true" />
                        <span className="inbox-text">
                          <span className="inbox-title" title={e.name}>
                            {label}
                          </span>
                          <span className="inbox-meta">Nem találtam a TMDB-n{when ? ` · ${when}` : ''}</span>
                        </span>
                        <span className="inbox-actions">
                          <button
                            type="button"
                            className="inbox-yes"
                            onClick={() => {
                              close();
                              onSearch(e.query ?? e.name);
                            }}
                          >
                            Keresés
                          </button>
                          <button
                            type="button"
                            className="inbox-no"
                            aria-label={`Elvetés: ${label}`}
                            onClick={() => {
                              inbox.dismiss(e);
                              decided(index);
                            }}
                          >
                            Elvetés
                          </button>
                        </span>
                      </li>
                    );
                  }
                  const item = {
                    media_type: e.media_type,
                    tmdb_id: e.tmdb_id,
                    title: e.title,
                    poster_path: e.poster_path,
                    release_year: e.release_year,
                  };
                  const meta = [e.release_year, e.media_type === 'tv' ? 'Sorozat' : 'Film', imdbText(e.imdb_rating), when]
                    .filter(Boolean)
                    .join(' · ');
                  const adding = busy.has(e.key);
                  const isPicking = picking === e.key;
                  return (
                    <li key={e.key} className="inbox-item" data-key={e.key} data-picking={isPicking ? '' : undefined}>
                      <button type="button" className="notif-thumb inbox-thumb" tabIndex={-1} aria-hidden="true" onClick={() => openTitle(item)}>
                        {e.poster_path && <img src={THUMB_BASE + e.poster_path} alt="" loading="lazy" />}
                      </button>
                      <span className="inbox-text">
                        <TitleLine
                          title={e.title}
                          onOpen={() => openTitle(item)}
                          picking={isPicking}
                          onNotThis={() => setPicking(isPicking ? null : e.key)}
                        />
                        <span className="inbox-meta">
                          {meta}
                          {e.corrected && FIXED}
                        </span>
                      </span>
                      <span className="inbox-actions">
                        <button
                          type="button"
                          className="inbox-yes"
                          aria-disabled={adding || undefined}
                          aria-label={`Érdekel: ${e.title} – felvétel a listára`}
                          onClick={(ev) => {
                            if (adding) return;
                            const img = ev.currentTarget.closest('li').querySelector('img');
                            inbox.interested(e, img).then(() => decided(index));
                          }}
                        >
                          {CHECK}
                          {adding ? 'Felvétel…' : 'Érdekel'}
                        </button>
                        <button
                          type="button"
                          className="inbox-no"
                          aria-label={`Nem érdekel: ${e.title}`}
                          onClick={() => {
                            inbox.notInterested(e);
                            decided(index);
                          }}
                        >
                          Nem érdekel
                        </button>
                      </span>
                      {isPicking &&
                        picker(e, index, {
                          current: e.key,
                          movieOnly: false,
                          icon: BOOKMARK,
                          repoint: (c) => inbox.repoint(e, c),
                        })}
                    </li>
                  );
                })}
                {groups && (
                  <li className="inbox-group" role="presentation">
                    A mappából · {inFolder}
                  </li>
                )}
                {folder.massGone > 0 && (
                  <li className="inbox-item" data-key="mappa:tomeges" data-folder="mass">
                    <span className="notif-thumb inbox-thumb inbox-folder-thumb" aria-hidden="true">
                      {FOLDER}
                    </span>
                    <span className="inbox-text">
                      <span className="inbox-title">{folder.massGone} film tűnt el egyszerre</span>
                      <span className="inbox-meta">
                        <span className="inbox-kind">A letöltési mappából</span> · ha szándékos volt, kérdezzek rá
                        egyenként?
                      </span>
                    </span>
                    <span className="inbox-actions">
                      <button
                        type="button"
                        className="inbox-yes"
                        onClick={() => {
                          folder.massAnswer(true);
                          decided(ncore.length);
                        }}
                      >
                        Kérdezz rá egyenként
                      </button>
                      <button
                        type="button"
                        className="inbox-no"
                        onClick={() => {
                          folder.massAnswer(false);
                          decided(ncore.length);
                        }}
                      >
                        Hagyd
                      </button>
                    </span>
                  </li>
                )}
                {folder.entries.map((e, i) => {
                  const index = ncore.length + (folder.massGone > 0 ? 1 : 0) + i;
                  return (
                    <FolderItem
                      key={e.key}
                      entry={e}
                      folder={folder}
                      openTitle={openTitle}
                      onSearch={(q) => {
                        close();
                        onSearch(q);
                      }}
                      decided={() => decided(index)}
                      picking={picking === e.key}
                      setPicking={(on) => setPicking(on ? e.key : null)}
                      renderPicker={(opts) =>
                        picker(e, index, { movieOnly: true, icon: FOLDER, repoint: (c) => folder.repoint(e, c), ...opts })
                      }
                    />
                  );
                })}
              </ul>
            )}
          </div>
        )
      )}
    </div>
  );
}

// a letöltési mappa egy kérdése (terv-3 151); az „új” és az „ez az?” kérdésnél a „Nem ez?” választó (terv-3 153)
function FolderItem({ entry: e, folder, openTitle, onSearch, decided, picking, setPicking, renderPicker }) {
  const t = e.row; // a listán lévő film (új / a TMDB-n nem találtnál nincs)
  const folderLine = (
    <span className="inbox-folder" title={e.name}>
      {FOLDER}
      <span>{e.name}</span>
    </span>
  );
  const act = (fn) => () => {
    fn(e);
    decided();
  };
  const no = (label, fn, aria) => (
    <button type="button" className="inbox-no" aria-label={aria} onClick={act(fn)}>
      {label}
    </button>
  );
  const yes = (label, fn, aria, check = true) => (
    <button type="button" className="inbox-yes" aria-label={aria} onClick={act(fn)}>
      {check && CHECK}
      {label}
    </button>
  );

  if (e.ask === 'unmatched') {
    const label = `${e.query}${e.query_year ? ` (${e.query_year})` : ''}`;
    const when = whenLabel(e.seen_at);
    return (
      <li className="inbox-item" data-key={e.key} data-folder="unmatched" data-unmatched="">
        <span className="notif-thumb inbox-thumb" aria-hidden="true" />
        <span className="inbox-text">
          <span className="inbox-title" title={e.name}>
            {label}
          </span>
          <span className="inbox-meta">
            <span className="inbox-kind">Új a mappában</span> · nem találtam a TMDB-n{when ? ` · ${when}` : ''}
          </span>
          {folderLine}
        </span>
        <span className="inbox-actions">
          <button type="button" className="inbox-yes" onClick={() => onSearch(e.query)}>
            Keresés
          </button>
          {no('Elvetés', folder.dismiss, `Elvetés: ${label}`)}
        </span>
      </li>
    );
  }

  if (e.ask === 'new') {
    const item = { media_type: 'movie', tmdb_id: e.tmdb_id, title: e.title, poster_path: e.poster_path, release_year: e.release_year };
    const adding = folder.busy.has(e.name);
    return (
      <li className="inbox-item" data-key={e.key} data-folder="new" data-picking={picking ? '' : undefined}>
        <button type="button" className="notif-thumb inbox-thumb" tabIndex={-1} aria-hidden="true" onClick={() => openTitle(item)}>
          {e.poster_path && <img src={THUMB_BASE + e.poster_path} alt="" loading="lazy" />}
        </button>
        <span className="inbox-text">
          <TitleLine title={e.title} onOpen={() => openTitle(item)} picking={picking} onNotThis={() => setPicking(!picking)} />
          <span className="inbox-meta">
            {e.release_year ? `${e.release_year} · ` : ''}Film · <span className="inbox-kind">új a mappában, nincs a listádon</span>
            {e.corrected_at && FIXED}
          </span>
          {folderLine}
        </span>
        <span className="inbox-actions">
          <button
            type="button"
            className="inbox-yes"
            aria-disabled={adding || undefined}
            aria-label={`Felvétel letöltöttként: ${e.title}`}
            onClick={(ev) => {
              if (adding) return;
              const img = ev.currentTarget.closest('li').querySelector('img');
              folder.add(e, img).then(decided);
            }}
          >
            {CHECK}
            {adding ? 'Felvétel…' : 'Felvétel letöltöttként'}
          </button>
          {no('Kihagyás', folder.skip, `Kihagyás: ${e.title}`)}
        </span>
        {picking && renderPicker({ current: titleKey(item) })}
      </li>
    );
  }

  const thumb = (
    <button type="button" className="notif-thumb inbox-thumb" tabIndex={-1} aria-hidden="true" onClick={() => openTitle(t)}>
      {t.poster_path && <img src={THUMB_BASE + t.poster_path} alt="" loading="lazy" />}
    </button>
  );
  const title = (
    <button type="button" className="inbox-title" onClick={() => openTitle(t)}>
      {t.title}
    </button>
  );

  // „Nem ez” → a választó (terv-3 153); benne „Egyik sem”: a régi „Nem ez” (a kérdés elvetése, visszavonható)
  if (e.ask === 'unsure') {
    return (
      <li className="inbox-item" data-key={e.key} data-folder="unsure" data-picking={picking ? '' : undefined}>
        {thumb}
        <span className="inbox-text">
          {title}
          <span className="inbox-meta">
            {t.release_year ? `${t.release_year} · ` : ''}a listádon · <span className="inbox-kind">ez az?</span>
          </span>
          {folderLine}
        </span>
        <span className="inbox-actions">
          {yes('Igen, letöltve', folder.confirm, `Igen, letöltve: ${t.title}`)}
          <button type="button" className="inbox-no" aria-expanded={picking} aria-label={`Nem ez: ${t.title} – másik film választása`} onClick={() => setPicking(true)}>
            Nem ez
          </button>
        </span>
        {picking &&
          renderPicker({
            current: titleKey(t),
            extra: {
              label: 'Egyik sem',
              onClick: () => {
                setPicking(false);
                folder.notThis(e);
                decided();
              },
            },
          })}
      </li>
    );
  }

  if (e.ask === 'gone') {
    const when = whenLabel(e.gone_at);
    return (
      <li className="inbox-item" data-key={e.key} data-folder="gone" data-gone="">
        {thumb}
        <span className="inbox-text">
          {title}
          <span className="inbox-meta">
            <span className="inbox-kind">Eltűnt a mappából</span>
            {when ? ` · ${when}` : ''} · megnézted?
          </span>
          {folderLine}
        </span>
        <span className="inbox-actions">
          {yes('Megnéztem', folder.watched, `Megnéztem: ${t.title}`)}
          {no('Csak töröltem', folder.deleted, `Csak töröltem: ${t.title}`)}
          {no('Hagyd', folder.keep, `Hagyd: ${t.title}`)}
        </span>
      </li>
    );
  }

  // 'rate': „Megnéztem” után – a csillagra kattintva ment (a sor eltűnik)
  return (
    <li className="inbox-item" data-key={e.key} data-folder="rate" data-gone="">
      {thumb}
      <span className="inbox-text">
        {title}
        <span className="inbox-meta">
          <span className="inbox-kind">Megnézve</span> · hogy tetszett?
        </span>
      </span>
      <span className="inbox-actions inbox-rate">
        <StarRating
          name={`mappa-${t.id}`}
          label={`Értékelés – ${t.title}`}
          value={null}
          onChange={(n) => {
            if (!n) return;
            folder.rate(e, n);
            decided();
          }}
        />
        {no('Később', folder.later, `Később értékelem: ${t.title}`)}
      </span>
    </li>
  );
}
