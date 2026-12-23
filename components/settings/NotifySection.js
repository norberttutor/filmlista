'use client';

import { useEffect, useId, useState } from 'react';
import { NOTIFY_KINDS, notificationHistory, setKindMuted } from '@/lib/notifications';
import { useUserSettings } from '@/lib/userSettings';
import { describeNotification } from '@/components/NotificationBell';
import { Choice, Icon, Why } from '@/components/settings/parts';

const THUMB = 'https://image.tmdb.org/t/p/w92';
const OFFLINE = 'Net nélkül nem módosítható';
const shortDay = (iso) =>
  new Date(iso).toLocaleDateString('hu-HU', { timeZone: 'Europe/Budapest', month: 'short', day: 'numeric' });

// ezeknél a fajta neve mindent elmond – az előzmény sorában csak a cím
const SELF_EXPLAINED = new Set(['movie_digital', 'downloaded', 'mama_interested']);

// az előzmény egy sora: borító, cím, részlet (évad, várható dátum, alkotó), dátum; a törölt „törölve” jelzéssel
function HistoryItem({ n }) {
  const title = n.titles?.title ?? n.part_title ?? '';
  const poster = n.titles?.poster_path ?? n.part_poster_path;
  const what = SELF_EXPLAINED.has(n.kind)
    ? null
    : describeNotification(n, new Map([[n.franchise_id, n.franchises?.name ?? '']]));
  return (
    <li data-dismissed={n.dismissed_at ? '' : undefined}>
      {poster ? (
        <img src={`${THUMB}${poster}`} alt="" loading="lazy" />
      ) : (
        <span className="notify-noimg" aria-hidden="true" />
      )}
      <span className="notify-h-text">
        <span className="notify-h-title">
          {title}
          {n.dismissed_at && <span className="notify-h-gone"> · törölve</span>}
        </span>
        {what && <span className="notify-h-what">{what}</span>}
      </span>
      <span className="notify-h-when">{shortDay(n.created_at)}</span>
    </li>
  );
}

function KindCard({ k, on, history, onToggle, busy, readOnly }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const whyId = useId();
  const items = history?.[k.kind];
  return (
    <div className="notify-kind" style={{ '--k': k.color }} data-off={on ? undefined : ''}>
      <span className="notify-kind-ico">
        <Icon name={k.icon} size={18} />
      </span>
      <span className="notify-kind-text">
        <b>{k.name}</b>
        <span className="appearance-hint">{k.description}</span>
        {readOnly && <Why id={whyId}>{OFFLINE}</Why>}
      </span>
      <Choice
        label={k.name}
        className="settings-onoff"
        options={[true, false]}
        value={on}
        onPick={onToggle}
        text={(v) => (v ? 'Be' : 'Ki')}
        disabled={readOnly || busy}
        describedBy={readOnly ? whyId : undefined}
      />
      {items === undefined ? null : items.length === 0 ? (
        <span className="notify-empty">Még nem volt ilyen értesítés.</span>
      ) : (
        <>
          <button
            type="button"
            className="notify-hist-toggle"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((o) => !o)}
          >
            Előzmény ({items.length})
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
          {open && (
            <ul className="notify-hist" id={listId} aria-label={`${k.name} – az utolsó ${items.length}`}>
              {items.map((n) => (
                <HistoryItem key={n.id} n={n} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

// A Beállítások „Értesítések” szakasza (terv-3 158.9; látványterv „A”: TERV.md 158): fajtánként Be / Ki és az utolsó 5
// értesítés lenyitható előzményként (a töröltek is). Kikapcsolva a harang nem mutatja – a gyűjtés megy tovább;
// visszakapcsoláskor a közben jöttek olvasottak lesznek (lib/notifications.js setKindMuted). Felhasználónként, minden
// eszközön (user_settings.notify_off). Net nélkül tiltva; az előzmény akkor nem töltődik be.
export default function NotifySection({ ctx }) {
  const { readOnly, reloadNotifications } = ctx;
  const settings = useUserSettings();
  const off = settings.notify_off ?? {};
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(() => new Set()); // az épp mentett fajták
  const [error, setError] = useState('');

  useEffect(() => {
    if (readOnly) return;
    let cancelled = false;
    notificationHistory()
      .then((h) => !cancelled && setHistory(h))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [readOnly]);

  const setSaving = (kind, on) =>
    setBusy((s) => {
      const next = new Set(s);
      if (on) next.add(kind);
      else next.delete(kind);
      return next;
    });

  async function toggle(kind, on) {
    setSaving(kind, true);
    setError('');
    try {
      await setKindMuted(kind, !on);
      reloadNotifications?.();
    } catch (err) {
      setError(err.message);
    }
    setSaving(kind, false);
  }

  return (
    <section className="appearance-part" aria-labelledby="notify-kinds">
      <h3 id="notify-kinds">Mit jelezzen a harang</h3>
      <p className="appearance-hint">
        Kikapcsolva a harang nem mutatja – a gyűjtés megy tovább, és az előzmény itt látszik. Visszakapcsoláskor a
        közben jöttek nem zúdulnak a harangba.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="notify-kinds">
        {NOTIFY_KINDS.map((k) => (
          <KindCard
            key={k.kind}
            k={k}
            on={!off[k.kind]}
            history={history ?? undefined}
            busy={busy.has(k.kind)}
            readOnly={readOnly}
            onToggle={(on) => toggle(k.kind, on)}
          />
        ))}
      </div>
    </section>
  );
}
