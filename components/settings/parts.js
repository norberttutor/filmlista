'use client';

// A Beállítások ablak szakaszainak közös elemei (terv-3 156)
import { useId, useLayoutEffect } from 'react';
import { ICONS } from '@/components/MoreMenu';

export const Icon = ({ name, size = 19 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

const INFO = (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);

// miért nem érhető el egy pont (telefonon, net nélkül, ebben a böngészőben) – a tiltott pont látszik, ez mondja meg, miért
export function Why({ id, children }) {
  return (
    <span className="settings-why" id={id}>
      {INFO}
      {children}
    </span>
  );
}

// egy egész rész, ami itt nem érhető el (szaggatott keret, magyarázattal)
export function Unavailable({ why, children }) {
  return (
    <div className="settings-unavailable" aria-disabled="true">
      <Why>{why}</Why>
      {children}
    </div>
  );
}

// művelet-sor (Adatok): ikon | név + leírás | gomb; unavailable: a tiltás oka (a gomb aria-disabled, a fókusz rajta marad)
export function ActionRow({ icon, title, description, button, onClick, unavailable }) {
  const whyId = useId();
  return (
    <div className="settings-action" aria-disabled={unavailable ? 'true' : undefined}>
      <span className="settings-action-ico">
        <Icon name={icon} />
      </span>
      <span className="settings-action-text">
        <b>{title}</b>
        <span className="appearance-hint">{description}</span>
        {unavailable && <Why id={whyId}>{unavailable}</Why>}
      </span>
      <button
        type="button"
        className="ghost"
        aria-label={`${title}: ${button.replace(/…$/, '')}`}
        aria-disabled={unavailable ? 'true' : undefined}
        aria-describedby={unavailable ? whyId : undefined}
        onClick={() => !unavailable && onClick()}
      >
        {button}
      </button>
    </div>
  );
}

// A szakasz jelzi az ablaknak, mikor nem zárható / nem hagyható el (a SettingsDialog `guard` ref-je):
// canClose() – kikattintás, „Bezárás” (mint a régi ablakoknál: megerősítés, beírt jelszó); busy – mentés /
// visszaállítás / mappaváltás közben semmi nem zár, a szakasz sem váltható (az Esc sem – useHoldEscape a szakaszban).
export function useSectionGuard(guard, state) {
  useLayoutEffect(() => {
    guard.current = state;
  });
  useLayoutEffect(() => () => void (guard.current = {}), [guard]);
}
