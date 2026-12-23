'use client';

import { useArrival } from '@/lib/useArrival';

// Miből készült (terv-3 159): „Igaz történet alapján”, „Könyvből / Képregényből / Videójátékból készült” az adatlapon,
// a műfajok alatt, ikonnal. A kódok a /api/tmdb/credits válaszából jönnek (basis – pickBasis, lib/server/tmdb.js).
// Ha a TMDB nem jelzi, semmi nem látszik: a hiánya nem jelenti, hogy a történet kitalált.
const KINDS = {
  real: { label: 'Igaz történet alapján', path: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8 12.4l2.8 2.8 5.4-5.8' },
  book: { label: 'Könyvből készült', path: 'M12 6.5C10 5 7 4.5 3.5 4.8v13.4c3.5-.3 6.5.2 8.5 1.8 2-1.6 5-2.1 8.5-1.8V4.8C17 4.5 14 5 12 6.5z M12 6.5V20' },
  comic: {
    label: 'Képregényből készült',
    path: 'M4 5h16a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 16h-8l-4.5 4v-4H4a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 4 5z M12.5 7.5l-2.5 3.3h4l-2.5 3',
  },
  game: {
    label: 'Videójátékból készült',
    path: 'M7 7.5h10a4.5 4.5 0 0 1 4.4 5.5l-.8 3.3a2.3 2.3 0 0 1-4 .9L15 15.5H9l-1.6 1.7a2.3 2.3 0 0 1-4-.9L2.6 13A4.5 4.5 0 0 1 7 7.5z M8 10v3 M6.5 11.5h3 M15.5 11.5h.01 M17.5 11.5h.01',
  },
};

export default function StoryBasis({ basis }) {
  const kinds = (basis ?? []).filter((k) => KINDS[k]);
  const arrive = useArrival(kinds.length > 0);
  if (!kinds.length) return null;
  return (
    <ul className="editor-basis" aria-label="Miből készült" data-arrive={arrive}>
      {kinds.map((k) => (
        <li key={k}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={KINDS[k].path} />
          </svg>
          {KINDS[k].label}
        </li>
      ))}
    </ul>
  );
}
