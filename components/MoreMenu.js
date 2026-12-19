'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { popupSide } from '@/lib/popupSide';
import { usePhonePopup } from '@/lib/usePhonePopup';
import { useBackLayer } from '@/lib/backClose';

// A menüpontok ikonjai (vonalas, mint a többi ikon) – a Beállítások szakaszlistája is ezeket használja
export const ICONS = {
  star: <path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  list: <path d="M8 6h13M8 12h13M8 18h8M3 6h.01M3 12h.01M3 18h.01M19 15v6M16 18h6" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />,
  // óra visszafelé mutató nyíllal (mentések, visszaállítás)
  history: <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3 3.5V8h4.5M12 7.5V12l3 2" />,
  // egymásra tett lapok (franchise-ok: filmsorozatok gyűjteménye)
  stack: <path d="M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" />,
  // két alak (követett színészek és rendezők – M4)
  people: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c.6-3.8 3.4-6 7-6s6.4 2.2 7 6M16 3.5a4 4 0 0 1 0 7.5M18.5 15c1.9.8 3.1 2.8 3.5 6" />,
  // trófea (toplisták – terv-3 120)
  trophy: <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4.5a2.5 2.5 0 0 0 3 4M17 6h2.5a2.5 2.5 0 0 1-3 4" />,
  // nyitott könyv (felhasználói leírás)
  book: <path d="M12 6.5C10 4.8 7 4.3 3 4.5v14c4-.2 7 .3 9 2 2-1.7 5-2.2 9-2v-14c-4-.2-7 .3-9 2zM12 6.5v14" />,
  // kulcs (jelszó módosítása)
  key: <path d="M14.5 9.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM13.2 12.7L21 20.5M17.5 17l2-2M15.5 15l1.5-1.5" />,
  // festőpaletta (Kinézet: téma és színpár – terv-3 142)
  palette: (
    <path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3zM7.5 12.5h.01M9.5 8h.01M14.5 8h.01M16.8 11.5h.01" />
  ),
  // figyelmeztető háromszög (hibanapló – terv-3 113)
  alert: <path d="M10.3 4.2 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0zM12 9.5v4.5M12 17.3v.01" />,
  // mappa (letöltési mappa – terv-3 151)
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  // fogaskerék (Beállítások – terv-3 156)
  settings: (
    <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z" />
  ),
  // sorok (Beállítások: Lista – terv-3 156)
  rows: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  // adatbázis-henger (Beállítások: Adatok – terv-3 156)
  data: <path d="M4 5.5a8 3 0 1 0 16 0 8 3 0 1 0-16 0zM4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />,
  // személy (Beállítások: Fiók – terv-3 156)
  user: <path d="M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21c0-4 3.6-7 8-7s8 3 8 7" />,
  // i betű körben (Beállítások: Névjegy – terv-3 158.3)
  info: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" />,
  // ajtó kifelé mutató nyíllal (Beállítások: Fiók – kilépés minden eszközről, terv-3 158.2)
  logout: <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M15 17l5-5-5-5M20 12H9" />,
  // telefon és monitor (Beállítások: Adatok – helyben tárolt adatok, terv-3 158.4)
  device: <path d="M14 18H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2M8 22h6M11 18v4M18 11h3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM19.5 18.5h.01" />,
  // iránytű (Beállítások: Ajánlások – terv-3 158) és harang (Értesítések)
  compass: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z" />,
  bell: <path d="M6 8.5a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15 6 8.5zM10.2 20a2 2 0 0 0 3.6 0" />,
  // az értesítésfajták (Beállítások: Értesítések – terv-3 158.9): naptár, lejátszás, pipás mappa, csapó, M betű
  cal: <path d="M3.5 5h17v15h-17zM3.5 10h17M8 3v4M16 3v4" />,
  play: <path d="M7 4.5v15l12.5-7.5z" />,
  folderCheck: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 13l2 2 4-4" />,
  clap: <path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 11l-.6-3.2a1 1 0 0 1 .8-1.2l13.8-2.5a1 1 0 0 1 1.2.8L19.6 7 4 11" />,
  mama: <path d="M5 19V5l7 9 7-9v14" />,
  // dobókocka (A nap filmje – terv-3 143)
  dice: (
    <path d="M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4zM8.7 8.7h.01M15.3 8.7h.01M12 12h.01M8.7 15.3h.01M15.3 15.3h.01" />
  ),
};

