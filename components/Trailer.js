'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { useBackLayer } from '@/lib/backClose';

// Az előzetes gombja és lejátszója (a TitleEditor és Mama adatlapja – MamaDetail – közös része, átnézés J10).
// trailer: a /api/tmdb/videos válaszának video-ja ({ key, lang }); a gomb csak akkor jelenik meg, ha van.
// A lejátszó csak kattintásra töltődik (YouTube, adatkímélő mód); a playing állapot a hívóé (az adatlap
// elhagyott lapján leállítja, és a helyben játszó lejátszó helye is a hívótól függ):
//   null     – nem megy
//   'large'  – asztalon: nagy nézet az adatlap fölött, elsötétített háttérrel (TrailerLightbox)
//   'inline' – telefonon, tableten: helyben, az adatlapon (TrailerPlayer)
// A mód az indításkor dől el, és lejátszás közben nem vált: az elforgatott telefon szélesebb 640 px-nél, a váltás a
// videót elölről kezdené (a teljes képernyőről is kidobna).
const LARGE_QUERY = '(min-width: 641px) and (pointer: fine)';

export function TrailerButton({ trailer, playing, onPlaying }) {
  if (!trailer) return null;
  const open = playing === 'inline';
  return (
    <button
      type="button"
      className="ghost trailer-btn"
      aria-expanded={open}
      onClick={() => onPlaying(open ? null : window.matchMedia(LARGE_QUERY).matches ? 'large' : 'inline')}
    >
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path d={open ? 'M6 6l12 12M18 6 6 18' : 'M8 5v14l11-7z'} fill={open ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth={open ? 2.4 : 0} strokeLinecap="round" />
      </svg>
      {open ? 'Előzetes bezárása' : 'Előzetes megnézése'}
      {!open && trailer.lang !== 'hu' && <span className="trailer-lang">angolul</span>}
    </button>
  );
}

function TrailerFrame({ trailer, title }) {
  return (
    <div className="trailer">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&rel=0&hl=hu&cc_lang_pref=hu`}
        title={`Előzetes: ${title}`}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    </div>
  );
}

export function TrailerPlayer({ trailer, playing, title }) {
  if (playing !== 'inline' || !trailer) return null;
  return <TrailerFrame trailer={trailer} title={title} />;
}

// nagy nézet: az adatlap ablakán belül, a teljes képernyőn (mint a képgalériáé – TitleGallery.js). A „× Bezárás”, a
// sötét háttér, az Esc és a Vissza zárja, az adatlap nyitva marad. Ha a videóra kattintottak, a billentyűket a YouTube
// kerete kapja: az Esc ilyenkor nem ér ide, a többi igen. A hívó az ablak végére teszi (ne legyen transzformált őse).
export function TrailerLightbox({ trailer, playing, title, onClose }) {
  if (playing !== 'large' || !trailer) return null;
  return <Lightbox trailer={trailer} title={title} onClose={onClose} />;
}

function Lightbox({ trailer, title, onClose }) {
  const boxRef = useRef(null);
  const closeRef = useRef(onClose);
  const pressedOutside = useRef(false);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useBackLayer(true, () => closeRef.current());

  // a fókusz magára a nézetre kerül, nem a „Bezárás”-ra (a szóköz ott bezárná a videót, pedig megállítani szokás
  // vele); záráskor vissza oda, ahonnan nyílt
  useLayoutEffect(() => {
    const from = document.activeElement;
    boxRef.current?.focus({ preventScroll: true });
    return () => from?.focus?.({ preventScroll: true });
  }, []);

  // az Esc az adatlap Esc-je előtt (a window rögzítő fázisában); a szóköz ne görgesse alatta az adatlapot
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === ' ' && e.target === boxRef.current) e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <div
      ref={boxRef}
      className="trailer-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} – előzetes`}
      tabIndex={-1}
      // csak a háttérre kattintva zár, és ott is kellett lenyomni (mint a lib/useBackdropClose.js)
      onPointerDown={(e) => (pressedOutside.current = e.target === e.currentTarget)}
      onClick={(e) => pressedOutside.current && e.target === e.currentTarget && onClose()}
    >
      <div className="trailer-stage">
        <div className="trailer-top">
          <b>{title}</b>
          <button type="button" className="ghost" onClick={onClose}>
            × Bezárás
          </button>
        </div>
        <TrailerFrame trailer={trailer} title={title} />
      </div>
    </div>
  );
}
