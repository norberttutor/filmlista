'use client';

// A kiemelés zászlója az adatlapon (terv-3 163, Norbi választása: „1” – a cím mellett): a cím végén, a másolás-gomb után
// (CopyTitle.js), telefonon közvetlenül a cím mögött. Rákattintva a cím kiemelt – a lista fölötti „Kiemelt” sávba kerül
// (components/list/PriorityBand.js) –, újra kattintva nem. A gombban nincs szöveg: a <h2> szövege a cím marad.
export function FlagIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 21.5V3.5" />
      <path className="flag-cloth" d="M5 4.2c4.6-2.4 8.4 2.2 14 0v10c-5.6 2.2-9.4-2.4-14 0z" />
    </svg>
  );
}

export default function TitleFlag({ on, disabled, onChange }) {
  return (
    <button
      type="button"
      className="title-flag"
      aria-label="Kiemelés"
      aria-pressed={on}
      title={on ? 'Kiemelés levétele' : 'Kiemelés'}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <FlagIcon />
    </button>
  );
}
