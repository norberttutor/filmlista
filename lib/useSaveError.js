'use client';

import { useEffect, useRef, useState } from 'react';
import { afterDialogs } from '@/lib/afterDialogs';
import { getToasts, toast } from '@/lib/toast';

// A sikertelen mentés hibája ott jelenik meg, ahonnan a mentés indult. Ha az a hely közben eltűnt (bezárt ablak,
// ellapozott sor) vagy nem látszik (active: false – hátrébb lévő adatlap), értesítősávban, különben nyom nélkül
// elveszne. Nyitott ablak fölött a sáv nem kattintható: a bezárásukat megvárja. Ha a hely addig újra látszik (ott a
// hiba olvasható), a sáv elmarad.

// → late(szöveg, gone): sávba teszi a hibát, ha a hely most nem látszik (gone: a hely látszik, de a hiba sora eltűnt)
export function useLateError(active = true) {
  const visible = useRef(active);
  const waiting = useRef([]); // a bezárásra váró sávok lemondói
  useEffect(() => {
    visible.current = active;
    if (active) for (const cancel of waiting.current.splice(0)) cancel();
    return () => {
      visible.current = false;
    };
  }, [active]);
  return (text, gone = false) => {
    if (visible.current && !gone) return;
    waiting.current.push(
      afterDialogs(() => {
        if (!getToasts().some((t) => t.text === text)) toast({ text, separate: true });
      })
    );
  };
}

// a helyben kiírt hibaszöveg állapota: [error, setError(szöveg, cím)]; a cím a sáv elejére kerül (alapból a name)
export function useSaveError(name, active) {
  const [error, setError] = useState('');
  const late = useLateError(active);
  return [
    error,
    (text, title = name) => {
      setError(text);
      if (text) late(`${title}: ${text}`);
    },
  ];
}
