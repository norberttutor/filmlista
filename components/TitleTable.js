'use client';

import { useEffect, useRef, useState } from 'react';
import {
  updateTitle,
  externalLink,
  formatDate,
  releaseState,
  todayDate,
  unflag,
  DEFAULT_STATUS,
  DROPPED_STATUS,
  MAMA_OPTIONS,
  mamaApplies,
} from '@/lib/titles';
import StarRating from '@/components/StarRating';
import FranchiseSelect from '@/components/FranchiseSelect';
import ImdbBadge, { CriticBadges } from '@/components/ImdbBadge';
import GenreList from '@/components/GenreList';
import ReleaseBadge from '@/components/ReleaseBadge';
import { hasSeasons, SeasonCell, SeasonDownloads } from '@/components/Seasons';
import { useDrain, useStrike } from '@/lib/useStrike';
import { saveRow } from '@/lib/rowSaves';
import { useSaveError } from '@/lib/useSaveError';
import { Hl, useSearchHighlight } from '@/components/Highlight';
import { usePrefetchOnHover } from '@/lib/prefetch';
import Reflow from '@/components/Reflow';
import { usePosterColor, ambientProps } from '@/lib/posterColor';
import ListCanvas from '@/components/list/ListCanvas';

const THUMB_BASE = 'https://image.tmdb.org/t/p/w185'; // a 100 px-es borítóhoz (terv-3 59)
const BACKDROP_BASE = 'https://image.tmdb.org/t/p/w780';

// Asztali nézet: egy cím soronként, a saját adatok közvetlenül a sorban szerkeszthetők.
// entries: { key, title, item } – az item a nézési sorrend tétele (a fő lista „Nézési sorrend”
// rendezésében: évadnál „2. évad”, az állapot az évadé), egyébként null
export default function TitleTable({
  entries,
  statuses,
  franchises,
  onCreateFranchise,
  onDeleteFranchise,
  onRenameFranchise,
  onEdit,
  onUpdated,
  onDelete,
  readOnly, // net nélkül (terv-3 44): a vezérlők letiltva
  paging, // lapozás után: a sorok egymás után úsznak be (terv-3 49.8)
  reflowKey, // ha változik (szűrés / rendezés): a sorok a helyükre csúsznak (terv-3 49.3)
  bulk, // tömeges szerkesztés (terv-3 145, useBulkEdit): a sor elején jelölőnégyzet; csak olvasható listánál az oszlop
  // üresen marad (a tárolt lista után, a friss érkezésekor különben minden sor arrébb ugrana)
  canvas, // nagy kijelzőn a táblázat mellett a mutatott sor filmje nagyban (terv-3 176.1)
}) {
  const wrapRef = useRef(null);
  const bodyRef = useRef(null);
  const picking = bulk?.enabled;
  return (
    <div className="table-wrap" ref={wrapRef}>
      <table className="titles-table">
        <thead>
          <tr>
            <th scope="col" className="col-pick">
              <PageCheckbox bulk={bulk} />
            </th>
            <th scope="col">Cím</th>
            <th scope="col" className="col-check">
              Letöltve
            </th>
            <th scope="col" className="col-status">
              Állapot
            </th>
            <th scope="col" className="col-mama">
              Mama
            </th>
            <th scope="col" className="col-rating">
              Értékelés
            </th>
            <th scope="col" className="col-actions">
              <span className="sr-only">Törlés</span>
            </th>
          </tr>
        </thead>
        <Reflow trigger={reflowKey} boxRef={bodyRef} layerRef={wrapRef}>
          <tbody ref={bodyRef} data-paging={paging ? '' : undefined}>
            {entries.map((e) => (
              <TitleRow
                key={e.key}
                flipKey={e.key}
                title={e.title}
                item={e.item}
                statuses={statuses}
                franchises={franchises}
                onCreateFranchise={onCreateFranchise}
                onDeleteFranchise={onDeleteFranchise}
                onRenameFranchise={onRenameFranchise}
                onEdit={onEdit}
                onUpdated={onUpdated}
                onDelete={onDelete}
                readOnly={readOnly}
                bulk={picking ? bulk : null}
                picked={picking && bulk.isSelected(e.title.id)}
              />
            ))}
          </tbody>
        </Reflow>
      </table>
      {canvas && entries.length > 0 && <ListCanvas entries={entries} bodyRef={bodyRef} />}
    </div>
  );
}

