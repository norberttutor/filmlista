'use client';

// A lista „Vászna” (terv-3 176.1, Norbi választása, 2026-12-29 – https://claude.ai/artifact/CL3HHnd4FChy4bUfmtmiGj): nagy
// kijelzőn a táblázat balra zárva áll, a tőle jobbra üres helyen pedig annak a címnek a nagy jelenetképe, teljes
// leírása és hat szereplője látszik, amelyik során megáll az egér (vagy a billentyűzet fókusza); amíg egyiken sem, az
// első soré. Hogy van-e, a Watchlist dönti el (CANVAS_QUERY); a stílusa: app/styles/14c-lista-vaszon.css.
// Csak látvány: a sor adatait ismétli, ezért a felolvasó elől rejtve van, és semmi nem kattintható benne.
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import ImdbBadge from '@/components/ImdbBadge';
import { apiGet } from '@/lib/api';
import { CREDITS_V, formatRuntime } from '@/lib/titles';

const IMG = 'https://image.tmdb.org/t/p/';
const DWELL_MS = 140; // ennyit kell egy soron állni: a listán végighúzott egér alatt ne villogjon végig minden film
const PATIENCE_MS = 500; // a szöveg legfeljebb ennyit vár a képre: lassú netnél nélküle vált
const FADE_MS = 350; // az új kép előtűnése (36-mozgas.css): utána a régi lekerül alóla
const CAST = 6;
const LONG_TITLE = 38; // ennél hosszabb cím kisebb betűvel

// a képek egyre élesebben: a w780-as a sor halvány jelenetképe is, így már le van töltve, és azonnal kitehető; jelenetkép
// nélkül a borító, elmosva
function picturesOf(t) {
  if (t.backdrop_path) return [`${IMG}w780${t.backdrop_path}`, `${IMG}w1280${t.backdrop_path}`];
  return t.poster_path ? [`${IMG}w185${t.poster_path}`] : [];
}

function loaded(src) {
  const img = new Image();
  img.src = src;
  return img.decode();
}

// melyik soron áll az egér vagy a fókusz: a sor kulcsa (data-flip). Közvetlenül a táblázat törzsét figyeli, így az egér
// mozgására csak a vászon rajzolódik újra, a sorok nem
function usePointedRow(bodyRef) {
  const [key, setKey] = useState(null);
  useEffect(() => {
    const body = bodyRef.current;
    let timer;
    let over = null; // az a sor, amelyen most áll
    function wait() {
      clearTimeout(timer);
      if (over) timer = setTimeout(setKey, DWELL_MS, over);
    }
    function point(target) {
      const row = target.closest('tr')?.dataset.flip;
      if (!row || row === over) return;
      over = row;
      wait();
    }
    const onOver = (e) => e.pointerType === 'mouse' && point(e.target);
    const onFocus = (e) => e.target.matches(':focus-visible') && point(e.target);
    function onLeave() {
      over = null;
      clearTimeout(timer);
    }
    body.addEventListener('pointerover', onOver);
    body.addEventListener('pointerleave', onLeave);
    body.addEventListener('focusin', onFocus);
    // görgetéskor a sorok haladnak el az egér alatt: csak a megállás után vált (a képcserék a görgetést is megakasztanák)
    window.addEventListener('scroll', wait, { passive: true });
    return () => {
      clearTimeout(timer);
      body.removeEventListener('pointerover', onOver);
      body.removeEventListener('pointerleave', onLeave);
      body.removeEventListener('focusin', onFocus);
      window.removeEventListener('scroll', wait);
    };
  }, [bodyRef]);
  return key;
}

// a szereplők a munkamenetben már lekért címekhez: "movie:438631" → [{ id, name, character, profile_path }]
const casts = new Map();
const castKey = (t) => `${t.media_type}:${t.tmdb_id}`;

// lekéri a szereplőket (ugyanazzal az URL-lel, mint az adatlap: a böngésző tárolójából jön), és újrarajzol, ha megjöttek
function useCastOf(t) {
  const [, arrived] = useReducer((n) => n + 1, 0);
  const key = castKey(t);
  useEffect(() => {
    if (!t.tmdb_id || casts.has(key)) return;
    const controller = new AbortController();
    apiGet('/api/tmdb/credits', { type: t.media_type, id: t.tmdb_id, v: CREDITS_V }, { signal: controller.signal })
      .then(({ cast }) => {
        casts.set(key, (cast ?? []).slice(0, CAST));
        arrived();
      })
      .catch(() => {}); // szereplők nélkül is teljes; az adatlapot megnyitva a hiba kiderül
    return () => controller.abort();
  }, [key]);
}

