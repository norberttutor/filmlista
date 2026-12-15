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
