'use client';

import { useSlidingThumb } from '@/lib/useSlidingThumb';
import { GRID_ROWS, LIST_ROWS, PHONE_TITLES, setPageSize, usePageSizes } from '@/lib/pageSize';

// kapcsolócsoport (mint a Kinézet témaválasztója): kattintásra érvényes és mentődik
function Choice({ label, options, value, onPick, text = (o) => `${o}` }) {
  const thumb = useSlidingThumb();
  return (
    <div className="role-switch sliding settings-choice" ref={thumb} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onPick(o)}>
          {text(o)}
        </button>
      ))}
    </div>
  );
}

// A Beállítások „Lista” szakasza (terv-3 156.3; látványterv: TERV.md 156): hány cím látszik egy oldalon – asztalon a
// rácsnézet sorainak száma (az oszlopszám az ablak szélességétől függ – ctx.gridColumns, a fő lista méri) és a
// listanézet sorai; telefonon a címek száma. Eszközönként (lib/pageSize.js), a lista a háttérben rögtön igazodik.
export default function ListSection({ ctx }) {
  const { phone, gridColumns } = ctx;
  const sizes = usePageSizes();

  return (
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
            <Choice label="Címek egy oldalon, telefonon" options={PHONE_TITLES} value={sizes.phone} onPick={(n) => setPageSize('phone', n)} />
          </div>
        ) : (
          <>
            <div className="settings-row">
              <span className="settings-row-text">
                <b>Rácsnézet</b>
                <span className="appearance-hint">
                  Most <b>{gridColumns * sizes.grid} cím</b> ({gridColumns} oszlop × {sizes.grid} sor) – az oszlopok száma az
                  ablak szélességétől függ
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
                <span className="appearance-hint">Ennyi sor egy oldalon (a listanézet legalább 1400 képpont széles ablakban van)</span>
              </span>
              <Choice label="Sorok egy oldalon, listanézetben" options={LIST_ROWS} value={sizes.list} onPick={(n) => setPageSize('list', n)} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
