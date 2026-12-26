'use client';

// Mentés közben az Esc ne zárja az ablakot (K2): a <dialog> „cancel” eseményének preventDefault-ja a Chrome-ban csak
// az első Esc-et állítja meg – a második (felhasználói aktiválás nélkül) már nem megakasztható, és az ablak bezárul
// (lásd lib/backClose.js). A keydown alapművelete indítja a bezárási kérést: ha azt a dokumentum rögzítő fázisában
// elnyeljük, nincs „cancel” sem. A fókusz ilyenkor gyakran a body-n van (a lenyomott gomb tiltott lett), ezért nem
// az ablak onKeyDown-ja. A Vissza gomb nem keydown – azt a backClose szintetikus, megakasztható „cancel”-je kezeli.
import { useEffect, useRef } from 'react';

export function useHoldEscape(active) {
  useEffect(() => {
    if (!active) return;
    const onKey = (e) => {
      if (e.key === 'Escape') e.preventDefault();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [active]);
}

// Szerkesztés / megerősítés közben az Esc csak azt zárja (onEscape), az ablakot nem. Ez is a lenyomáskor, nem a „cancel”
// letiltásával: azt a Chrome csak néhányszor engedi, utána (a harmadik ilyen Esc-re) az egész ablak bezárulna. A Vissza
// gombra az ablak onCancel-je tegye ugyanezt.
export function useEscapeStep(active, onEscape) {
  const run = useRef(onEscape);
  useEffect(() => {
    run.current = onEscape;
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return; // a mező már kezelte, vagy mentés fut
      if (e.target.type === 'search' && e.target.value) return; // a kitöltött keresőmezőt a böngésző előbb kiüríti
      e.preventDefault();
      run.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}
