'use client';

// A fő lista sűrűsége (terv-3 156.4 – a Beállítások „Lista” szakaszából): Sűrű – Alap – Tágas a rácsban és a
// listanézetben. Eszközönként (localStorage, mint a lapméret); a <html data-density> jelzőt (Alapnál nincs) a
// kirajzolás előtt a lib/themeBoot.js szkriptje is beállítja, a méreteket az app/styles/32b-suruseg.css adja.
import { useSyncExternalStore } from 'react';
import { DENSITY_IDS, DENSITY_KEY } from '@/lib/themeBoot';

export const DENSITIES = [
  { id: 'suru', label: 'Sűrű' },
  { id: 'alap', label: 'Alap' },
  { id: 'tagas', label: 'Tágas' },
];
export const DEFAULT_DENSITY = 'alap';

function read() {
  try {
    const saved = localStorage.getItem(DENSITY_KEY);
    return DENSITY_IDS.includes(saved) ? saved : DEFAULT_DENSITY;
  } catch {
    return DEFAULT_DENSITY;
  }
}

function apply(density) {
  const root = document.documentElement;
  if (density === DEFAULT_DENSITY) delete root.dataset.density;
  else root.dataset.density = density;
}

let current = null; // az első használatkor olvassuk (a szerveren nincs localStorage)
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

function subscribe(listener) {
  listeners.add(listener);
  // másik lapon választott érték
  const onStorage = (e) => {
    if (e.key !== DENSITY_KEY) return;
    current = read();
    apply(current);
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useDensity() {
  return useSyncExternalStore(subscribe, () => (current ??= read()), () => DEFAULT_DENSITY);
}

export function setDensity(density) {
  if (!DENSITIES.some((d) => d.id === density)) return;
  current = density;
  try {
    if (density === DEFAULT_DENSITY) localStorage.removeItem(DENSITY_KEY);
    else localStorage.setItem(DENSITY_KEY, density);
  } catch {
    // a választás így csak most érvényes
  }
  apply(density); // előbb a jelző, hogy a lista újrarajzolásakor (oszlopszám-mérés) már az új méret álljon
  emit();
}