// "További műveletek" (⋮) gomb a fejlécben, mint a Chrome menüje: kattintásra vagy
// billentyűzettel (Enter, Szóköz, nyilak) lenyíló lista. A menüben: nyilak / Home / End
// között lép, Enter választ, Esc / Tab / kívülre kattintás bezár (Esc után a fókusz a gombra).
// items: [{ id, label, description, icon, onSelect, disabled? }] – a tiltott pont látszik és fókuszálható, de nem nyit
// semmit (aria-disabled; a menü nyitva marad)
export default function MoreMenu({ items }) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState('right'); // a lista a gomb melyik széléhez igazodik
  const rootRef = useRef(null);
  const menuRef = useRef(null); // telefonon a body-ban (usePhonePopup)
  const buttonRef = useRef(null);
  const itemRefs = useRef([]);
  const firstRef = useRef(0); // nyitáskor ez a pont kapja a fókuszt
  const menuId = useId();

  const phonePopup = usePhonePopup(open, buttonRef);

  // a lista kirajzolása után rögtön az első (vagy az utolsó) pont kapja a fókuszt – nem egy
  // képkockával később, különben egy gyors Esc még a gombra érkezne
  useLayoutEffect(() => {
    if (open) focusItem(firstRef.current);
  }, [open]);

  // ha a lista nem fér ki a gomb alatt (alacsony ablak, magas fejléc, telefon), a képernyő aljáig ér és görgethető.
  // Telefonon a helyét (top) a usePhonePopup egy rajzolással később adja – akkor újra kell mérni (különben a lista
  // alja a képernyőn kívülre lógott, a „Hibák” / „Felhasználói leírás” nem volt elérhető – T3)
  useLayoutEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    if (!menu) return;
    menu.style.maxHeight = '';
    const room = window.innerHeight - menu.getBoundingClientRect().top - 12;
    if (menu.scrollHeight > room) menu.style.maxHeight = `${Math.max(160, room)}px`;
  }, [open, phonePopup.top]);

  // kívülre kattintva bezárul
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  function focusItem(i) {
    const n = items.length;
    itemRefs.current[(i + n) % n]?.focus();
  }

  function openMenu(first = 0) {
    setSide(popupSide(buttonRef.current, 336, 'right'));
    firstRef.current = first;
    setOpen(true);
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  // a Vissza gomb is bezárja (terv-3 62)
  useBackLayer(open, () => close());

  function onButtonKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu(0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu(items.length - 1);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  }

  function onMenuKey(e) {
    const i = itemRefs.current.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusItem(i + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusItem(i - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusItem(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusItem(items.length - 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      close(false);
    }
  }

  function choose(item) {
    if (item.disabled) return; // tiltott pont (pl. A nap filmje letöltött film nélkül): a leírása mondja meg, miért
    // a fókusz a gombra kerül: a megnyíló ablak bezárásakor oda tér vissza
    close();
    item.onSelect();
  }

  return (
    <div className="more" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="more-btn"
        aria-label="További műveletek"
        title="További műveletek"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : openMenu(0))}
        onKeyDown={onButtonKey}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="5" r="1.9" fill="currentColor" />
          <circle cx="12" cy="12" r="1.9" fill="currentColor" />
          <circle cx="12" cy="19" r="1.9" fill="currentColor" />
        </svg>
      </button>

      {phonePopup.render(
        open && (
          <div
            ref={menuRef}
            style={phonePopup.style}
            id={menuId}
            className={side === 'left' ? 'more-menu to-left' : 'more-menu'}
            role="menu" aria-label="További műveletek" onKeyDown={onMenuKey}>
            {items.map((item, i) => (
              <button
                key={item.id}
                ref={(el) => (itemRefs.current[i] = el)}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="more-item"
                aria-labelledby={`${menuId}-${item.id}`}
                aria-describedby={`${menuId}-${item.id}-desc`}
                aria-disabled={item.disabled || undefined}
                onClick={() => choose(item)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {ICONS[item.icon]}
                </svg>
                <span className="more-text">
                  <span id={`${menuId}-${item.id}`} className="more-label">
                    {item.label}
                  </span>
                  <span id={`${menuId}-${item.id}-desc`} className="more-desc">
                    {item.description}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
}
