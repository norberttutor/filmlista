'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nudgeDialog, useBackdropClose } from '@/lib/useBackdropClose';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { loadUserSettings } from '@/lib/userSettings';
import DialogClose from '@/components/DialogClose';
import AppearanceSection from '@/components/settings/AppearanceSection';
import ListSection from '@/components/settings/ListSection';
import FolderSection from '@/components/settings/FolderSection';
import DataSection from '@/components/settings/DataSection';
import AccountSection from '@/components/settings/AccountSection';
import AboutSection from '@/components/settings/AboutSection';
import RecommendSection from '@/components/settings/RecommendSection';
import NotifySection from '@/components/settings/NotifySection';
import { Icon } from '@/components/settings/parts';

const PHONE_QUERY = '(max-width: 640px)';

// A szakaszok sorrendben (terv-3 156). Egy szakasz: { id, label, description(ctx) (telefonon a
// szakaszlistában), icon (MoreMenu ICONS), Body ({ ctx, guard }) }
const SECTIONS = [
  { id: 'appearance', label: 'Kinézet', description: () => 'Téma, színpár, animációk', icon: 'palette', Body: AppearanceSection },
  { id: 'list', label: 'Lista', description: () => 'Sűrűség, címek egy oldalon, alapszűrő', icon: 'rows', Body: ListSection },
  { id: 'recommend', label: 'Ajánlások', description: () => 'Felfedezés, A nap filmje', icon: 'compass', Body: RecommendSection },
  { id: 'notify', label: 'Értesítések', description: () => 'Mit jelezzen a harang', icon: 'bell', Body: NotifySection },
  {
    id: 'folder',
    label: 'Letöltési mappa',
    description: ({ folder }) =>
      folder.handle && folder.permission !== 'granted' ? 'Engedély kell az olvasásához' : 'A letöltött filmek figyelése',
    icon: 'folder',
    Body: FolderSection,
  },
  { id: 'data', label: 'Adatok', description: () => 'Importok, mentések, helyben tárolt adatok', icon: 'data', Body: DataSection },
  { id: 'account', label: 'Fiók', description: () => 'Jelszó, kilépés mindenhol', icon: 'user', Body: AccountSection },
  { id: 'about', label: 'Névjegy', description: () => 'Verzió, adatforrások', icon: 'info', Body: AboutSection },
];