export default function ListCanvas({ entries, bodyRef }) {
  const pointed = usePointedRow(bodyRef);
  const entry = entries.find((e) => String(e.key) === pointed) ?? entries[0];
  const next = entry.title;
  // a kiírt cím: a képével együtt vált, addig a régi marad
  const [shown, setShown] = useState(null);
  // a képek egymáson: { id, src, blur }, legfelül a legújabb; src nélkül üres háttér, blur: borító
  const [layers, setLayers] = useState([]);
  const layerId = useRef(0);

  useEffect(() => {
    let live = true;
    let level = 0; // mi van már kint ebből a címből: 0 semmi, 1 üres háttér, fölötte a képek egyre élesebben
    function show(n, src) {
      if (!live || n <= level) return;
      level = n;
      setShown(next);
      const layer = { id: ++layerId.current, src, blur: !next.backdrop_path };
      setLayers((l) => (src || l.length ? [...l.slice(-3), layer] : l));
    }
    const waiting = picturesOf(next).map((src, i) => loaded(src).then(() => show(i + 2, src)));
    const withoutPicture = () => show(1, null);
    Promise.allSettled(waiting).then(withoutPicture);
    const timer = setTimeout(withoutPicture, PATIENCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [next.id, next.backdrop_path, next.poster_path]);

  // ha az új kép már előtűnt, az alatta lévők lekerülnek
  useEffect(() => {
    if (layers.length < 2) return;
    const timer = setTimeout(() => setLayers((l) => l.slice(-1)), FADE_MS + 100);
    return () => clearTimeout(timer);
  }, [layers]);

  // a látható cím sora megjelölve (az egér elhúzása után is); közvetlenül a DOM-on, minden kirajzolás után: a lapozáskor
  // cserélődő soron is a helyén legyen
  useLayoutEffect(() => {
    const row = [...bodyRef.current.rows].find((r) => r.dataset.flip === String(entry.key));
    row?.setAttribute('data-shown', '');
    return () => row?.removeAttribute('data-shown');
  });

  useCastOf(next);

  // a kiírt cím friss adatai (pl. a háttérben érkező leírás); ha közben lekerült a listáról, a váltásig a régi
  const t = shown && (entries.find((e) => e.title.id === shown.id)?.title ?? shown);
  return (
    <div className="list-canvas" aria-hidden="true">
      <div className="lc-picture">
        {layers.map(({ id, src, blur }) =>
          src ? <img key={id} src={src} alt="" data-blur={blur ? '' : undefined} /> : <span key={id} />
        )}
      </div>
      {t && <CanvasText key={t.id} title={t} cast={casts.get(castKey(t))} />}
    </div>
  );
}

function CanvasText({ title: t, cast }) {
  const runtime = formatRuntime(t);
  return (
    <div className="lc-text">
      <div className="lc-main">
        <p className="lc-title" data-long={t.title.length > LONG_TITLE ? '' : undefined}>
          {t.title}
        </p>
        {t.original_title && t.original_title !== t.title && <p className="lc-original">{t.original_title}</p>}
        <p className="lc-meta">
          {t.release_year && <span>{t.release_year}</span>}
          {runtime && <span>{runtime.text}</span>}
          {t.genres?.length > 0 && <span>{t.genres.slice(0, 3).join(' · ')}</span>}
          <ImdbBadge title={t} />
        </p>
        {t.overview && <p className="lc-overview">{t.overview}</p>}
      </div>
      {cast?.length > 0 && (
        <div className="lc-cast">
          <p>Szereplők</p>
          <ul>
            {cast.map((p) => (
              <li key={p.id}>
                <span className="lc-photo">{p.profile_path && <img src={`${IMG}w185${p.profile_path}`} alt="" />}</span>
                <span className="lc-person">
                  <b>{p.name}</b>
                  {p.character && <small>{p.character}</small>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
