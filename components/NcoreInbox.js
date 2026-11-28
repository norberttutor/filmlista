'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { popupSide } from '@/lib/popupSide';
import { usePhonePopup } from '@/lib/usePhonePopup';
import { useBackLayer } from '@/lib/backClose';
import { budapestDay, formatDate, todayDate } from '@/lib/titles';

const THUMB_BASE = 'https://image.tmdb.org/t/p/w92';
const PANEL_W = 432; // a lista szélessége (27rem) – a popupSide-hoz

// a könyvjelzőzés ideje: „ma”, „tegnap”, „3 napja”, egy héten túl a dátum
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

// „Döntésre vár” (terv-3 150, Norbi választása: „A”, 2026-11-28 – látványterv:
// https://claude.ai/artifact/9iUvJAgNCE1SxdSs8wxAdT): tálca-ikon a harang előtt, a döntésre váró filmek számával;
// kinyitva a harang paneljének mintájára a lista – filmenként borító, cím, év · fajta · IMDb · a könyvjelzőzés
// ideje, „Érdekel” / „Nem érdekel”. A borítóra / címre kattintva az előnézet nyílik. A TMDB-n nem talált feltöltés
// a lista végén, „Keresés” (a „Cím hozzáadása” panel a névvel) / „Elvetés” gombbal. Ha nincs döntésre váró film, a
// gomb eltűnik (nyitva a lista a bezárásáig marad, „Mindenről döntöttél.”). Kattintás kívül / Esc / Vissza: bezár.
export default function NcoreInbox({ inbox, onOpenTitle, onSearch }) {
  const { entries, busy } = inbox;
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState('left');
  const panelId = useId();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target) && !panelRef.current?.contains(e.target)) setOpen(false);
    };
    // Esc: bárhol a fókusz (a döntés után a megnyomott gomb a sorával együtt eltűnik – a fókusz a body-ra esik,
    // mielőtt a következő sorra kerülne); nyitott ablak (előnézet) fölött nem a miénk
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useBackLayer(open, () => setOpen(false));
  const phonePopup = usePhonePopup(open, buttonRef);

  if (!entries.length && !open) return null;

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setSide(popupSide(buttonRef.current, PANEL_W, 'left'));
    setOpen(true);
  }

  // döntés után a fókusz a következő (különben az előző) sor első gombjára, ha nincs több, a gombra
  function decided(index) {
    requestAnimationFrame(() => {
      const rows = listRef.current?.querySelectorAll('.inbox-actions');
      const next = rows?.[Math.min(index, rows.length - 1)]?.querySelector('button');
      (next ?? buttonRef.current)?.focus();
    });
  }

  const n = entries.length;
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
              <p className="inbox-sub">Az ncore „Filmlista” könyvjelzőidből – a címre kattintva megnyílik az adatlapja.</p>
            </div>
            {n === 0 ? (
              <p className="notif-empty">Mindenről döntöttél.</p>
            ) : (
              <ul className="inbox-list" ref={listRef}>
                {entries.map((e, index) => {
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
                              setOpen(false);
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
                  return (
                    <li key={e.key} className="inbox-item" data-key={e.key}>
                      <button
                        type="button"
                        className="notif-thumb inbox-thumb"
                        tabIndex={-1}
                        aria-hidden="true"
                        onClick={() => {
                          setOpen(false);
                          onOpenTitle(item);
                        }}
                      >
                        {e.poster_path && <img src={THUMB_BASE + e.poster_path} alt="" loading="lazy" />}
                      </button>
                      <span className="inbox-text">
                        <button
                          type="button"
                          className="inbox-title"
                          onClick={() => {
                            setOpen(false);
                            onOpenTitle(item);
                          }}
                        >
                          {e.title}
                        </button>
                        <span className="inbox-meta">{meta}</span>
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
                    </li>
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
