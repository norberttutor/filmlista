# Filmlista

Megnézendő filmek és sorozatok személyes listája: borító, műfajok, állapot, letöltve jelző,
évadok, saját és IMDb-értékelés, franchise-ok, értesítés az új évadokról.
Next.js + Supabase, Vercelen futtatva: https://filmlista-six.vercel.app/

A funkciók kezelési leírása: `FELHASZNALOI-LEIRAS.md`. A részletes műszaki leírás (felépítés,
adatbázis, konvenciók): `CLAUDE.md`.

## Újratelepítés lépései

### 1. Adatbázis (Supabase)

1. Supabase → **SQL Editor**: futtasd le a `supabase/` mappa fájljait sorrendben
   (`01_schema.sql`-től a legutolsó számozott fájlig). A `12_backups.sql` a heti mentéshez a
   **pg_cron** bővítményt is bekapcsolja (ha hibát ad: **Database → Extensions → pg_cron** →
   bekapcsolás, majd futtasd újra), és létrehozza a csak olvasó `backup_reader` szerepet – a
   jelszavát utána külön kell beállítani (`alter role backup_reader password '…'`), lásd az 5. pontot.
2. **Authentication → Users → Add user → Create new user**: e-mail-cím, jelszó, és pipáld be az
   **Auto Confirm User** opciót.
3. Kapcsold ki az új regisztrációkat, hogy idegen ne hozhasson létre fiókot:
   **Authentication → Sign In / Providers → Allow new users to sign up** → kikapcsolva.

### 2. Beállítások

A projekt mappájában másold le a `.env.local.example` fájlt `.env.local` néven, és töltsd ki
(a fájlban le van írva, melyik érték honnan jön):

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_KEY` – Supabase → Project Settings → API Keys
- `TMDB_READ_TOKEN` – a film- és sorozatadatokhoz (themoviedb.org → Settings → API)
- `OMDB_API_KEY` – a Metacritic-számhoz és a felvételkori IMDb-értékeléshez (nem kötelező; a többi
  értékelés kulcs nélkül, az IMDb napi adatfájljából jön)
- `NCORE_RSS_URL` – a „Döntésre vár” hírcsatornája (nem kötelező; a fiókhoz SQL-ből kell kötni az
  `ncore_feeds` táblában, lásd a `.env.local.example`-t)

### 3. Futtatás a saját gépen

```bash
npm install
npm run dev
```

Utána nyisd meg: http://localhost:3000 – és lépj be az 1. pontban létrehozott fiókkal.

### 4. Vercel

1. Vercel → **Add New → Project** → válaszd ki a `filmlista` repót.
2. **Settings → Environment Variables**: ugyanaz a négy változó, mint fent
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_KEY`, `TMDB_READ_TOKEN`, `OMDB_API_KEY`), és ha
   használod, a `NCORE_RSS_URL`.
   A tesztfiók és az adatbázis-cím (`TEST_USER_*`, `SUPABASE_DB_URL`) csak helyben kell, a
   Vercelre ne kerüljön.
   Nem kötelező: `CRON_SECRET` (tetszőleges hosszú, véletlen szöveg) – ha meg van adva, az ébren
   tartó `/api/keepalive` csak a Vercel Cronból hívható (a Vercel magától elküldi).
3. **Deploy**. Ezután minden `git push` után a Vercel magától frissíti az oldalt, és naponta
   egyszer ébren tartja a Supabase-projektet (`vercel.json`).

### 5. Heti mentés

Az adatbázis hétfőnként maga ment a listáról (8 hétig őrzi meg; az appban: ⋮ → Beállítások →
Adatok → Mentések). A GitHub ugyanekkor egy külső másolatot is eltesz 56 napra
(`.github/workflows/mentes.yml`, Actions → „Heti mentés” → Artifacts). Ehhez a GitHubon egyszer
be kell állítani a titkot:
**Settings → Secrets and variables → Actions → New repository secret**, név: `BACKUP_DB_URL`,
érték: a `.env.local` `BACKUP_DB_URL` sora az egyenlőségjel után (a `backup_reader` szerep
kapcsolata: a `SUPABASE_DB_URL`, de a felhasználónév `backup_reader.<projekt>` és a szerep
jelszava – a helyi `munka/e2e/eszkoz/mentes-olvaso.mjs` ezt magától beállítja).
