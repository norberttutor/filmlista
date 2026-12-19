'use client';

import { useSlidingThumb } from '@/lib/useSlidingThumb';
import { PALETTES, setPalette, setTheme, usePalette, useTheme } from '@/lib/theme';

const THEMES = [
  { id: 'dark', name: 'Sötét' },
  { id: 'light', name: 'Világos' },
  { id: 'oled', name: 'OLED' }, // tiszta fekete (terv-3 148)
  { id: 'teka', name: 'Videotéka' },
];

// A Beállítások „Kinézet” szakasza (korábban saját ablak a ⋮ menüből – terv-3 142, Norbi választása a látványterv után,
// 2026-10-27, https://claude.ai/artifact/R9NdMJkGoaWPKbghm8dvWx): a téma (sötét / világos / OLED / videotéka) és a
// színpár; mindkettő kattintásra érvényes és mentődik (lib/theme.js), a lap a háttérben rögtön átszíneződik. A tékának
// saját színei vannak: ott a színpár nem választható (a választás megmarad a sötéthez / világoshoz).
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
          {PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={palette === p.id}
              disabled={teka}
              title={p.description}
              onClick={() => setPalette(p.id)}
            >
              <span className="palette-dots" aria-hidden="true">
                {p.dots[theme === 'light' ? 'light' : 'dark'].map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
              {p.name}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
