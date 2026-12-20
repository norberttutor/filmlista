'use client';

import { useId, useMemo, useState } from 'react';
import { pickPool } from '@/lib/pickOfDay';
import { saveUserSettings, useUserSettings } from '@/lib/userSettings';
import { DISCOVER_RULES, discoverRules, isDefaultRules } from '@/lib/discoverRules';
import { Choice, OnOffRow, Why } from '@/components/settings/parts';

const OFFLINE = 'Net nélkül nem módosítható';

// A Beállítások „Ajánlások” szakasza (terv-3 158.6, 158.8; látványterv: TERV.md 158). Felhasználónként, minden
// eszközön (lib/userSettings.js):
//  – Felfedezés: négy kapcsoló a régi, beégetett szabályokhoz (lib/discoverRules.js) – a Felfedezés és a kiemelt sáv
//    a következő megnyitáskor ezek szerint válogat; a Toplisták, a Hasonló címek és a kereső nem változik;
//  – A nap filmje: miből sorsoljon (letöltött / minden megnézendő film), mellette hány film közül.
// Net nélkül tiltva (látszik, magyarázattal). A mentés hibája a szakasz alján.
export default function RecommendSection({ ctx }) {
  const { titles, readOnly } = ctx;
  const settings = useUserSettings();
  const rules = discoverRules(settings.discover);
  const source = settings.pick_source === 'all' ? 'all' : 'downloaded';
  const [error, setError] = useState('');
  const pickWhyId = useId();
  const counts = useMemo(
    () => ({ downloaded: pickPool(titles, 'downloaded').length, all: pickPool(titles, 'all').length }),
    [titles]
  );

  function save(patch) {
    setError('');
    saveUserSettings(patch).catch((err) => setError(err.message));
  }

  function setRule(key, value) {
    const next = { ...rules, [key]: value };
    // az alapállás NULL (így a későbbi alapérték-változás is érvényes lesz rá)
    save({ discover: isDefaultRules(next) ? null : next });
  }

  return (
    <>
      <section className="appearance-part" aria-labelledby="rec-discover">
        <h3 id="rec-discover">Felfedezés</h3>
        <p className="appearance-hint">
          Mit ajánljon a Felfedezés és a kiemelt sáv (a „Cím hozzáadása” panelen). Az alap: magyar megjelenésű, angol
          vagy magyar eredeti nyelvű címek – ezeknek többnyire van szinkronja.
        </p>
        <div className="settings-rows">
          {DISCOVER_RULES.map((r) => (
            <OnOffRow
              key={r.key}
              title={r.title}
              description={r.description}
              value={rules[r.key]}
              onChange={(v) => setRule(r.key, v)}
              unavailable={readOnly ? OFFLINE : null}
            />
          ))}
        </div>
        {!isDefaultRules(rules) && !readOnly && (
          <div className="folder-buttons">
            <button type="button" className="ghost" onClick={() => save({ discover: null })}>
              Vissza az alapra
            </button>
          </div>
        )}
      </section>

      <section className="appearance-part" aria-labelledby="rec-pick">
        <h3 id="rec-pick">A nap filmje</h3>
        <p className="appearance-hint">Miből sorsoljon naponta egy filmet. A szám: most ennyi film közül választ.</p>
        {readOnly && <Why id={pickWhyId}>{OFFLINE}</Why>}
        <Choice
          label="A nap filmje forrása"
          className="settings-fit"
          options={['downloaded', 'all']}
          value={source}
          onPick={(v) => save({ pick_source: v === 'all' ? 'all' : null })}
          disabled={readOnly}
          describedBy={readOnly ? pickWhyId : undefined}
          text={(v) =>
            v === 'all' ? `Minden megnézendő film (${counts.all})` : `Letöltött filmek (${counts.downloaded})`
          }
        />
      </section>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
