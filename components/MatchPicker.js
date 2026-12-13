'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { apiGet } from '@/lib/api';
import { titleKey } from '@/lib/titles';

const THUMB_BASE = 'https://image.tmdb.org/t/p/w92';
const MAX = 6;
const DELAY_MS = 400;

const CHECK = (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

// „Nem ez?” (terv-3 153, Norbi választása: „A” – látványterv: https://claude.ai/artifact/44S7KBVzKhBRB98J3vwWUq): a
// „Döntésre vár” tálca sora alatt kinyíló választó. A feltöltés / mappa nevéből kinyert címmel keres a TMDB-n
// (/api/tmdb/search; a szöveg átírható, ha a névbontás rossz címet adott). A mostani találat „most ez”, a többi
// sor egészében gomb – rámutatva / fókuszban „Ez az”. Esc / „Mégse”: bezár, a tálca nyitva marad. Ha az onPick
// hibát dob, a választó nyitva marad, és kiírja a hibát (a tálca felett a sáv ugyan kattintható, de így a helyén van).
//   current: a mostani film kulcsa (titleKey); movieOnly: csak filmek (letöltési mappa); source: { icon, name } – a
//   feltöltés / mappa neve; extra: további gomb a fejlécben ({ label, onClick } – az „ez az?” kérdés „Egyik sem”-je)
export default function MatchPicker({ query, current, movieOnly, source, extra, onPick, onCancel }) {
  const [q, setQ] = useState(query ?? '');
  const [found, setFound] = useState({ status: 'loading', results: [] });
  const [saving, setSaving] = useState(null); // a mentés alatt álló jelölt kulcsa
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const first = useRef(true);
  const headId = useId();

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      setFound({ status: 'short', results: [] });
      return;
    }
    const ctrl = new AbortController();
    setFound((f) => ({ ...f, status: 'loading' }));
    const timer = setTimeout(
      async () => {
        try {
          const data = await apiGet('/api/tmdb/search', { q: text }, { signal: ctrl.signal });
          const results = (data.results ?? []).filter((r) => !movieOnly || r.media_type === 'movie').slice(0, MAX);
          setFound({ status: 'ready', results });
        } catch {
          if (!ctrl.signal.aborted) setFound({ status: 'error', results: [] });
        }
      },
      first.current ? 0 : DELAY_MS
    );
    first.current = false;
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, movieOnly]);

  // Esc: csak a választó zárul (a tálca a defaultPrevented-et nézi); a keresőmezőt sem üríti
  const onKeyDown = (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    onCancel();
  };

  async function pick(c) {
    if (saving) return;
    setSaving(titleKey(c));
    setError(null);
    try {
      await onPick(c); // siker után a szülő bezárja
    } catch (err) {
      setError(err.message);
      setSaving(null);
    }
  }

  const { status, results } = found;
  const message =
    status === 'short'
      ? 'Írj be legalább két betűt.'
      : status === 'error'
        ? 'Nem sikerült keresni a TMDB-n. Próbáld újra később, vagy írd át a keresést.'
        : status === 'ready' && !results.length
          ? 'Nincs találat – írd át a keresést.'
          : status === 'loading' && !results.length
            ? 'Keresés…'
            : null;

  return (
    <div className="match-pick" role="group" aria-labelledby={headId} onKeyDown={onKeyDown}>
      <div className="match-head">
        <b id={headId}>Melyik film ez?</b>
        <span className="match-head-actions">
          {extra && (
            <button type="button" className="inbox-no" onClick={extra.onClick}>
              {extra.label}
            </button>
          )}
          <button type="button" className="inbox-no" onClick={onCancel}>
            Mégse
          </button>
        </span>
      </div>
      <p className="match-src" title={source.name}>
        {source.icon}
        <span>{source.name}</span>
      </p>
      <input
        ref={inputRef}
        type="search"
        className="list-search match-q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Keresés a TMDB-n"
        placeholder="Film címe"
        autoComplete="off"
        spellCheck={false}
      />
      {error && (
        <p className="match-msg match-error" role="alert">
          {error}
        </p>
      )}
      {message && <p className="match-msg">{message}</p>}
      {results.length > 0 && (
        <ul className="match-list" aria-busy={status === 'loading' || undefined}>
          {results.map((c) => {
            const key = titleKey(c);
            const isCurrent = key === current;
            const sub = [
              c.original_title && c.original_title !== c.title ? c.original_title : null,
              c.release_year,
              c.media_type === 'tv' ? 'Sorozat' : 'Film',
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <li key={key}>
                <button
                  type="button"
                  className="match-cand"
                  data-current={isCurrent ? '' : undefined}
                  data-saving={saving === key ? '' : undefined}
                  aria-disabled={isCurrent || (saving != null && saving !== key) || undefined}
                  aria-label={isCurrent ? `${c.title} (${sub}) – most ez` : `Ez az: ${c.title} (${sub})`}
                  onClick={() => !isCurrent && pick(c)}
                >
                  {c.poster_path ? <img src={THUMB_BASE + c.poster_path} alt="" loading="lazy" /> : <span className="match-noimg" />}
                  <span className="match-text">
                    <b>{c.title}</b>
                    <small>{sub}</small>
                  </span>
                  {isCurrent ? (
                    <span className="match-tag">most ez</span>
                  ) : (
                    <span className="inbox-yes match-ok" aria-hidden="true">
                      {CHECK}
                      {saving === key ? 'Mentés…' : 'Ez az'}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
