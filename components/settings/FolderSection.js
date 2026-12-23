'use client';

import { useState } from 'react';
import { useHoldEscape } from '@/lib/useHoldEscape';
import { checkedText } from '@/lib/downloadFolder';
import { Unavailable, useSectionGuard } from '@/components/settings/parts';

const FOLDER = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

const ABOUT =
  'Filmenként egy almappát vár, ahogy az ncore-ról letöltöd. Az új filmet a listádon Letöltöttnek jelölöm; ha egy mappa eltűnik, megkérdezem, megnézted-e. A sorozatok mappáit kihagyom.';

// A Beállítások „Letöltési mappa” szakasza (terv-3 151, korábban saját ablak a ⋮ menüből – látványterv:
// https://claude.ai/artifact/TGU83bVQHr2gs5qmbSmfM2): a figyelt mappa neve + „Másik mappa”, az utolsó ellenőrzés és a
// számok, „Ellenőrzés most”, „Figyelés kikapcsolása” (megerősítéssel). Mappa nélkül „Mappa kiválasztása”. Ha a böngésző
// nem engedi olvasni (a tartós engedély elveszett), „Engedély kérése” – magától soha nem kérdez. Telefonon, nem Chrome-
// szerű böngészőben és net nélkül tiltva, magyarázattal. folder: useDownloadFolder
export default function FolderSection({ ctx, guard }) {
  const { folder, readOnly, phone } = ctx;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false); // mappaválasztás / -váltás / kikapcsolás folyamatban
  const [message, setMessage] = useState(null); // hiba az ablakon belül (a sáv az ablak fölött nem kattintható)
  const [notice, setNotice] = useState(null); // a kikapcsolás visszajelzése
  const why = phone
    ? 'Csak számítógépen, Chrome-ban – a telefon böngészője nem tud mappát figyelni.'
    : !folder.supported
      ? 'Ez a böngésző nem tud mappát figyelni – számítógépen, Chrome-ban működik.'
      : readOnly
        ? 'Net nélkül nem érhető el – ha visszajön a net, itt állíthatod.'
        : null;
  // (ha a megerősítés közben megy el a net, a kérdés nem látszik – olyankor zárható)
  useSectionGuard(guard, { canClose: () => !busy && (!confirming || Boolean(why)), busy });
  useHoldEscape(busy);

  async function run(fn) {
    setBusy(true);
    setMessage(null);
    setNotice(null);
    try {
      return await fn();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (why)
    return (
      <section className="appearance-part folder-part" aria-labelledby="folder-where">
        <h3 id="folder-where">Mappa</h3>
        <Unavailable why={why}>
          <p className="appearance-hint">
            {folder.folderName && !phone
              ? `Figyelt mappa: ${folder.folderName}.`
              : 'A számítógépen beállított mappa alapján a Letöltve jelölés itt is látszik.'}
          </p>
        </Unavailable>
      </section>
    );

  if (!folder.handle)
    return (
      <>
        <section className="appearance-part folder-part" aria-labelledby="folder-where">
          <h3 id="folder-where">Mappa</h3>
          <p className="appearance-hint">
            Válaszd ki, hol vannak a letöltött filmjeid – a Letöltve jelölés magától frissül. Csak ezen a gépen figyelem.
          </p>
          <div className="folder-buttons">
            <button type="button" className="ghost" aria-disabled={busy || undefined} onClick={() => !busy && run(folder.choose)}>
              {busy ? 'Kiválasztás…' : 'Mappa kiválasztása'}
            </button>
          </div>
          {notice && <p role="status">{notice}</p>}
          {message && (
            <p className="folder-warn" role="alert">
              {message}
            </p>
          )}
        </section>
        <p className="appearance-hint">{ABOUT}</p>
      </>
    );

  const { info, permission } = folder;
  const granted = permission === 'granted';

  return (
    <>
      <section className="appearance-part folder-part" aria-labelledby="folder-where">
        <h3 id="folder-where">Mappa</h3>
        <div className="folder-row">
          <span className="folder-name">
            {FOLDER}
            {folder.folderName}
          </span>
          <button type="button" className="ghost" aria-disabled={busy || undefined} onClick={() => !busy && run(folder.choose)}>
            Másik mappa
          </button>
        </div>
        <p className="appearance-hint">
          Csak ezen a gépen figyelem – a többin a Letöltve jelölés ugyanígy látszik, de kézzel állítható.
        </p>
      </section>

      <section className="appearance-part" aria-labelledby="folder-state">
        <h3 id="folder-state">Állapot</h3>
        {!granted ? (
          <>
            <p className="folder-warn">
              A böngésző most nem engedi olvasni a mappát, ezért nem figyelem. Engedélyezd egyszer, utána újra magától
              megy.
            </p>
            <div className="folder-buttons">
              <button type="button" className="ghost" aria-disabled={busy || undefined} onClick={() => !busy && run(folder.grant)}>
                Engedély kérése
              </button>
            </div>
          </>
        ) : (
          <>
            {info ? (
              <ul className="folder-facts">
                <li>
                  Ellenőrizve: <b>{checkedText(info.checkedAt)}</b> (az app megnyitásakor)
                </li>
                <li>
                  <b>{info.films}</b> filmmappa · <b>{info.onList}</b> a listádon · <b>{info.waiting}</b> döntésre vár
                </li>
                {info.tv > 0 && (
                  <li>
                    <b>{info.tv}</b> sorozatmappa kihagyva
                  </li>
                )}
              </ul>
            ) : (
              <p className="appearance-hint">Még nem ellenőriztem.</p>
            )}
            {folder.error && (
              <p className="folder-warn" role="alert">
                {folder.error}
              </p>
            )}
          </>
        )}
        {message && (
          <p className="folder-warn" role="alert">
            {message}
          </p>
        )}
        {confirming ? (
          <div className="folder-confirm" role="group" aria-label="Figyelés kikapcsolása">
            <p>Kikapcsolod? A mappát elfelejtem, és a függő kérdések is eltűnnek. A Letöltve jelölések maradnak.</p>
            <div className="folder-buttons">
              <button
                type="button"
                className="danger"
                aria-disabled={busy || undefined}
                onClick={() =>
                  !busy &&
                  run(async () => {
                    await folder.turnOff();
                    setConfirming(false);
                    setNotice('A letöltési mappa figyelése kikapcsolva.');
                  })
                }
              >
                {busy ? 'Kikapcsolás…' : 'Kikapcsolás'}
              </button>
              <button type="button" className="ghost" onClick={() => !busy && setConfirming(false)}>
                Mégse
              </button>
            </div>
          </div>
        ) : (
          <div className="folder-buttons">
            {granted && (
              <button
                type="button"
                className="ghost"
                aria-disabled={folder.checking || busy || undefined}
                onClick={() => !folder.checking && !busy && folder.check()}
              >
                {folder.checking ? 'Ellenőrzés…' : 'Ellenőrzés most'}
              </button>
            )}
            <button type="button" className="ghost danger-ghost" onClick={() => !busy && setConfirming(true)}>
              Figyelés kikapcsolása
            </button>
          </div>
        )}
      </section>

      <p className="appearance-hint">{ABOUT}</p>
    </>
  );
}
