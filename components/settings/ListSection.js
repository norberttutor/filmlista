'use client';

import { useSlidingThumb } from '@/lib/useSlidingThumb';
import { GRID_ROWS, LIST_ROWS, PHONE_TITLES, setPageSize, usePageSizes } from '@/lib/pageSize';
import { DENSITIES, setDensity, useDensity } from '@/lib/density';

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

// kapcsolócsoport (mint a Kinézet témaválasztója): kattintásra érvényes és mentődik
function Choice({ label, options, value, onPick, text = (o) => `${o}`, className = '' }) {
  const thumb = useSlidingThumb();
  return (
    <div className={`role-switch sliding settings-choice ${className}`} ref={thumb} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onPick(o)}>
          {text(o)}
        </button>
      ))}
    </div>
  );
}

// A Beállítások „Lista” szakasza (terv-3 156.3–156.4; látványterv: TERV.md 156): a sűrűség (lib/density.js) és hány cím
// látszik egy oldalon – asztalon a rácsnézet sorainak száma (az oszlopszám az ablak szélességétől és a sűrűségtől függ –
// ctx.gridColumns, a fő lista méri) és a listanézet sorai; telefonon a címek száma. Eszközönként (lib/pageSize.js), a
// lista a háttérben rögtön igazodik.
export default function ListSection({ ctx }) {
  const { phone, gridColumns } = ctx;
  const sizes = usePageSizes();
  const density = useDensity();

  return (
    <>
      <section className="appearance-part" aria-labelledby="list-density">
        <h3 id="list-density">Sűrűség</h3>
        <p className="appearance-hint">
          Mennyire szorosan álljanak a címek – a rácsban és a listában is. Sűrűn a másodlagos sorok (eredeti cím,
          műfajok, leírás, „Hozzáadva”) elmaradnak; az adatlapon minden látszik.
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
    </>
  );
}
