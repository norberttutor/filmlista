'use client';

import { useEffect, useState } from 'react';
import { BACKUP_KINDS, createBackup, listBackups, restoreBackup } from '@/lib/backups';
import { downloadListCsv } from '@/lib/exportList';
import { clearLocalData, localDataInfo, useOnline } from '@/lib/offline';
import { toast } from '@/lib/toast';
import { useHoldEscape } from '@/lib/useHoldEscape';
import { ActionRow, Unavailable, useSectionGuard, Why } from '@/components/settings/parts';

const formatWhen = (iso) =>
  new Date(iso).toLocaleString('hu-HU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

const OFFLINE = 'Net nélkül nem érhető el';
const WIPE_OFFLINE = `${OFFLINE} – ürítés után a netről töltődne be`;

// A Beállítások „Adatok” szakasza (terv-3 156; korábban a ⋮ menü pontjai): IMDb import, Tömeges import, Mentés letöltése,
// alatta a Mentések, legalul „Ezen az eszközön” (helyben tárolt adatok). Az importok a saját ablakukat / fájlválasztójukat nyitják – előtte a Beállítások bezárul (az import
// végén a lista az új címekkel látszik, nem a Beállítások); a letöltés után nyitva marad. A CSV-fájlos importok és a letöltés telefonon nincsenek (Norbi kérése), a Tömeges import és a CSV-letöltés
// csak asztali nézetben (≥ 1400 px) – ezek tiltva látszanak, a magyarázattal.
export default function DataSection({ ctx, guard }) {
  const { phone, isDesktop, readOnly, titles, franchiseName, imdbImport, bulkImport, close } = ctx;
  const notWide = phone ? 'Számítógépen érhető el' : 'Szélesebb ablakban (legalább 1400 képpont) érhető el';
  const [wipe, setWipe] = useState(null); // helyben tárolt adatok ürítése: null | 'confirm' | 'busy'
  return (
    <>
      <section className="appearance-part" aria-labelledby="data-io">
        <h3 id="data-io">Importálás és letöltés</h3>
        <div className="settings-actions">
          <ActionRow
            icon="star"
            title="IMDb import"
            description="Az IMDb-értékeléseid vagy a figyelőlistád (Watchlist) CSV-exportjából: csillagok, új címek"
            button="Importálás…"
            unavailable={phone ? 'Számítógépen érhető el' : readOnly ? OFFLINE : null}
            onClick={() => {
              close();
              imdbImport.current?.open();
            }}
          />
          <ActionRow
            icon="list"
            title="Tömeges import"
            description="Sok cím felvétele egyszerre, soronként egy címmel"
            button="Megnyitás…"
            unavailable={!isDesktop ? notWide : readOnly ? OFFLINE : null}
            onClick={() => {
              close();
              bulkImport.current?.open();
            }}
          />
          <ActionRow
            icon="download"
            title="Mentés letöltése"
            description={`A teljes lista (${titles.length} cím) CSV-fájlba – Excelben megnyitható`}
            button="Letöltés"
            unavailable={!isDesktop ? notWide : null}
            onClick={() => downloadListCsv(titles, franchiseName)}
          />
        </div>
      </section>
      <BackupsPart ctx={ctx} guard={guard} wipe={wipe} />
      <LocalDataPart userId={ctx.userId} wipe={wipe} setWipe={setWipe} />
    </>
  );
}

const formatSize = (bytes) => {
  const mb = bytes / 1024 ** 2;
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('hu-HU')} kB`;
  if (mb < 1024) return `${mb.toLocaleString('hu-HU', { maximumFractionDigits: 1 })} MB`;
  return `${(mb / 1024).toLocaleString('hu-HU', { maximumFractionDigits: 1 })} GB`;
};

// „Ezen az eszközön” (terv-3 158.4): mennyit foglal a lista net nélküli másolata és a tárolt képek (a böngésző becslése
// az egész appra), „Ürítés…” megerősítéssel – utána az oldal újratölt, minden a netről jön (lib/offline.js
// clearLocalData). Hibakereséshez, vagy ha kevés a hely a telefonon. Net nélkül tiltva: az újratöltés után semmi nem
// jönne be. wipe: null | 'confirm' | 'busy' (a szakasz zárását a BackupsPart őre kezeli).
function LocalDataPart({ userId, wipe, setWipe }) {
  const online = useOnline();
  const [info, setInfo] = useState(null); // null: számolás alatt
  useEffect(() => {
    let cancelled = false;
    localDataInfo(userId).then((i) => !cancelled && setInfo(i));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // a program fájljai mindig tárolódnak (a service worker), ezért üríteni mindig lehet
  const parts = info && [
    info.titles == null ? 'nincs tárolt lista' : `a lista net nélküli másolata (${info.titles} cím)`,
    info.images ? `${info.images.toLocaleString('hu-HU')} kép` : 'nincs tárolt kép',
  ];
  const description = !info
    ? 'Számolás…'
    : `${info.bytes != null ? `${formatSize(info.bytes)} – ` : ''}${parts.join(' és ')}. Ürítés után minden a netről töltődik be újra; a listádat nem érinti.`;

  return (
    <section className="appearance-part local-part" aria-labelledby="local-title">
      <h3 id="local-title">Ezen az eszközön</h3>
      {wipe ? (
        <div className="settings-confirm">
          <p>
            Törlődik a lista net nélküli másolata és a tárolt képek ezen az eszközön, utána az app újratölt. A listád, a
            beállításaid és a belépés megmaradnak.
          </p>
          {!online && wipe !== 'busy' && <Why>{WIPE_OFFLINE}</Why>}
          <span className="settings-confirm-actions">
            <button type="button" className="ghost" autoFocus disabled={wipe === 'busy'} onClick={() => setWipe(null)}>
              Mégse
            </button>
            <button
              type="button"
              className="danger"
              disabled={wipe === 'busy' || !online}
              onClick={() => {
                setWipe('busy');
                clearLocalData();
              }}
            >
              {wipe === 'busy' ? 'Ürítés…' : 'Ürítés'}
            </button>
          </span>
        </div>
      ) : (
        <div className="settings-actions">
          <ActionRow
            icon="device"
            title="Helyben tárolt adatok"
            description={description}
            button="Ürítés…"
            unavailable={online ? null : WIPE_OFFLINE}
            onClick={() => info && setWipe('confirm')}
          />
        </div>
      )}
    </section>
  );
}

// „Mentések” (korábban saját ablak a ⋮ menüből): a heti automatikus és a kézi mentések listája, „Mentés most”, és
// visszaállítás megerősítéssel (előtte a mostaniról is mentés készül). ctx.onRestored: visszaállítás után a lista
// újratöltése. Megerősítésnél a Beállítások kikattintásra nem zár, mentés / visszaállítás közben semmi nem zárja.
function BackupsPart({ ctx, guard, wipe }) {
  const { readOnly, titles, onRestored, isOpen } = ctx;
  const titleCount = titles.length;
  const [backups, setBackups] = useState(null); // null: betöltés alatt
  const [confirmId, setConfirmId] = useState(null);
  const [busy, setBusy] = useState(null); // 'backup' | 'restore'
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  // a szakasz egyetlen őre a helyben tárolt adatok ürítését is figyeli (megerősítés: nem zár kikattintásra; ürítés:
  // semmi nem zár – az oldal úgyis újratölt)
  useSectionGuard(guard, {
    canClose: () => !busy && (confirmId == null || readOnly) && wipe === null, // net nélkül a megerősítés nem látszik
    busy: Boolean(busy) || wipe === 'busy',
  });
  useHoldEscape(Boolean(busy) || wipe === 'busy'); // mentés / visszaállítás közben a második Esc sem zár (K2.4)

  async function reload() {
    try {
      setBackups(await listBackups());
    } catch (err) {
      setError(err.message);
      setBackups((b) => b ?? []);
    }
  }

  useEffect(() => {
    if (!readOnly) reload();
  }, [readOnly]);

  async function backupNow() {
    setBusy('backup');
    setError('');
    setStatus('');
    try {
      const id = await createBackup();
      await reload(); // a lista és a felirat egyszerre változzon
      setStatus(id ? `Mentés kész: ${titleCount} cím.` : 'A listád üres, nincs mit menteni.');
    } catch (err) {
      setError(err.message);
    }
    setBusy(null);
  }

  // Közben az ablak nem zárható (Esc, Mégse, Bezárás, kikattintás – kódaudit #35), de Androidon a második
  // vissza-gesztust a Chrome nem engedi megfogni: ha így bezárult, az eredmény az értesítősávba kerül.
  async function restore(b) {
    setBusy('restore');
    setError('');
    setStatus('');
    try {
      const n = await restoreBackup(b.id);
      setConfirmId(null);
      await onRestored();
      const text = `Visszaállítva: ${n} cím (mentés: ${formatWhen(b.created_at)}). Az előző állapotról mentés készült („Visszaállítás előtt”).`;
      if (!isOpen()) return toast({ text });
      await reload();
      setStatus(text);
    } catch (err) {
      if (!isOpen()) return toast({ text: err.message });
      setError(err.message);
    }
    setBusy(null);
  }

  return (
    <section className="appearance-part backups-part" aria-labelledby="backups-title">
      <h3 id="backups-title">Mentések</h3>
      <p className="appearance-hint">
        Hétfőnként hajnalban automatikus mentés készül a listádról, a 8 hétnél régebbiek törlődnek. Visszaállításkor
        előbb a mostani állapotról is mentés készül, így az is visszacsinálható.
      </p>

      {readOnly ? (
        <Unavailable why={`${OFFLINE} – ha visszajön a net, itt mentheted és állíthatod vissza a listát.`} />
      ) : (
        <>
          {backups === null ? (
            <p className="muted">Mentések betöltése…</p>
          ) : backups.length === 0 ? (
            <p>Még nincs mentés. Az első automatikus mentés hétfő hajnalban készül, vagy ments most.</p>
          ) : (
            <ul className="backup-list" aria-label="Mentések">
              {backups.map((b) =>
                confirmId === b.id ? (
                  <li key={b.id} className="backup-confirm">
                    <p>
                      A listád (most {titleCount} cím) helyére ez a mentés kerül: <b>{formatWhen(b.created_at)}</b>,{' '}
                      {b.title_count} cím. Előtte a mostaniról mentés készül.
                    </p>
                    <span className="backup-confirm-actions">
                      <button
                        type="button"
                        className="ghost"
                        autoFocus
                        disabled={busy === 'restore'}
                        onClick={() => setConfirmId(null)}
                      >
                        Mégse
                      </button>
                      <button type="button" className="danger" disabled={busy === 'restore'} onClick={() => restore(b)}>
                        {busy === 'restore' ? 'Visszaállítás…' : 'Visszaállítás'}
                      </button>
                    </span>
                  </li>
                ) : (
                  <li key={b.id}>
                    <span className="backup-when">{formatWhen(b.created_at)}</span>
                    <span className="backup-kind">{BACKUP_KINDS[b.kind] ?? b.kind}</span>
                    <span className="backup-count">{b.title_count} cím</span>
                    <button
                      type="button"
                      className="ghost"
                      disabled={busy !== null}
                      aria-label={`Visszaállítás: ${formatWhen(b.created_at)}, ${b.title_count} cím`}
                      onClick={() => setConfirmId(b.id)}
                    >
                      Visszaállítás
                    </button>
                  </li>
                )
              )}
            </ul>
          )}

          {status && <p role="status">{status}</p>}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <div className="folder-buttons">
            <button type="button" className="ghost" disabled={busy !== null} onClick={backupNow}>
              {busy === 'backup' ? 'Mentés…' : 'Mentés most'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
