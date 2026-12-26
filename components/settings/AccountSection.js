'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { useHoldEscape } from '@/lib/useHoldEscape';
import { signInErrorKind } from '@/lib/authErrors';
import { signOut, signOutEverywhere } from '@/lib/offline';
import { ActionRow, Unavailable, useSectionGuard } from '@/components/settings/parts';

const MIN_LENGTH = 8;

// a jelenlegi jelszó ellenőrzésének hibaszövegei (lib/authErrors.js signInErrorKind szerint)
const CHECK_ERRORS = {
  offline: 'Nem sikerült elérni a szervert. Ellenőrizd az internetkapcsolatot, és próbáld újra.',
  rate: 'Túl sok próbálkozás. Várj néhány percet, és próbáld újra.',
  invalid: 'A jelenlegi jelszó nem jó. Írd be újra.',
  other: 'A jelenlegi jelszót most nem sikerült ellenőrizni. Próbáld újra néhány perc múlva.',
};

// a jelenlegi jelszó ellenőrzése egy külön, semmit nem tároló klienssel: így a bejelentkezett
// munkamenet (és a token) nem cserélődik, és a lap nem kap „SIGNED_IN” eseményt;
// hibánál a hiba szövege (null: jó a jelszó)
async function checkPassword(email, password) {
  const probe = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: 'filmlista-jelszo-ellenorzes' },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (error) return CHECK_ERRORS[signInErrorKind(error)];
  await probe.auth.signOut({ scope: 'local' }); // az ellenőrző munkamenet ne maradjon élve
  return null;
}

// a Supabase hibái magyarul (a kódjuk szerint)
function updateMessage(error) {
  switch (error.code) {
    case 'same_password':
      return 'Az új jelszó ugyanaz, mint a mostani. Adj meg egy másikat.';
    case 'weak_password':
      return 'Az új jelszó túl gyenge. Adj meg hosszabbat, betűkkel és számokkal.';
    case 'reauthentication_needed':
      return 'A jelszócseréhez a Supabase most e-mailes megerősítést kér, ezt az app nem tudja kezelni. Szólj Claude-nak.';
    default:
      return `Nem sikerült menteni az új jelszót (${error.message}). Ellenőrizd az internetkapcsolatot, és próbáld újra.`;
  }
}

