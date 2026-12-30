'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { listStats, formatDays, formatDecimal, formatHours, formatSigned, TASTE_MIN } from '@/lib/stats';
import { genreColor } from '@/lib/genreColors';
import { useBackdropClose } from '@/lib/useBackdropClose';
import { usePosterColor, franchisePosterPath } from '@/lib/posterColor';
import { useTheme } from '@/lib/theme';
import { tekaStamp } from '@/lib/teka';
import { formatDate } from '@/lib/titles';
import { Star } from '@/components/StarRating';
import DialogClose from '@/components/DialogClose';

const THUMB_BASE = 'https://image.tmdb.org/t/p/w154';
const TOP_GENRES = 7;
const TOP_FRANCHISES = 5;
const TOP_SERIES = 8;
const TEKA_CARD_ROWS = 5;

// Havonta megnézett címek oszlopdiagramja (saját SVG; egy lépték a magassághoz); az utolsó oszlop
// (a mostani hónap) teljes erővel, a korábbiak halványabban (terv-3 51.9)
function MonthChart({ months }) {
  const W = 560;
  const H = 150;
  const slot = W / months.length;
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Havonta megnézett címek: ${months.map((m) => `${m.label} ${m.count}`).join(', ')}`}>
      {months.map((m, i) => {
        const h = (m.count / max) * (H - 36);
        const x = i * slot + 6;
        const w = slot - 12;
        return (
          <g key={m.key}>
            <rect className={!m.count ? 'bar empty' : i === months.length - 1 ? 'bar current' : 'bar'} x={x} y={H - 20 - Math.max(h, 2)} width={w} height={Math.max(h, 2)} rx="4" />
            {m.count > 0 && (
              <text className="value" x={x + w / 2} y={H - 26 - h} textAnchor="middle">
                {m.count}
              </text>
            )}
            {/* telefonon csak minden második (a mostanitól visszafelé) látszik, nagyobb betűvel (J9) */}
            <text className={(months.length - 1 - i) % 2 ? 'month alt' : 'month'} x={x + w / 2} y={H - 4} textAnchor="middle">
              {m.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// A franchise sávja a franchise saját színében (terv-3 51.9): ugyanabból a borítóból, mint a
// Franchise-ok csempéje (franchisePosterPath); amíg nincs kiszámolva, a megszokott türkiz
function FranchiseBar({ name, n, max, posterPath }) {
  const color = usePosterColor(posterPath);
  return (
    <li style={color ? { '--fr': color } : undefined}>
      <span title={name}>{name}</span>
      <span className="meter" aria-hidden="true">
        <i style={{ width: `${(n / max) * 100}%` }} />
      </span>
      <b>{n}</b>
    </li>
  );
}

// A Nézési idő csempe egy sora (terv-3 175): a megnézett és a hátralévő idő, köztük az arányuk sávja. longest: a
// hosszabbik sor ideje – a sávok hossza (--of) ehhez mérve, így a két sor összevethető; estimate: becsült idő („~”)
function TimeRow({ name, done, left, longest, estimate }) {
  const amount = (minutes, label) => {
    const days = formatDays(minutes);
    return (
      <>
        <b>
          {estimate && minutes > 0 && '~'}
          {formatHours(minutes)}
        </b>{' '}
        {days && (
          <>
            <span className="dot">· </span>
            {days}{' '}
          </>
        )}
        {label}
      </>
    );
  };
  return (
    <li>
      <span className="name">{name}</span>
      <span className="amount done">{amount(done, 'megnézve')}</span>
      <span className="lane">
        <span className="hours-bar" aria-hidden="true" style={{ '--of': (done + left) / longest }}>
          {done > 0 && <i className="done" style={{ flex: done }} />}
          {left > 0 && <i style={{ flex: left }} />}
        </span>
        <span className="amount">{amount(left, 'hátravan')}</span>
      </span>
    </li>
  );
}

// Statisztika: széles ablak csempékkel, a betöltött listából számolva (lib/stats.js)
export default function StatsDialog({ titles, franchiseName, onClose }) {
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const s = useMemo(() => listStats(titles, franchiseName), [titles, franchiseName]);
  // asztalon kikattintásra bezárul (nincs benne bevitel, mindig zárhat)
  const backdrop = useBackdropClose(dialogRef, { onClose: () => dialogRef.current.close() });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus();
  }, []);

  const shownGenres = s.genres.slice(0, TOP_GENRES);
  const otherGenres = s.genres.slice(TOP_GENRES).reduce((sum, [, n]) => sum + n, 0);
  const frMax = Math.max(1, ...s.franchises.map(([, n]) => n));
  // franchise neve → azonosító (a nevek felhasználónként egyediek), a sáv színéhez
  const franchiseId = useMemo(() => new Map([...franchiseName].map(([id, name]) => [name, id])), [franchiseName]);
  const diff = s.ratings.diff;
  // ízlésprofil: az eltérés-sávok léptéke (legalább 1 pont, hogy a kis eltérés kicsinek látsszon)
  const devMax = Math.max(1, ...[...s.taste.above, ...s.taste.below].map((d) => Math.abs(d.diff)));
  // nézési idő: csak annak a típusnak van sora, amelyiknek van ismert hosszú címe
  const timeRows = [
    { name: 'Filmek', ...s.time.movie },
    { name: 'Sorozatok', ...s.time.tv, estimate: true },
  ].filter((r) => r.done + r.left > 0);
  const longest = Math.max(...timeRows.map((r) => r.done + r.left));
  const missing = [
    s.time.movie.missing && `${s.time.movie.missing} film`,
    s.time.tv.missing && `${s.time.tv.missing} sorozat`,
  ].filter(Boolean);
  const timeNotes = [
    timeRows.some((r) => r.estimate) && 'A sorozatoké becslés: a részek száma × a legutóbbi rész hossza.',
    missing.length > 0 &&
      `${missing.join(' és ')} hossza még nem ismert, ${s.time.movie.missing + s.time.tv.missing === 1 ? 'ez kimaradt' : 'ezek kimaradtak'}.`,
  ].filter(Boolean);
  const teka = useTheme() === 'teka';
  const lastWatched = useMemo(
    () =>
      teka
        ? titles
            .filter((t) => t.watched_at)
            .sort((a, b) => b.watched_at.localeCompare(a.watched_at))
            .slice(0, TEKA_CARD_ROWS)
        : [],
    [teka, titles]
  );

  return (
    <dialog ref={dialogRef} className="editor stats-dialog" aria-labelledby="stats-title" onClose={onClose} {...backdrop}>
      <DialogClose dialogRef={dialogRef} />
      <div>
        <header className="stats-head">
          <h2 id="stats-title" ref={headingRef} tabIndex={-1}>
            Statisztika
          </h2>
          <p>A teljes lista alapján · {s.counts.total} cím</p>
        </header>

        <div className="bento">
          <section className="tile tile-2" data-tile="watched" aria-labelledby="st-year">
            <h3 id="st-year">Megnézve az utolsó 12 hónapban</h3>
            <p className="big watched">{s.watchedLastYear}</p>
            <p className="sub">
              átlagosan {formatDecimal(s.watchedLastYear / 12)} havonta · összesen {s.counts.watched} megnézett cím
            </p>
          </section>

          <section className="tile tile-4" data-tile="months" aria-labelledby="st-months">
            <h3 id="st-months">Havonta megnézett címek</h3>
            <MonthChart months={s.months} />
          </section>

          <section className="tile tile-6" data-tile="hours" aria-labelledby="st-hours">
            <h3 id="st-hours">Nézési idő</h3>
            {timeRows.length > 0 ? (
              <>
                <ul className="hours-rows">
                  {timeRows.map((r) => (
                    <TimeRow key={r.name} {...r} longest={longest} />
                  ))}
                </ul>
                {timeNotes.length > 0 && <p className="sub">{timeNotes.join(' ')}</p>}
              </>
            ) : (
              <p className="sub">Még nincs olyan cím a listán, amelynek ismert a hossza.</p>
            )}
          </section>

          {s.recentFilms.length > 0 && (
            <section className="tile tile-6" data-tile="recent" aria-labelledby="st-recent">
              <h3 id="st-recent">Legutóbb megnézett filmek</h3>
              <ol className="recent-films">
                {s.recentFilms.map((t) => (
                  <li key={t.id}>
                    {t.poster_path ? (
                      <img src={THUMB_BASE + t.poster_path} alt="" loading="lazy" />
                    ) : (
                      <span className="recent-noposter" aria-hidden="true" />
                    )}
                    <span className="recent-text">
                      <span className="recent-title" title={t.title}>
                        {t.title}
                      </span>
                      <time className="sub" dateTime={t.watched_at}>
                        {formatDate(t.watched_at)}
                      </time>
                      {t.my_rating ? (
                        <span className="recent-rating" role="img" aria-label={`Értékelésed: ${t.my_rating}/10`}>
                          <Star />
                          {t.my_rating}
                          <small>/10</small>
                        </span>
                      ) : (
                        <span className="sub">Nincs értékelve</span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="tile tile-3" data-tile="genres" aria-labelledby="st-genres">
            <h3 id="st-genres">Műfajok a listán</h3>
            {shownGenres.length ? (
              <>
                <div className="genre-band" aria-hidden="true">
                  {shownGenres.map(([g, n]) => (
                    <span key={g} style={{ flex: n, '--genre': genreColor(g) }} />
                  ))}
                  {otherGenres > 0 && <span style={{ flex: otherGenres }} />}
                </div>
                <ul className="genre-legend">
                  {shownGenres.map(([g, n]) => (
                    <li key={g} className="genre" style={{ '--genre': genreColor(g) }}>
                      {g}
                      <b>{n}</b>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="sub">Még nincs műfaj a listán.</p>
            )}
          </section>

          <section className="tile tile-3" data-tile="ratings" aria-labelledby="st-ratings">
            <h3 id="st-ratings">Értékelések</h3>
            <div className="rating-pair">
              <p>
                <span className="big mine">{formatDecimal(s.ratings.mine)}</span>
                <span className="sub">saját átlag · {s.ratings.mineCount} cím</span>
              </p>
              <p>
                <span className="big">{formatDecimal(s.ratings.imdb)}</span>
                <span className="sub">IMDb-átlag · {s.ratings.imdbCount} cím</span>
              </p>
            </div>
            {diff != null && Math.abs(diff) >= 0.05 && (
              <p className="sub">
                Ugyanazokon a címeken ({s.ratings.diffCount}) átlagosan {formatDecimal(Math.abs(diff))} ponttal értékelsz{' '}
                {diff > 0 ? 'magasabbra' : 'alacsonyabbra'}, mint az IMDb.
              </p>
            )}
          </section>

          {/* ízlésprofil (terv-3 42, 2026-10-07): a saját csillagok műfajonként */}
          <section className="tile tile-3" data-tile="favorites" aria-labelledby="st-favorites">
            <h3 id="st-favorites">Kedvenc műfajaid</h3>
            {s.taste.favorites.length ? (
              <ul className="tile-bars taste">
                {s.taste.favorites.map((x) => (
                  <li key={x.genre}>
                    <span className="genre" style={{ '--genre': genreColor(x.genre) }} title={x.genre}>
                      {x.genre}
                    </span>
                    <span className="meter" aria-hidden="true">
                      <i style={{ width: `${x.average * 10}%` }} />
                    </span>
                    <b role="img" aria-label={`átlag ${formatDecimal(x.average)}, ${x.count} cím`}>
                      {formatDecimal(x.average)}
                      <small> · {x.count}</small>
                    </b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sub">Egy műfajhoz legalább {TASTE_MIN} saját értékelés kell – még egyiknél sincs meg.</p>
            )}
            {s.taste.favorites.length > 0 && (
              <p className="sub">Az első szám a saját csillagaid átlaga, a második az értékelt címek száma.</p>
            )}
          </section>

          <section className="tile tile-3" data-tile="deviation" aria-labelledby="st-deviation">
            <h3 id="st-deviation">Te és az IMDb műfajonként</h3>
            {s.taste.above.length || s.taste.below.length ? (
              <>
                {[
                  ['Jobban tetszik neked', s.taste.above, 'up'],
                  ['Szigorúbb vagy', s.taste.below, 'down'],
                ].map(
                  ([label, list, dir]) =>
                    list.length > 0 && (
                      <div key={dir} className="deviation">
                        <p className="sub">{label}</p>
                        <ul className={`tile-bars deviation-${dir}`}>
                          {list.map((x) => (
                            <li key={x.genre}>
                              <span className="genre" style={{ '--genre': genreColor(x.genre) }} title={x.genre}>
                                {x.genre}
                              </span>
                              <span className="meter" aria-hidden="true">
                                <i style={{ width: `${(Math.abs(x.diff) / devMax) * 100}%` }} />
                              </span>
                              <b role="img" aria-label={`${formatSigned(x.diff)} pont az IMDb-hez képest, ${x.count} cím`}>
                                {formatSigned(x.diff)}
                              </b>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                )}
              </>
            ) : (
              <p className="sub">
                Egy műfajhoz legalább {TASTE_MIN} cím kell saját és IMDb-értékeléssel is – még egyiknél sincs meg (vagy
                mindenhol egyetértesz az IMDb-vel).
              </p>
            )}
          </section>

          <section className="tile tile-2" data-tile="backlog" aria-labelledby="st-backlog">
            <h3 id="st-backlog">Letöltve, még nem láttad</h3>
            <p className="big">{s.backlog.length}</p>
            {s.backlog.length > 0 && (
              <div className="backlog-posters">
                {s.backlog
                  .filter((t) => t.poster_path)
                  .slice(0, 6)
                  .map((t) => (
                    <img key={t.id} src={THUMB_BASE + t.poster_path} alt={t.title} title={t.title} loading="lazy" />
                  ))}
              </div>
            )}
          </section>

          <section className="tile tile-2" data-tile="franchise" aria-labelledby="st-franchise">
            <h3 id="st-franchise">Legtöbb cím franchise-onként</h3>
            {s.franchises.length ? (
              <ul className="tile-bars">
                {s.franchises.slice(0, TOP_FRANCHISES).map(([name, n]) => (
                  <FranchiseBar key={name} name={name} n={n} max={frMax} posterPath={franchisePosterPath(franchiseId.get(name), titles)} />
                ))}
              </ul>
            ) : (
              <p className="sub">Még nincs franchise a listán.</p>
            )}
          </section>

          <section className="tile tile-2" data-tile="series" aria-labelledby="st-series">
            <h3 id="st-series">Folyamatban lévő sorozatok</h3>
            {s.series.length ? (
              <ul className="tile-bars series">
                {s.series.slice(0, TOP_SERIES).map((x) => (
                  <li key={x.id}>
                    <span title={x.title}>{x.title}</span>
                    <span className="meter" aria-hidden="true">
                      <i style={{ width: `${(x.watched / x.aired) * 100}%` }} />
                      <i className="watching" style={{ width: `${(x.watching / x.aired) * 100}%` }} />
                    </span>
                    <b role="img" aria-label={`${x.watched} / ${x.aired} évad megnézve`}>
                      {x.watched}/{x.aired}
                    </b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sub">Most nincs folyamatban lévő sorozat.</p>
            )}
          </section>

          {/* videotéka-téma (D10): tagsági kártya a legutóbb „visszahozott” (megnézett) címekkel – csak ebben a témában */}
          {teka && lastWatched.length > 0 && (
            <section className="tile teka-card" data-tile="teka-card" aria-labelledby="st-teka">
              <h3 id="st-teka">Tagsági kártya · legutóbb visszahozva</h3>
              <ul>
                {lastWatched.map((t) => (
                  <li key={t.id}>
                    <span>{t.title}</span>
                    <time className="teka-stamp" dateTime={t.watched_at}>
                      {tekaStamp(t.watched_at)}
                    </time>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}
