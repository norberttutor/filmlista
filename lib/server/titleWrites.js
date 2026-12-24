// A háttérfrissítő route-ok közös írása (terv-3 154): egy adag egy kérésben, egy tranzakcióban (42_overview_hash.sql
// update_titles_checked) – címenkénti kérések helyett; az élő szinkron jelzései is egyszerre jönnek.
import 'server-only';

// db: supabaseAsUser (RLS); rows: [{ id, …írandó mezők }] – új mezőt az SQL-függvény listájába is fel kell venni.
// Visszaad: a megírt sorok az új updated_at-tel (R29: e nélkül a helyben tárolt sor eltérne az adatbázisétól); a
// közben törölt cím kimarad (K2.3). Hibánál dob – ilyenkor az adagból semmi nem íródott be.
export async function writeChecked(db, rows) {
  if (!rows.length) return [];
  const { data, error } = await db.rpc('update_titles_checked', { p_rows: rows });
  if (error) throw error;
  const stamps = new Map(data.map((r) => [r.id, r.updated_at]));
  return rows.filter((r) => stamps.has(r.id)).map((r) => ({ ...r, updated_at: stamps.get(r.id) }));
}

const PARALLEL = 8;

// Az egyszerű háttérfrissítők (backdrops, releases, title-collections, watch-providers) közös menete: az adag címeit
// 8-asával lekéri, és egyben elmenti. load(cím): a cím írandó mezői. Hibánál (pl. a TMDB nem érhető el) nem próbálkozik
// tovább, de az addig lekérteket elmenti; failed: a hívó ne kérje a következő adagot.
export async function refreshTitles(db, batch, load) {
  const rows = [];
  let failed = false;
  for (let i = 0; i < batch.length && !failed; i += PARALLEL) {
    await Promise.all(
      batch.slice(i, i + PARALLEL).map(async (t) => {
        try {
          rows.push({ id: t.id, ...(await load(t)) });
        } catch (err) {
          console.error(err);
          failed = true;
        }
      })
    );
  }
  try {
    return { updated: await writeChecked(db, rows), failed };
  } catch (err) {
    console.error(err);
    return { updated: [], failed: true };
  }
}
