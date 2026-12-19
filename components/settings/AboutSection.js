'use client';

import { ActionRow } from '@/components/settings/parts';

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev';
const BUILT = process.env.NEXT_PUBLIC_APP_BUILT;

const builtText = () =>
  BUILT
    ? new Date(BUILT).toLocaleString('hu-HU', {
        timeZone: 'Europe/Budapest',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

// az adatforrások (a lábléc forrásmegjelölése – SiteFooter – marad, ez a részletesebb leírás)
const SOURCES = [
  {
    name: 'TMDB',
    href: 'https://www.themoviedb.org/',
    text: 'Címek, leírások, borítók, évadok, szereplők, ajánlások. Ez az alkalmazás a TMDB API-t használja, de a TMDB nem támogatja és nem tanúsítja.',
  },
  { name: 'JustWatch', href: 'https://www.justwatch.com/hu', text: 'Hol nézhető – a TMDB-n át' },
  { name: 'IMDb', href: 'https://developer.imdb.com/non-commercial-datasets/', text: 'Értékelések – az IMDb napi adatfájljából' },
  { name: 'OMDb', href: 'https://www.omdbapi.com/', text: 'Metacritic-pontszám' },
];

// A Beállítások „Névjegy” szakasza (terv-3 158.3, látványterv: TERV.md 158): a futó változat (a commit eleje, helyben
// „fejlesztői”) és a kiadás ideje (next.config.mjs – a build ideje), az adatforrások, és innen is nyílik a
// Felhasználói leírás és a Hibák (a Beállítások bezárul, utána nyílik az ablak – ctx.openAfter, Watchlist). A Hibák
// net nélkül és üres naplónál tiltva (a ⋮ menüben ilyenkor nincs is).
export default function AboutSection({ ctx }) {
  const { readOnly, errorInfo, openAfter, close } = ctx;
  const built = builtText();
  const open = (name) => {
    openAfter(name);
    close();
  };
  return (
    <>
      <section className="appearance-part about-version" aria-labelledby="about-title">
        <h3 id="about-title">Filmlista</h3>
        <p>
          <b>Verzió: {VERSION === 'dev' ? 'fejlesztői (helyi)' : VERSION.slice(0, 7)}</b>
        </p>
        <p className="appearance-hint">
          {built ? `Kiadva: ${built}. ` : ''}Ha új változat jelenik meg, az app szól („Frissült az app”).
        </p>
      </section>

      <section className="appearance-part" aria-labelledby="about-sources">
        <h3 id="about-sources">Adatforrások</h3>
        <ul className="about-sources">
          {SOURCES.map((s) => (
            <li key={s.name}>
              <a href={s.href} target="_blank" rel="noopener noreferrer">
                {s.name}
              </a>
              <span className="appearance-hint">{s.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="appearance-part" aria-labelledby="about-help">
        <h3 id="about-help">Segítség</h3>
        <div className="settings-actions">
          <ActionRow
            icon="book"
            title="Felhasználói leírás"
            description="Minden funkció, képekkel"
            button="Megnyitás"
            onClick={() => open('manual')}
          />
          <ActionRow
            icon="alert"
            title="Hibák"
            description={
              errorInfo.total > 0
                ? `${errorInfo.total} naplózott hiba${errorInfo.unseen > 0 ? `, ebből ${errorInfo.unseen} új` : ''} – nálad vagy Mamánál`
                : 'Ami a böngészőben elromlik (nálad vagy Mamánál), itt látszik, másolható leírással'
            }
            button="Megnyitás"
            unavailable={readOnly ? 'Net nélkül nem érhető el' : errorInfo.total === 0 ? 'Most nincs naplózott hiba' : null}
            onClick={() => open('errors')}
          />
        </div>
      </section>
    </>
  );
}
