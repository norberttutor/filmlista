'use client';

// Hány cím látszik egy oldalon a fő listán (terv-3 156.3 – a Beállítások „Lista” szakaszából): rácsban sorok száma (az
// oszlopszám a szélességtől függ, így mindig teli sorok), asztali listanézetben sorok, telefonon címek. Eszközönként
// (a gépen és a telefonon más a kijelző): localStorage, nem felhasználónként – mint a lista / rács nézet.
import { useSyncExternalStore } from 'react';

const KEY = 'filmlista-lapmeret';

export const GRID_ROWS = [2, 3, 4, 5];
export const LIST_ROWS = [10, 15, 20, 30];
// telefonon a rács 2, 3 vagy 4 oszlopos (a sűrűségtől függően) – ezekkel mindig teli az utolsó sor
export const PHONE_TITLES = [24, 36, 48];
const OPTIONS = { grid: GRID_ROWS, list: LIST_ROWS, phone: PHONE_TITLES };
export const DEFAULT_SIZES = { grid: 2, list: 10, phone: 24 };

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return Object.fromEntries(
      Object.entries(DEFAULT_SIZES).map(([k, d]) => [k, OPTIONS[k].includes(saved?.[k]) ? saved[k] : d])
    );
  } catch {
    return DEFAULT_SIZES;
  }
}

let current = null; // az első használatkor olvassuk (a szerveren nincs localStorage)
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

function subscribe(listener) {
  listeners.add(listener);
  // másik lapon választott érték
  const onStorage = (e) => {
    if (e.key !== KEY) return;
    current = read();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePageSizes() {
  return useSyncExternalStore(subscribe, () => (current ??= read()), () => DEFAULT_SIZES);
}

// kind: 'grid' | 'list' | 'phone'
export function setPageSize(kind, value) {
  if (!OPTIONS[kind]?.includes(value)) return;
  current = { ...(current ?? read()), [kind]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // a választás így csak most érvényes
  }
  emit();
}
