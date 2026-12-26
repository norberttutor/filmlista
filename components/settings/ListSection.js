'use client';

import { useId, useState } from 'react';
import { GRID_ROWS, LIST_ROWS, PHONE_TITLES, setPageSize, usePageSizes } from '@/lib/pageSize';
import { DENSITIES, setDensity, useDensity } from '@/lib/density';
import { saveUserSettings } from '@/lib/userSettings';
import { DEFAULT_FILTERS, sameFilters } from '@/components/list/listFilters';
import { Choice, Why } from '@/components/settings/parts';

// a sűrűség kis ábrái: 3 × 3, 2 × 2 és 1 × 2 téglalap (látványterv)
const DENSITY_ICONS = {
  suru: [
    [3, 3, 4.5, 5],
    [9.75, 3, 4.5, 5],
    [16.5, 3, 4.5, 5],
    [3, 10, 4.5, 5],
    [9.75, 10, 4.5, 5],
    [16.5, 10, 4.5, 5],
    [3, 17, 4.5, 4],
    [9.75, 17, 4.5, 4],
    [16.5, 17, 4.5, 4],
  ],
  alap: [
    [3, 3, 7.5, 8],
    [13.5, 3, 7.5, 8],
    [3, 14, 7.5, 7],
    [13.5, 14, 7.5, 7],
  ],
  tagas: [
    [3, 3, 18, 8],
    [3, 14, 18, 7],
  ],
};

function DensityIcon({ id }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      {DENSITY_ICONS[id].map(([x, y, w, h]) => (
        <rect key={x + '-' + y} x={x} y={y} width={w} height={h} rx={id === 'suru' ? 1 : id === 'alap' ? 1.5 : 2} />
      ))}
    </svg>
  );
}

// A Beállítások „Lista” szakasza (terv-3 156.3–156.4; látványterv: TERV.md 156): a sűrűség (lib/density.js) és hány cím
// látszik egy oldalon – asztalon a rácsnézet sorainak száma (az oszlopszám az ablak szélességétől és a sűrűségtől függ –
// ctx.gridColumns, a fő lista méri) és a listanézet sorai; telefonon a címek száma. Eszközönként (lib/pageSize.js), a
// lista a háttérben rögtön igazodik. Alul az alapszűrő (terv-3 158.7 – felhasználónként, minden eszközön).
export default function ListSection({ ctx }) {
  const { phone, gridColumns } = ctx;
  const sizes = usePageSizes();
  const density = useDensity();

  return (
    <>
      <section className="appearance-part" aria-labelledby="list-density">
        <h3 id="list-density">Sűrűség</h3>
        <p className="appearance-hint">
          Mennyire szorosan álljanak a címek – a rácsban és a listában is. Sűrűn csak a legfontosabb adatok látszanak,
          Tágasan a borítók alatt a teljes szöveg, a felvétel napjával együtt.
        </p>
        <Choice
          label="Sűrűség"
          className="settings-density"
          options={DENSITIES.map((d) => d.id)}
          value={density}
          onPick={setDensity}
          text={(id) => (
            <>
              <DensityIcon id={id} />
              {DENSITIES.find((d) => d.id === id).label}
            </>
          )}
        />
      </section>
      <section className="appearance-part" aria-labelledby="list-pages">
        <h3 id="list-pages">Címek egy oldalon</h3>
        <p className="appearance-hint">
          {phone ? 'Ezen a telefonon – a számítógépen külön állítod.' : 'Ezen a gépen – a telefonon külön állítod.'}
        </p>
        <div className="settings-rows">
          {phone ? (
            <div className="settings-row">
              <span className="settings-row-text">
                <b>Telefonon</b>
                <span className="appearance-hint">A 24, 36 és 48 cím mindig teli sorokat ad a rácsban.</span>
              </span>
              <Choice
                label="Címek egy oldalon, telefonon"
                options={PHONE_TITLES}
                value={sizes.phone}
                onPick={(n) => setPageSize('phone', n)}
              />
            </div>
          ) : (
            <>
              <div className="settings-row">
                <span className="settings-row-text">
                  <b>Rácsnézet</b>
                  <span className="appearance-hint">
                    Most <b>{gridColumns * sizes.grid} cím</b> ({gridColumns} oszlop × {sizes.grid} sor) – az oszlopok
                    száma az ablak szélességétől és a sűrűségtől függ
                  </span>
                </span>
                <Choice
                  label="Sorok egy oldalon, rácsnézetben"
                  options={GRID_ROWS}
                  value={sizes.grid}
                  onPick={(n) => setPageSize('grid', n)}
                  text={(n) => `${n} sor`}
                />
              </div>
              <div className="settings-row">
                <span className="settings-row-text">
                  <b>Listanézet</b>
                  <span className="appearance-hint">
                    Ennyi sor egy oldalon (a listanézet legalább 1400 képpont széles ablakban van)
                  </span>
                </span>
                <Choice
                  label="Sorok egy oldalon, listanézetben"
                  options={LIST_ROWS}
                  value={sizes.list}
                  onPick={(n) => setPageSize('list', n)}
                />
              </div>
            </>
          )}
        </div>
      </section>
      <DefaultFilterPart ctx={ctx} />
    </>
  );
}

