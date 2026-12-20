'use client';

// Animációk be / ki (terv-3 158.1 – a Beállítások Kinézet szakaszából). Eszközönként (localStorage, mint a sűrűség);
// kikapcsolva a <html data-motion="off"> jelző (a kirajzolás előtt a lib/themeBoot.js szkriptje is beállítja), és a
// 46-kevesebb-mozgas.css ugyanazt teszi, mint a rendszer „Kevesebb mozgás” beállításánál. A JS-ből indított mozgások
// (Reflow, nézetváltások, repülő borító, sorsoló, fejléc, sima görgetés) a motionOk()-ot kérdezik. Ha a rendszer
// kéri a kevesebb mozgást, a kapcsoló tiltva (a választás megmarad, a rendszeré az erősebb).
import { useSyncExternalStore } from 'react';
import { MOTION_KEY } from '@/lib/themeBoot';

const SYSTEM_QUERY = '(prefers-reduced-motion: reduce)';

// mozoghat-e most valami (a rendszer nem kér kevesebb mozgást, és az app animációi nincsenek kikapcsolva)
export function motionOk() {
  if (typeof window === 'undefined') return false;
  return document.documentElement.dataset.motion !== 'off' && !window.matchMedia(SYSTEM_QUERY).matches;
}

// sima görgetés csak mozgással (a scrollTo / scrollIntoView behavior-je)
export const scrollBehavior = () => (motionOk() ? 'smooth' : 'auto');

function readOn() {
  try {
    return localStorage.getItem(MOTION_KEY) !== 'off';
  } catch {
    return true;
  }
}

function apply(on) {
  const root = document.documentElement;
  if (on) delete root.dataset.motion;
  else root.dataset.motion = 'off';
}

let current = null; // { on, system } – az első használatkor olvassuk (a szerveren nincs localStorage)
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
// a rendszer beállítását mindig frissen nézi: zárt Beállításoknál (nincs feliratkozó) is változhatott
function snapshot() {
  const system = window.matchMedia(SYSTEM_QUERY).matches;
  if (!current || current.system !== system) current = { on: current?.on ?? readOn(), system };
  return current;
}
const SERVER = { on: true, system: false };

function subscribe(listener) {
  listeners.add(listener);
  // a rendszer beállításának változása: a snapshot() a friss értéket olvassa
  const media = window.matchMedia(SYSTEM_QUERY);
  const onMedia = () => listener();
  // másik lapon választott érték
  const onStorage = (e) => {
    if (e.key !== MOTION_KEY) return;
    current = { ...snapshot(), on: readOn() };
    apply(current.on);
    listener();
  };
  media.addEventListener('change', onMedia);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    media.removeEventListener('change', onMedia);
    window.removeEventListener('storage', onStorage);
  };
}

// { on: az app animációi be vannak-e kapcsolva, system: a rendszer kevesebb mozgást kér }
export function useMotion() {
  return useSyncExternalStore(subscribe, snapshot, () => SERVER);
}

export function setMotion(on) {
  current = { ...snapshot(), on };
  try {
    if (on) localStorage.removeItem(MOTION_KEY);
    else localStorage.setItem(MOTION_KEY, 'off');
  } catch {
    // a választás így csak most érvényes
  }
  apply(on);
  emit();
}
