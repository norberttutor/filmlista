'use client';

import { useId } from 'react';
import { useSlidingThumb } from '@/lib/useSlidingThumb';
import { PALETTES, setPalette, setTheme, usePalette, useTheme } from '@/lib/theme';
import { setMotion, useMotion } from '@/lib/motion';
import { Why } from '@/components/settings/parts';

const THEMES = [
  { id: 'dark', name: 'Sötét' },
  { id: 'light', name: 'Világos' },
  { id: 'oled', name: 'OLED' }, // tiszta fekete (terv-3 148)
  { id: 'teka', name: 'Videotéka' },
];

const TICK = (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

// A Beállítások „Kinézet” szakasza (korábban saját ablak a ⋮ menüből – terv-3 142, Norbi választása a látványterv után,
// 2026-10-27, https://claude.ai/artifact/R9NdMJkGoaWPKbghm8dvWx): a téma (sötét / világos / OLED / videotéka) és a
// színpár; mindkettő kattintásra érvényes és mentődik (lib/theme.js), a lap a háttérben rögtön átszíneződik. A tékának
// saját színei vannak: ott a színpár nem választható (a választás megmarad a sötéthez / világoshoz). A színpárok
// soronként: név, leírás és kis minta a pár színeivel (terv-3 157, „B” – https://claude.ai/artifact/2b1usFFM9P3WooXHq2cCVz).
// Alul a „Mozgás”: az animációk Be / Ki (terv-3 158.1).
export default function AppearanceSection() {
  const theme = useTheme();
  const palette = usePalette();
  const themeThumb = useSlidingThumb();
  const paletteThumb = useSlidingThumb();
  const teka = theme === 'teka';

  return (
    <>
      <section className="appearance-part" aria-labelledby="appearance-theme">
        <h3 id="appearance-theme">Téma</h3>
        <div className="role-switch sliding appearance-themes" ref={themeThumb} role="group" aria-labelledby="appearance-theme">
          {THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
      </section>

      <section className="appearance-part" aria-labelledby="appearance-palette">
        <h3 id="appearance-palette">Színpár</h3>
        <p className="appearance-hint" id="appearance-palette-hint">
          {teka
            ? 'A videotéka-témának saját színei vannak. A színpár a sötét és a világos témában érvényes.'
            : 'A gombok, a neonfelirat és a saját jelöléseid (csillagok, Mama) színe.'}
        </p>
        <div
          className="palette-pick sliding"
          ref={paletteThumb}
          role="group"
          aria-labelledby="appearance-palette"
          aria-describedby="appearance-palette-hint"
        >
          {PALETTES.map((p) => {
            const light = theme === 'light';
            const [accent, neon, own] = p.colors[light ? 'light' : 'dark'];
            const look = { '--pa': accent, '--pn': neon, '--ps': own, '--pi': light ? '#ffffff' : p.ink };
            return (
              <button key={p.id} type="button" aria-pressed={palette === p.id} disabled={teka} onClick={() => setPalette(p.id)}>
                <span className="palette-check" aria-hidden="true">
                  {TICK}
                </span>
                <span className="palette-text">
                  <b className="palette-name">{p.name}</b>
                  <span className="palette-desc">{p.description}</span>
                </span>
                {/* kis minta a pár színeivel: a neonfelirat két csöve, egy fő gomb, a saját jelölések */}
                <span className="palette-sample" style={look} aria-hidden="true">
                  <span className="palette-neon">
                    <span>Megnézendő filmek</span> <span>és sorozatok</span>
                  </span>
                  <span className="palette-marks">
                    <span className="palette-btn">Hozzáadás</span>
                    <span className="palette-stars">
                      ★★★★<span>★</span>
                    </span>
                    <span className="palette-mama">Mama</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <MotionPart />
    </>
  );
}

// „Mozgás” (terv-3 158.1, látványterv: TERV.md 158): az animációk Be / Ki ezen az eszközön (lib/motion.js). Ha a
// rendszer kevesebb mozgást kér, a kapcsoló tiltva, és megmondja, miért (a mentett választás megmarad).
function MotionPart() {
  const { on, system } = useMotion();
  const thumb = useSlidingThumb();
  const whyId = useId();
  return (
    <section className="appearance-part" aria-labelledby="appearance-motion">
      <h3 id="appearance-motion">Mozgás</h3>
      <div className="settings-rows">
        <div className="settings-row" aria-disabled={system ? 'true' : undefined}>
          <span className="settings-row-text">
            <b>Animációk</b>
            {system ? (
              <Why id={whyId}>
                A gépeden be van kapcsolva a „Kevesebb mozgás” (Windows: Akadálymentesség → Vizuális effektusok), ezért
                az app nem animál.
              </Why>
            ) : (
              <span className="appearance-hint">
                Átmenetek, a borító átsiklása az adatlapra, a neonfelirat felvillanása. Kikapcsolva minden azonnal vált –
                ezen az eszközön.
              </span>
            )}
          </span>
          <div
            className="role-switch sliding settings-choice settings-onoff"
            ref={thumb}
            role="group"
            aria-label="Animációk"
            aria-describedby={system ? whyId : undefined}
          >
            {[
              [true, 'Be'],
              [false, 'Ki'],
            ].map(([value, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={(system ? false : on) === value}
                aria-disabled={system ? 'true' : undefined}
                onClick={() => !system && setMotion(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