// „Alapszűrő” (terv-3 158.7; látványterv: TERV.md 158): induláskor és a ↺ Alaphelyzet után ez áll be. „A mostani szűrők
// legyenek az alap” – a lista mostani szűrői (keresés közben és franchise-ra szűrve nem: azok nem lehetnek alap),
// „Vissza az eredetire” – a régi alap (DEFAULT_FILTERS). A saját alap user_settings.default_filters (az eredetivel
// egyezőnél NULL). Net nélkül tiltva.
function DefaultFilterPart({ ctx }) {
  const { listFilters: lf, readOnly } = ctx;
  const own = !sameFilters(lf.defaults, DEFAULT_FILTERS);
  const [error, setError] = useState('');
  const whyId = useId();
  const blocked = readOnly
    ? 'Net nélkül nem módosítható'
    : lf.searching
      ? 'Keresés közben nem – töröld a keresést, és állítsd be a szűrőket'
      : lf.franchiseChosen
        ? 'Franchise-ra szűrt lista nem lehet az alap – válaszd a „Franchise nélkül” vagy az „Összes” franchise-t'
        : sameFilters(lf.filters, lf.defaults)
          ? 'A lista most is az alapszűrőn áll'
          : null;

  function save(value) {
    setError('');
    saveUserSettings({ default_filters: value }).catch((err) => setError(err.message));
  }

  return (
    <section className="appearance-part" aria-labelledby="list-defaults">
      <h3 id="list-defaults">Alapszűrő</h3>
      <p className="appearance-hint">
        Induláskor és a „↺ Alaphelyzet” után ez áll be – minden eszközödön. Franchise-ra szűrt lista nem lehet az alap.
      </p>
      <div className="filter-defaults">
        <span className="filter-defaults-head">
          <b>Most ez áll be</b>
          <span className="filter-defaults-tag">{own ? 'Saját' : 'Eredeti'}</span>
        </span>
        <ul className="filter-defaults-chips" aria-label="Az alapszűrő">
          {lf.describe(lf.defaults).map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {own && <span className="appearance-hint">Az eredeti: {lf.describe(DEFAULT_FILTERS).join(' · ')}</span>}
      </div>
      {blocked && <Why id={whyId}>{blocked}</Why>}
      <div className="folder-buttons">
        <button
          type="button"
          className="ghost"
          aria-disabled={blocked ? 'true' : undefined}
          aria-describedby={blocked ? whyId : undefined}
          onClick={() => !blocked && save(sameFilters(lf.filters, DEFAULT_FILTERS) ? null : { ...lf.filters })}
        >
          A mostani szűrők legyenek az alap
        </button>
        {own && (
          <button
            type="button"
            className="ghost"
            aria-disabled={readOnly ? 'true' : undefined}
            onClick={() => !readOnly && save(null)}
          >
            Vissza az eredetire
          </button>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