const Chevron = ({ back }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={back ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6'} />
  </svg>
);

// Beállítások (terv-3 156, a ⋮ menüből; látványterv – Norbi választása: „A”, 2026-12-19,
// https://claude.ai/artifact/LkW9TzPENQReYRuDLotTpw). Asztalon bal oldalt a szakaszlista, jobbra a kiválasztott szakasz;
// telefonon alsó lap: előbb a szakaszok (rövid leírással), egy érintéssel a szakasz, a „‹ Beállítások” gomb / Esc / a
// Vissza (Androidon a gesztus is) visszalép a listára. A beállítások kattintásra érvényesek és mentődnek; a szakasz a
// guard ref-en jelzi, ha az ablak nem zárható kikattintásra / „Bezárás”-ra (megerősítés, beírt jelszó – canClose), vagy
// semmivel, és a szakasz sem váltható (mentés, visszaállítás, mappaváltás folyamatban – busy). A szakaszváltás a szakasz
// állapotát eldobja (a félig beírt jelszót is).
// section: a nyitáskor mutatott szakasz (pl. a fejléc e-mail-címéről a Fiók – telefonon akkor rögtön a szakasz);
// context: a szakaszok adatai a Watchlistből ({ folder, readOnly, isDesktop, gridColumns, titles, franchiseName,
// imdbImport, bulkImport, email, userId, listFilters, reloadNotifications, onRestored, errorInfo, openAfter })
export default function SettingsDialog({ onClose, section: initialSection = null, context }) {
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const navRefs = useRef({});
  const guard = useRef({});
  const phone = useMediaQuery(PHONE_QUERY);
  const [sectionId, setSectionId] = useState(initialSection ?? SECTIONS[0].id);
  const [step, setStep] = useState(initialSection ? 'section' : 'list'); // csak telefonon számít: 'list' | 'section'
  const busy = () => Boolean(guard.current.busy);
  const closing = {
    onClose: () => dialogRef.current.close(),
    canClose: () => !busy() && (guard.current.canClose?.() ?? true),
  };
  const backdrop = useBackdropClose(dialogRef, closing);
  const section = SECTIONS.find((s) => s.id === sectionId) ?? SECTIONS[0];
  const inSection = phone && step === 'section';
  const ctx = { ...context, phone, isOpen: () => Boolean(dialogRef.current?.open), close: () => dialogRef.current?.close() };

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus();
  }, []);

  // egy másik eszközön közben módosított beállítás is látszódjon (különben a szakasz a régi értékkel írná felül)
  useEffect(() => {
    if (!context.readOnly) loadUserSettings(context.userId);
  }, []);

  // folyamatban lévő mentés alatt a szakasz nem váltható (az ablak megbillen)
  function openSection(id) {
    if (id !== sectionId && busy()) return nudgeDialog(dialogRef.current);
    setSectionId(id);
    setStep('section'); // széles nézetben is: telefont elforgatva (vagy szűkebb ablakban) a választott szakasz marad
  }

  // telefonon a szakaszból vissza a szakaszlistára (a fókusz a lenti effektben a szakasz gombjára kerül)
  function toList() {
    if (busy()) return nudgeDialog(dialogRef.current);
    setStep('list');
  }

  // szakaszváltás után az ablak a tetejére görget; telefonon a szakaszba lépve a fókusz a címre (a szakasz neve),
  // a listára visszalépve az elhagyott szakasz gombjára. Elforgatáskor a szakasz (és a görgetés, a fókusz) marad.
  const shown = `${!phone || inSection ? 'section' : 'list'}:${sectionId}`;
  const lastShown = useRef(shown); // a megnyitáskori (a fókusz ott a címen – useLayoutEffect)
  useEffect(() => {
    if (shown === lastShown.current) {
      // elforgatva a szakaszlista (visszafelé a „‹ Beállítások” gomb) eltűnt, és vele a rajta lévő fókusz
      if (document.activeElement === document.body) headingRef.current?.focus({ preventScroll: true });
      return;
    }
    lastShown.current = shown;
    dialogRef.current.scrollTop = 0;
    if (inSection) headingRef.current?.focus({ preventScroll: true });
    else if (phone) navRefs.current[sectionId]?.focus({ preventScroll: true });
  }, [shown, inSection, phone, sectionId]);

  // telefonon a szakaszból az Esc a listára lép – már a billentyűnél, nem a „cancel” letiltásával (a letiltott
  // „cancel” után a Chrome a következő Esc-et nem adja át – lásd PeopleDialog)
  useEffect(() => {
    if (!inSection) return;
    const onKey = (e) => {
      const d = dialogRef.current;
      if (e.key !== 'Escape' || e.defaultPrevented || !d?.open) return;
      if (document.activeElement !== document.body && !d.contains(document.activeElement)) return;
      if (busy()) return; // mentés közben a szakasz useHoldEscape-je nyeli el
      e.preventDefault();
      toList();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const Body = section.Body;

  return (
    <dialog
      ref={dialogRef}
      className="editor settings-dialog"
      aria-labelledby="settings-title"
      data-step={phone ? step : undefined}
      data-section={section.id}
      // a Vissza gomb (és Androidon a vissza-gesztus) „cancel”-t küld: a szakaszból a listára lép
      onCancel={(e) => {
        if (busy()) e.preventDefault();
        else if (inSection) {
          e.preventDefault();
          toList();
        }
      }}
      onClose={(e) => e.target === e.currentTarget && onClose()}
      {...backdrop}
    >
      <DialogClose dialogRef={dialogRef} {...closing} />
      <div className="import-body settings-body">
        {inSection && (
          <button type="button" className="ghost settings-back" onClick={toList}>
            <Chevron back />
            Beállítások
          </button>
        )}
        <h2 id="settings-title" ref={headingRef} tabIndex={-1}>
          {inSection ? section.label : 'Beállítások'}
        </h2>

        {!inSection && (
          <nav className="settings-nav" aria-label="Beállítások szakaszai">
            <ul>
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    ref={(el) => (navRefs.current[s.id] = el)}
                    aria-current={!phone && s.id === section.id ? 'true' : undefined}
                    onClick={() => openSection(s.id)}
                  >
                    <Icon name={s.icon} />
                    <span className="settings-nav-label">{s.label}</span>
                    <span className="settings-nav-desc">{s.description(ctx)}</span>
                    <span className="settings-nav-go">
                      <Chevron />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {(!phone || inSection) && (
          <div className="settings-panel" role="region" aria-label={section.label}>
            <Body key={section.id} ctx={ctx} guard={guard} />
          </div>
        )}
      </div>
    </dialog>
  );
}
