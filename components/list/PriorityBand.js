'use client';

// „Kiemelt” sáv a szűrősor alatt (terv-3 163, Norbi választása: „B” – kapszulák; components/Watchlist.js): az adatlap
// zászlójával kiemelt filmek és sorozatok (titles.priority_at – components/TitleFlag.js) egy sorban, elöl a legutóbb
// kiemelt, a szűrőktől függetlenül mind; kattintásra az adatlap. Ha nincs kiemelt cím, sáv sincs. Ha nem fér ki, oldalra
// görgethető. A cím a listában is a helyén marad.
import { useEffect, useMemo, useRef } from 'react';
import { FlagIcon } from '@/components/TitleFlag';
import { hasSeasons, seasonCounts } from '@/components/Seasons';
import { useScrollFade } from '@/lib/useScrollFade';

// w185: ezt a méretet a service worker net nélkülre is megtartja (public/sw.js LIST_SIZES)
const THUMB_BASE = 'https://image.tmdb.org/t/p/w185';

// „2025 · Film”; sorozatnál az évadok állása: „Sorozat · 1/3 évad”
function metaOf(t) {
  const seasons = hasSeasons(t) && seasonCounts(t);
  if (seasons && seasons.aired > 0) return `Sorozat · ${seasons.watched}/${seasons.aired} évad`;
  return [t.release_year, t.media_type === 'tv' ? 'Sorozat' : 'Film'].filter(Boolean).join(' · ');
}

export default function PriorityBand({ titles, onOpen }) {
  const flagged = useMemo(
    () =>
      titles
        .filter((t) => t.priority_at)
        .sort((a, b) => Date.parse(b.priority_at) - Date.parse(a.priority_at) || b.id - a.id),
    [titles]
  );
  const boxRef = useRef(null);
  const fade = useScrollFade();
  // új kiemelés: a sor az elejére áll (oldalra görgetve különben nem látszana)
  const first = flagged[0]?.id;
  useEffect(() => {
    boxRef.current?.querySelector('.prio-row').scrollTo({ left: 0 });
  }, [first]);

  if (flagged.length === 0) return null;
  return (
    <section ref={boxRef} className="prio-band" aria-label="Kiemelt">
      <h2 className="prio-label">
        <FlagIcon />
        <span className="prio-name">Kiemelt</span>
        <span className="prio-count">{flagged.length}</span>
      </h2>
      <ul ref={fade} className="prio-row">
        {flagged.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className="prio-item"
              onClick={(e) => onOpen(t, e.currentTarget.querySelector('.prio-thumb'))}
            >
              <span className="prio-thumb">
                {t.poster_path && <img src={THUMB_BASE + t.poster_path} alt="" loading="lazy" />}
              </span>
              <span className="prio-text" title={t.title}>
                <b>{t.title}</b>
                <small>{metaOf(t)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