// a fejléc jelölőnégyzete: az oldal minden címe ki / le; részleges kijelölésnél „határozatlan”
// (csak olvasható listánál a helye marad meg: letiltva nem látszik – 14b-kijeloles.css)
function PageCheckbox({ bulk }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = bulk.pageState === 'some';
  }, [bulk.pageState]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label="Az oldal minden címének kijelölése"
      disabled={!bulk.enabled}
      checked={bulk.pageState === 'all'}
      onChange={bulk.togglePage}
    />
  );
}

// net nélkül (terv-3 44): a letiltott fieldset minden benne lévő vezérlőt letilt (a saját
// komponensekét is); a CSS-ben display: contents, így az elrendezésen nem változtat
export function Lock({ on, children }) {
  return (
    <fieldset className="lock" disabled={on}>
      {children}
    </fieldset>
  );
}

function TitleRow({
  flipKey, // a sor kulcsa az animált átrendeződéshez (Reflow)
  title: t,
  item,
  statuses,
  franchises,
  onCreateFranchise,
  onDeleteFranchise,
  onRenameFranchise,
  onEdit,
  onUpdated,
  onDelete,
  readOnly, // net nélkül (terv-3 44): a vezérlők letiltva
  bulk, // tömeges szerkesztés (terv-3 145): a jelölőnégyzet; null: nincs
  picked, // a sor kijelölt
}) {
  const [saveState, setSaveState] = useState(''); // '' | 'saving' | 'saved'
  const [error, setError] = useSaveError(t.title);
  const savedTimer = useRef(null);
  const link = externalLink(t);
  // a borító hangulatszíne: a sor mindig halványan felveszi (terv-3 59, „B” – oldalanként 10 sor, így
  // nem kell az első rámutatásig várni)
  const { style: ambientStyle, ...ambientData } = ambientProps(usePosterColor(t.poster_path));
  // még meg nem jelent film: szaggatott keret a borító körül és dátumos jelvény
  const release = releaseState(t);
  const strike = useStrike(item ? item.status : t.status); // megnézettre váltáskor kihúzás a címen
  const draining = useDrain(strike); // …és a borító színe kifolyik (terv-3 133)
  const { byFranchise: searchHit } = useSearchHighlight(); // a franchise neve szerinti találatok (terv-3 66)
  const prefetch = usePrefetchOnHover(t); // rámutatáskor az adatlap adatai előre (terv-3 69)

  // Mentés azonnal: a sor rögtön az új értéket mutatja, hiba esetén csak ez a módosítás áll
  // vissza (a soron közben tett másik megmarad – saveRow, kódaudit #9).
  async function save(changes) {
    const apply = (row) => ({
      ...row,
      ...changes,
      status_name: statuses.find((s) => s.code === (changes.status ?? row.status))?.name ?? row.status_name,
    });
    setError('');
    setSaveState('saving');
    clearTimeout(savedTimer.current);
    try {
      await saveRow(t, apply, () => updateTitle(t.id, changes), onUpdated);
      setSaveState('saved');
      savedTimer.current = setTimeout(() => setSaveState(''), 2000);
    } catch (err) {
      setSaveState('');
      setError(err.message);
    }
  }

  function changeStatus(code) {
    const becomesWatched = code === 'watched' && t.status !== 'watched';
    save({
      status: code,
      // ugyanúgy, mint a szerkesztő ablakban: megnézettnél a mai nap, ha még nincs dátum
      watched_at: code === 'watched' ? t.watched_at ?? todayDate() : null,
      // megnézettre állításkor a "Letöltve" törlődik (az adatbázis-trigger is ezt teszi,
      // itt azért küldjük, hogy a pipa azonnal eltűnjön); Megnézve / Abbahagyva: a kiemelés is lekerül
      ...(becomesWatched && { is_downloaded: false }),
      ...unflag(t, code),
    });
  }

  return (
    <tr
      data-flip={flipKey}
      data-status={item ? item.status : t.status}
      data-release={release ? release.kind : undefined}
      data-draining={draining ? '' : undefined}
      data-img={t.backdrop_path ? '' : undefined}
      data-selected={picked ? '' : undefined}
      style={{ ...ambientStyle, ...(t.backdrop_path && { '--row-img': `url(${BACKDROP_BASE}${t.backdrop_path})` }) }}
      {...ambientData}
      {...prefetch}
    >
      <td className="col-pick">
        {/* a Shift a kattintás eseményén látszik (a change-én nem): Shift-kattintással tartomány az oldalon */}
        {bulk && (
          <input
            type="checkbox"
            aria-label={`Kijelölés – ${t.title}`}
            checked={picked}
            onChange={() => {}}
            onClick={(e) => bulk.toggle(t.id, e.shiftKey)}
          />
        )}
      </td>
      <td className="cell-title">
        <div className="row-title">
          {/* a borítóra kattintva a szerkesztő ablak (részletek, hasonló címek) – mint a kártyán */}
          <button
            type="button"
            className="thumb thumb-btn"
            aria-label={`${t.title} adatlapja`}
            title="Adatlap"
            onClick={(e) => onEdit(t, e.currentTarget)}
          >
            {t.poster_path && <img src={THUMB_BASE + t.poster_path} alt="" loading="lazy" />}
            {t.poster_path && draining && <img key={strike} className="drain-copy" src={THUMB_BASE + t.poster_path} alt="" />}
          </button>
          <div className="row-text">
            {/* legfeljebb 2 sorban; ha így sem fér ki, "…" és rámutatva a teljes cím (átnézés K6) */}
            <p className="row-name" title={t.title}>
              <span key={strike} className="strike" data-strike={strike ? '' : undefined}>
                {link ? (
                  <a href={link.href} target="_blank" rel="noopener noreferrer">
                    <Hl text={t.title} />
                  </a>
                ) : (
                  <Hl text={t.title} />
                )}
              </span>
            </p>
            {t.original_title && t.original_title !== t.title && (
              <p className="original" title={t.original_title}>
                <Hl text={t.original_title} />
              </p>
            )}
            <p className="meta">
              {item?.season > 0 && <span className="season-tag">{item.season}. évad</span>}
              {t.release_year && <span>{t.release_year}</span>}
              <span>{t.media_type === 'tv' ? 'Sorozat' : 'Film'}</span>
              <ImdbBadge title={t} />
              <CriticBadges title={t} />
              {release && <ReleaseBadge state={release} />}
            </p>
            <GenreList className="row-genres" genres={t.genres} />
            <div className="row-added">
              <p className="added">
                Hozzáadva: <time dateTime={t.created_at}>{formatDate(t.created_at)}</time>
              </p>
              {/* a franchise a „Hozzáadva” sor végén (átnézés K6, 2026-10-16: korábban saját oszlopban a cím mellett – a cím
                  1440 px-en így ~170 px-et kapott); üresen csak rámutatáskor látszik, de a helyét megtartja, így a sor
                  nem ugrik */}
              {/* keresésnél: ha a cím a franchise neve miatt illik, a franchise mezője kiemelve (terv-3 66) */}
              <div
                className={['franchise-field', !t.franchise_id && 'empty', searchHit?.has(t.id) && 'search-hit']
                  .filter(Boolean)
                  .join(' ')}
              >
                {!t.franchise_id && <span aria-hidden="true">Franchise</span>}
                <Lock on={readOnly}>
                  <FranchiseSelect
                    className="franchise-select"
                    label={`Franchise – ${t.title}`}
                    value={t.franchise_id}
                    franchises={franchises}
                    onChange={(id) => save({ franchise_id: id })}
                    onCreate={onCreateFranchise}
                    onDelete={onDeleteFranchise}
                    onRename={onRenameFranchise}
                  />
                </Lock>
              </div>
            </div>
            {error && (
              <p className="error small" role="alert">
                {error}
              </p>
            )}
          </div>
          {/* leírás: széles képernyőn a cím mellett, keskenyebben alatta (CSS); a teljes
              szöveg rámutatáskor látszik */}
          {t.overview && (
            <p className="row-overview" title={t.overview}>
              {t.overview}
            </p>
          )}
        </div>
      </td>

      {/* sorozatnál évadonként: a letöltött évadok és az évadcsík (az állapot ebből
          számolódik); évadok nélkül marad a kézi pipa és lenyíló */}
      <td className="col-check">
        {hasSeasons(t) ? (
          <SeasonDownloads title={t} />
        ) : (
          <input
            type="checkbox"
            aria-label={`Letöltve – ${t.title}`}
            checked={t.is_downloaded}
            disabled={readOnly}
            onChange={(e) => save({ is_downloaded: e.target.checked })}
          />
        )}
      </td>
      <td className="col-status">
        <Lock on={readOnly}>
          {hasSeasons(t) ? (
            <SeasonCell title={t} onUpdated={onUpdated} onError={setError} />
          ) : (
            <select
              aria-label={`Állapot – ${t.title}`}
              value={t.status}
              onChange={(e) => changeStatus(e.target.value)}
            >
              {/* az "Abbahagyva" csak sorozatnál */}
              {statuses
                .filter((s) => s.code !== DROPPED_STATUS || t.media_type === 'tv' || t.status === s.code)
                .map((s) => (
                  <option key={s.code} value={s.code}>
                    {/* az alapállapot üresen jelenik meg */}
                    {s.code === DEFAULT_STATUS ? '' : s.name}
                  </option>
                ))}
            </select>
          )}
        </Lock>
      </td>
      <td className="col-mama">
        {/* sorozatnál és franchise-os címnél üres cella, csak a meglévő érték látszik (terv-3 58) */}
        {mamaApplies(t) && (
          <select
            aria-label={`Mama – ${t.title}`}
            className={t.mama_status ? 'mama-set' : undefined}
            disabled={readOnly}
            value={t.mama_status ?? ''}
            onChange={(e) => save({ mama_status: e.target.value || null })}
          >
            <option value=""></option>
            {MAMA_OPTIONS.map((o) => (
              <option key={o.code} value={o.code}>
                {o.name}
              </option>
            ))}
          </select>
        )}
      </td>
      <td className="col-rating">
        <Lock on={readOnly}>
          <div className="rating-field">
            <StarRating
              // a tétel kulcsa: nézési sorrendben egy sorozat évadonként külön sor – a csillagaik
              // ne legyenek egy rádiócsoport (kódaudit #23)
              name={`rating-${flipKey ?? t.id}`}
              label={`Értékelés – ${t.title}`}
              value={t.my_rating}
              onChange={(n) => save({ my_rating: n })}
            />
            <span className="rating-number">{t.my_rating ? `${t.my_rating}/10` : ''}</span>
          </div>
        </Lock>
      </td>
      <td className="col-actions">
        {/* a mentés állapota képernyőolvasónak (a változás a vezérlőkön látszik) */}
        <p className="save-state sr-only" aria-live="polite">
          {saveState === 'saving' ? 'Mentés…' : saveState === 'saved' ? 'Mentve' : ''}
        </p>
        {/* azonnal lekerül; 8 mp-ig visszavonható (a sávban) */}
        <button
          type="button"
          className="icon-btn"
          aria-label={`Törlés – ${t.title}`}
          title="Törlés (8 mp-ig visszavonható)"
          disabled={readOnly}
          onClick={() => onDelete(t)}
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          </svg>
        </button>
      </td>
    </tr>
  );
}
