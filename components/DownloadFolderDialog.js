'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useBackdropClose } from '@/lib/useBackdropClose';
import { useHoldEscape } from '@/lib/useHoldEscape';
import { checkedText } from '@/lib/downloadFolder';
import DialogClose from '@/components/DialogClose';
import { toast } from '@/lib/toast';

const FOLDER = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

// „Letöltési mappa” (terv-3 151, a ⋮ menüből – Norbi döntése: kell az ablak; látványterv:
// https://claude.ai/artifact/TGU83bVQHr2gs5qmbSmfM2): a figyelt mappa neve + „Másik mappa”, az utolsó ellenőrzés és a
// számok, „Ellenőrzés most”, „Figyelés kikapcsolása” (megerősítéssel). Ha a böngésző nem engedi olvasni (a tartós
// engedély elveszett), „Engedély kérése” – magától soha nem kérdez. Kikattintásra zár, kivéve a megerősítés és a
// mappaváltás / kikapcsolás alatt. folder: useDownloadFolder
export default function DownloadFolderDialog({ folder, onClose }) {
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false); // mappaváltás / kikapcsolás folyamatban
  const [message, setMessage] = useState(null); // hiba az ablakon belül (a sáv az ablak fölött nem kattintható)
  const closing = { onClose: () => dialogRef.current.close(), canClose: () => !confirming && !busy };
  const backdrop = useBackdropClose(dialogRef, closing);
  useHoldEscape(busy);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus();
  }, []);

  async function run(fn) {
    setBusy(true);
    setMessage(null);
    try {
      return await fn();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  const { info, permission } = folder;
  const granted = permission === 'granted';

  return (
    <dialog
      ref={dialogRef}
      className="editor appearance-dialog folder-dialog"
      aria-labelledby="folder-title"
      onClose={onClose}
      {...backdrop}
    >
      <DialogClose dialogRef={dialogRef} {...closing} />
      <div className="import-body">
        <h2 id="folder-title" ref={headingRef} tabIndex={-1}>
          Letöltési mappa
        </h2>

        <section className="appearance-part" aria-labelledby="folder-where">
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
              <p>
                Kikapcsolod? A mappát elfelejtem, és a függő kérdések is eltűnnek. A Letöltve jelölések maradnak.
              </p>
              <div className="folder-buttons">
                <button
                  type="button"
                  className="danger"
                  aria-disabled={busy || undefined}
                  onClick={() =>
                    !busy &&
                    run(async () => {
                      await folder.turnOff();
                      dialogRef.current.close();
                      toast({ text: 'A letöltési mappa figyelése kikapcsolva.' });
                    })
                  }
                >
                  {busy ? 'Kikapcsolás…' : 'Kikapcsolás'}
                </button>
                <button type="button" className="ghost" onClick={() => setConfirming(false)}>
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
              <button type="button" className="ghost danger-ghost" onClick={() => setConfirming(true)}>
                Figyelés kikapcsolása
              </button>
            </div>
          )}
        </section>

        <p className="appearance-hint">
          Filmenként egy almappát vár, ahogy az ncore-ról letöltöd. Az új filmet a listádon Letöltöttnek jelölöm; ha egy
          mappa eltűnik, megkérdezem, megnézted-e. A sorozatok mappáit kihagyom.
        </p>
      </div>
    </dialog>
  );
}