// A Beállítások „Fiók” szakasza (terv-3 156): „Jelszó módosítása” (terv-3 27, korábban saját ablak a fejléc
// e-mail-címéről és a ⋮ menüből – az e-mail-cím most ezt a szakaszt nyitja): jelenlegi jelszó, új jelszó kétszer → előbb
// ellenőrző belépés a jelenlegivel, utána `updateUser`. Elfelejtett jelszó nincs (Norbi döntése, 2026-10-08). Ha már
// beírt új jelszót, a Beállítások kikattintásra nem zár (a beírt jelszavak ne vesszenek el egy félrekattintástól; a
// „Bezárás” ugyanígy); az Esc zár – kivéve mentés közben: akkor a csere végbemenne visszajelzés nélkül (átnézés 3, R6).
// Alatta a „Kilépés”: ezen az eszközön (terv-3 174.3 – telefonon csak itt, a fejlécben nincs hely rá; megerősítés nélkül,
// net nélkül is – akkor helyben lép ki), és mindenhol (terv-3 158.2): megerősítés után a fiók minden munkamenete megszűnik
// (lib/offline.js signOutEverywhere); a megerősítésnél a Beállítások kikattintásra nem zár, kilépés közben semmi nem zárja.
export default function AccountSection({ ctx, guard }) {
  const { email, readOnly } = ctx;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [leave, setLeave] = useState(null); // kilépés mindenhol: null | 'confirm' | 'busy'
  const [leaveError, setLeaveError] = useState('');
  // csak az új jelszó számít beírtnak: a „Jelenlegi jelszó” mezőt a böngésző jelszókezelője magától kitölti (az első
  // kattintáskor – a „Bezárás”-ra is – adja át az értéket), és akkor az ablak semmivel nem zárult volna
  useSectionGuard(guard, {
    canClose: () => !busy && leave === null && (done || readOnly || !(next || again)), // net nélkül az űrlap nem látszik
    busy: busy || leave === 'busy',
  });
  useHoldEscape(busy || leave === 'busy'); // mentés / kilépés közben a második Esc sem zárja (K2.4)

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (next.length < MIN_LENGTH) return setError(`Az új jelszó legalább ${MIN_LENGTH} karakter legyen.`);
    if (next !== again) return setError('A két új jelszó nem egyezik. Írd be újra mindkettőt.');
    if (next === current) return setError('Az új jelszó ugyanaz, mint a mostani. Adj meg egy másikat.');
    setBusy(true);
    try {
      const wrong = await checkPassword(email, current);
      if (wrong) {
        setError(wrong);
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) {
        setError(updateMessage(error));
        return;
      }
      setCurrent('');
      setNext('');
      setAgain('');
      setDone(true);
    } catch {
      setError('Nem sikerült menteni az új jelszót. Ellenőrizd az internetkapcsolatot, és próbáld újra.');
    } finally {
      setBusy(false);
    }
  }

  async function leaveEverywhere() {
    setLeave('busy');
    setLeaveError('');
    try {
      await signOutEverywhere(); // sikerre a lap a belépési oldalra vált (SIGNED_OUT)
    } catch (err) {
      setLeaveError(err.message);
      setLeave('confirm');
    }
  }

  return (
    <>
      <section className="appearance-part password-part" aria-labelledby="password-title">
        <h3 id="password-title">Jelszó módosítása</h3>
        {readOnly ? (
          <Unavailable why="Net nélkül nem érhető el – ha visszajön a net, itt módosíthatod.">
            <p className="appearance-hint">{email}</p>
          </Unavailable>
        ) : done ? (
          <p role="status" className="password-done">
            A jelszavad megváltozott. Legközelebb már az újjal lépj be.
          </p>
        ) : (
          <form className="password-form" onSubmit={handleSubmit}>
            <p className="appearance-hint">
              {email} · az új jelszó legalább {MIN_LENGTH} karakter legyen.
            </p>
            {/* a böngésző jelszókezelője ebből tudja, melyik fiókhoz menti az új jelszót */}
            <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
            <label>
              Jelenlegi jelszó
              <input
                type="password"
                autoComplete="current-password"
                required
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            </label>
            <label>
              Új jelszó
              <input
                type="password"
                autoComplete="new-password"
                required
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </label>
            <label>
              Új jelszó még egyszer
              <input
                type="password"
                autoComplete="new-password"
                required
                value={again}
                onChange={(e) => setAgain(e.target.value)}
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="folder-buttons">
              <button type="submit" className="primary" disabled={busy}>
                {busy ? 'Mentés…' : 'Jelszó mentése'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="appearance-part sign-out-part" aria-labelledby="sign-out-title">
        <h3 id="sign-out-title">Kilépés</h3>
        <div className="settings-actions">
          <ActionRow
            icon="logout"
            title="Kilépés ezen az eszközön"
            description="Csak itt lépsz ki, a többi eszközön belépve maradsz."
            button="Kilépés"
            // jelszó mentése közben nem: a csere visszajelzés nélkül menne végbe
            onClick={() => !busy && leave !== 'busy' && signOut()}
          />
          {leave ? (
            <div className="settings-confirm">
              <p>
                Minden eszközön kilépsz – ezen most, a többin legfeljebb egy órán belül. Utána mindenhol újra be kell
                lépned.
              </p>
              {leaveError && (
                <p className="error" role="alert">
                  {leaveError}
                </p>
              )}
              <span className="settings-confirm-actions">
                <button
                  type="button"
                  className="ghost"
                  autoFocus
                  disabled={leave === 'busy'}
                  onClick={() => {
                    setLeave(null);
                    setLeaveError('');
                  }}
                >
                  Mégse
                </button>
                <button type="button" className="danger" disabled={leave === 'busy'} onClick={leaveEverywhere}>
                  {leave === 'busy' ? 'Kilépés…' : 'Kilépés mindenhol'}
                </button>
              </span>
            </div>
          ) : (
            <ActionRow
              icon="logout"
              title="Kilépés mindenhol"
              description="Ha egy idegen gépen bent maradtál: a számítógépen, a telefonon és mindenhol kilép – ezen az eszközön azonnal, a többin legfeljebb egy órán belül."
              button="Kilépés mindenhol…"
              unavailable={readOnly ? 'Net nélkül nem érhető el' : null}
              onClick={() => setLeave('confirm')}
            />
          )}
        </div>
      </section>
    </>
  );
}
