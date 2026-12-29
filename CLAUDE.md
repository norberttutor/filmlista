# Filmlista – projektleírás Claude Code számára

## Kommunikáció
- Norbival **magyarul**. Windowson, VS Code-ban dolgozik, a terminál alapprofilja Command Prompt (cmd).

## Mi ez?
Személyes webalkalmazás megnézendő filmek és sorozatok nyilvántartására (állapot: megnézendő / folyamatban / megnézve
/ abbahagyva, letöltve jelző, értékelés, franchise-ok). Norbi a fő felhasználó; Mama saját, korlátozott fiókkal
Norbi filmjeit látja és jelöli. Az adatmodell felhasználónként elkülönít.

## Technológia
- **Next.js 16** (App Router), **JavaScript** (nem TypeScript), React 19. **Supabase** (PostgreSQL + Auth +
  Realtime, kliensoldali `@supabase/supabase-js`). **Vercel**: a `main` minden push-a élesít (repó
  `norberttutor/filmlista`, privát; https://filmlista-six.vercel.app/). **TMDB API** (`language=hu-HU`), OMDb,
  IMDb napi adatfájl.
- Sima CSS változókkal (nincs Tailwind): `app/styles/NN-<téma>.css`, az `app/globals.css` csak `@import`-okkal
  sorolja fel őket. **A sorrend számít** (azonos erősségnél a későbbi győz): új fájl a helyére kerüljön, ne a végére.
- Képekhez sima `<img>`, nem `next/image`. Nincs middleware / proxy; az auth kliensoldali.

## Környezeti változók
`.env.local` (helyben) és Vercel → Settings → Environment Variables:
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_KEY` (anon kulcs, a böngészőbe kerül, RLS véd). A secret /
  service_role kulcs soha nem kerül a kliensbe.
- `TMDB_READ_TOKEN`, `OMDB_API_KEY` (napi 1000 kérés; hiányában Metacritic nélkül megy) – **csak szerveroldalon**,
  soha nem kapnak `NEXT_PUBLIC_` előtagot.
- `NCORE_RSS_URL`: Norbi ncore-könyvjelző-csoportjának titkos hírcsatornája – **csak szerveroldalon, soha ne írd ki,
  ne naplózd, ne kerüljön adatbázisba / válaszba**; a tételek linkjében a személyes letöltési kulcs van (ahhoz a kód
  nem nyúl). Csak helyben: `NCORE_TEST_RSS_URL` (a `dontesre-var` teszt minta-hírcsatornája).
- `APP_VERSION` nem kell (Vercelen a commit, helyben `dev`; csak a teszt adja meg). A kiadás idejét
  (`NEXT_PUBLIC_APP_BUILT`) a `next.config.mjs` égeti be.
- `CRON_SECRET` (nem kötelező, a Vercelen): ha be van állítva, az `/api/keepalive` csak ezzel hívható (a Vercel Cron
  magától elküldi).
- Csak helyben: `TEST_USER_EMAIL` / `TEST_USER_PASSWORD`, `MAMATEST_USER_EMAIL` / `MAMATEST_USER_PASSWORD` (**az
  értékeket soha ne írd ki**), `SUPABASE_DB_URL` (admin), `BACKUP_DB_URL` (csak olvasó `backup_reader`; GitHub-titok
  is a heti mentéshez).

## Hol mi van
- **`munka/ROADMAP.md`** – hátralévő feladatok táblázatban, becsült idővel (listázáskor minden pont mellé idő; kész
  feladat sora törlődik).
- **`munka/TERV.md`** – Norbi döntései, **elvetett ötletek**, látványterv-linkek; az új pont terve ide kerül
  (kész után csak a jövőt érintő döntés marad).
- **`munka/README.md`** – a helyi (git-ből kizárt) `munka/` mappa leírása és a tesztek tartalomjegyzéke (melyik
  teszt mit vizsgál).
- Régi kódok (K/H/S/I/J/R, „#N”, „terv-3 NN” – a TERV.md NN. pontja, nem mappa) oka: `git log --grep`, TERV.md.
- Az itt leírt viselkedés jellemzően Norbi döntése: kérés nélkül ne változtasd.

**Hova mi kerül** (minden munkamenet ehhez igazodjon):
- **Ez a fájl**: csak a mostani működés és a szabályok, ami a kódból nem derül ki – döntés, csapda, összefüggés („ha
  ezt változtatod, ott is”), egy-két sorban, a meglévő szakaszba. **Nem kerül ide**: történet, dátum, commit-hash,
  terv-pontszám, „Norbi döntése” címke, tesztútvonal, elvetett ötlet, a kódból kiolvasható felületi részlet.
- **Teszt**: a `munka/README.md` tartalomjegyzékébe és a `teljes.sh`-ba (ide csak az a tesztekre vonatkozó szabály,
  amit új kódnál / tesztnél be kell tartani – pl. mire várnak a tesztek).
- **Döntés indoka, látványterv-link** → TERV.md (a pontnál); **elvetett ötlet** → a TERV.md „Elvetett ötletek”
  része, rögtön Norbi elvetése után. **Hátralévő feladat** → ROADMAP.md.
- **Munkaanyag, amíg a pont tart** → `munka/folyamatban/<szám>-<téma>/` (pl. `169-allapot-lenyilo`): napló
  (`ALLAPOT.md`), látványterv forrása (makett, képek), szkriptek, átnézés jelentése. Máshová ne kerüljön.
- **A pont végén (a commit utáni rendrakás része) a `folyamatban/` mappája megszűnik**, minden fájljáról dönteni kell:
  - egyszeri anyag (napló, makett, képek) → törlés; a látványtervből a claude.ai-link marad a TERV.md-ben;
  - később is használható (mérő, ellenőrző, képkészítő szkript, minta) → `munka/eszkozok/<mire való>/`, **átnevezve és
    rendbe rakva**: a mappa és a fájl neve azt mondja meg, mire jó (kisbetű, ékezet nélkül, kötőjellel; pontszám,
    dátum nem); az első sorai (több fájlnál `README.md`) leírják, mire való és hogyan fut; a próbafájlok és a beégetett
    régi útvonalak kikerülnek belőle. Ha már van hasonló eszköz, azt bővítsd. A teszt és a segédje az `e2e/`-be megy;
  - jelentés, amire később építünk (a legutóbbi teljes audit és K2) → `munka/jelentesek/`; az új a régit váltja.
  Ami megmarad, sort kap a `munka/README.md` „Hol mi van” táblázatában; ide csak akkor kerül, ha egy szabály
  hivatkozik rá. A `munka/` gyökerében csak a README, a ROADMAP és a TERV áll; a kézzel végzett próba is az `e2e/`-be megy.
- **Claude munkamódja, környezeti csapdák** (eszközök, gép, Norbi munkastílusa) → emlék, nem ez a fájl.

## Fájlszerkezet (csak a nem nyilvánvaló)

### Alap
- `app/layout.js`: a `<head>`-ben `THEME_BOOT_SCRIPT` (`lib/themeBoot.js`), ezért a `<html>`-en
  `suppressHydrationWarning`. A téka betűi `preload: false`.
- `app/page.js`: a `list_viewers` saját sora alapján `MamaView`, különben (hibánál is) `Watchlist`; a választ
  `localStorage` jegyzi (`filmlista-nezo:<userId>`). Net nélkül / lejárt tokennel / ha a `getSession()` nem válaszol
  (4 mp, net nélkül 0,3 mp) a tárolt munkamenettel megy (`storedSession()`, `offline: true`). Kilépés (`signOut()`,
  `lib/offline.js`) csak ezen az eszközön (`scope: 'local'`); net nélkül / 5 mp után helyben – a közben létrejött új
  belépéshez nem nyúl. „Kilépés minden eszközről” (Fiók, `signOutEverywhere()`): `scope: 'global'`, hibánál helyben
  sem lép ki; a többi eszköz a tokenje lejártakor (≤ 1 óra; a megszűnt munkamenetnél ott a tárolt lista is törlődik) – a
  szerver `getClaims()`-e a visszavont munkamenet tokenjét addig elfogadja.
- Ikonok: mind a `munka/e2e/eszkoz/ikon.mjs`-ből (ellenőrzés: `eszkoz/ikon-ellenorzes.mjs`).
- `app/manifest.js` gyorsindítói (`/?nyit=…`) a `Watchlist` `SHORTCUTS`-ával párban.
- `components/SiteFooter.js`: kötelező TMDB- és JustWatch-forrásmegjelölés, ne töröld; a szponzor `span.sponsor`,
  nem `p` (a teszt egy bekezdést vár a láblécben).
- Regisztráció és elfelejtett jelszó nincs.

### Téma
- Négy téma: sötét (alap, `:root`), világos (`<html data-theme="light">`, `02-vilagos.css`), OLED (`'oled'`,
  `02c-oled.css`, a sötétre épül), videotéka (`'teka'`, csak Norbinál). `lib/theme.js` + `lib/themeBoot.js` (React
  nélküli – a szerverkomponens is használja). **A sötétre vonatkozó `:not([data-theme])` szabálynál az OLED-et is
  vedd fel**: `:is(:not([data-theme]), [data-theme='oled'])`.
- Választás felhasználónként (`filmlista-tema:<userId>`); alapból Mama világos, más sötét; a boot-szkript és a
  belépési oldal az utoljára használtat (`filmlista-tema`), a megosztott oldal a `prefers-color-scheme`-et veszi. A
  nap / hold gomb OLED-ből világosra, onnan sötétre vált; OLED és téka csak a Beállítások Kinézet szakaszából. A
  böngésző sávja a `--bg-top` színe – **négy helyen hexként is**: `lib/theme.js`, `app/layout.js`, `app/manifest.js`, a megosztott oldal.
- **Beállítások ablak** (`SettingsDialog`, ⋮ menü; szakaszai: `components/settings/`; a fejléc e-mail-címe a Fiókot
  nyitja). Ha egy szakaszból másik ablak nyílik (Névjegy: leírás, Hibák), a `ctx.openAfter(név)` + `close()` kell: a
  Watchlist a Beállítások „close” eseményekor nyitja (a sima `openDialog` után a később érkező „close” kinullázná).
  Asztalon a szakaszlista balra, telefonon lista → szakasz (a Vissza / Esc a szakaszból a listára lép). Ami itt nem
  működik (telefon, keskeny ablak, net nélkül, más böngésző), az **tiltva látszik, magyarázattal** (`Why` /
  `Unavailable` / `ActionRow`), nem tűnik el.
  A szakasz a `guard` ref-en (`useSectionGuard`) jelzi, ha az ablak nem zárható (`canClose`) vagy mentés fut (`busy`:
  semmi nem zár, szakasz sem váltható) – **szakaszonként egy őr**, a részek állapotát össze kell vonni; a szakaszváltás a szakasz állapotát eldobja. Import indításakor a Beállítások
  bezárul. Az ablak magassága szakaszváltáskor nem változik (`min-height` a legmagasabb szakasz, az Értesítések
  szerint, ha minden fajtának van előzménye – új szakasznál / résznél / értesítésfajtánál újramérni).
  **Kinézet** szakasz: téma + színpár + animációk (lásd Mozgás). A színpár a `--accent`, `--neon-2`, `--accent-2`
  együtt (`PALETTES` a `lib/theme.js`-ben, `<html data-pal>`,
  felhasználónként `filmlista-szinpar:<userId>`; a megosztott oldalon nincs; téka mellett nem érvényes). Színek:
  `02b-szinparok.css`. **Hex értékű új `--accent`-függő tokennél (mint a `--chevron-accent`) a párokba is kell
  érték**; új pár kontrasztja: `munka/eszkozok/szinpar-kontraszt/szinek.mjs`. A Kinézet sorainak mintája a `PALETTES`
  `colors` / `ink` hexjéből rajzol – **a `02b-szinparok.css` színeinek változásakor ott is**.
- **Videotéka: a sötét és a világos kinézet nem változhat** – minden téka-szabály `:root[data-theme='teka']`-val
  kezdődik (`03-teka-szinek.css`, `35-teka-felulet.css`), a téka elemei csak `useTheme() === 'teka'` mellett kerülnek
  a lapra (`lib/teka.js`). Ellenőrzés: `munka/eszkozok/kinezet-osszevetes/osszevet.mjs` (HEAD vs. új fordítás képpontosan).

### Fő lista – `components/Watchlist.js` + `components/list/`
- A `Watchlist` csak összeköt; a logika a `components/list/` hookjaiban. Az ablakok egy állapotban (`dialog`,
  `openDialog`).
- **Betöltés**: `titles_with_genres` nézet (`loadTitles()`, `fetchAll`) **a leírás (`overview`) nélkül**
  (`LIST_COLUMNS` a `components/list/overviews.js`-ben – **a nézet új oszlopát ide is fel kell venni**). A leírást a
  helyben meglévő, azonos `overview_hash`-ű sorból veszi át (nem az `updated_at` dönt – azt a háttérfrissítők pusztán
  ellenőrzéskor is léptetik), a hiányzókat a háttérben (`fillOverviews`) – a sorban ezért
  átmenetileg nincs `overview` kulcs. Háttérfrissítés csak esedékes címnél (`lib/refreshDue.js`). Csendes újratöltés
  (`reloadKey`; szűrők / lapozás / adatlap marad): visszatéréskor, lehúzásra, élő szinkron újrakapcsolódásakor.
  Lejárt, épp meg nem újítható belépésnél a Supabase-kliens szó nélkül névtelenül kérdez, és hiba nélkül 0 sort kap:
  ezért az üres `statuses` hibának számít (`useListData`), a `list_viewers`-t pedig csak élő munkamenettel kérdezi
  (`app/page.js`). **Új, a helyben tárolt vagy megjegyzett adatot felülíró lekérdezésnél is gondolj erre.**
- **Offline / csak olvasható**: induláskor a helyben tárolt lista (`stale`), a friss a háttérben; a változás 1,5 mp
  után helyben is mentődik. `readOnly` (tárolt lista vagy nincs net): az írási menüpontok kimaradnak (`ONLINE_ONLY`; a Beállításokban tiltva),
  az adatlap mezői tiltva (`Lock`). **Új írási gombnál a `readOnly`-t is kezeld** (a „Visszavonás” is). A fejléc „Cím
  hozzáadása” gombja tiltva a helyén marad (eltűnve a fejléc másként törne, a lista megugrana; a tesztek az írható
  listát az engedélyezett gombon ismerik fel). `main[data-list]`: `loading` | `stale` | `live` (a tesztek erre
  várnak). Író gomb / tartalom értesítősávban: `toast({ needsNet: 'action' | 'content' })` – net nélkül rejtve.
- **Fejléc** (összecsukódó): `--head-h`, `--head-p` (0–1), `--head-c`; asztalon `main[data-head-away]`. Betöltéskor, a
  tárolt és a friss listánál ugyanolyan magas, és a gombjai ugyanott vannak – különben a lap megugrana: ami a listával
  érkezik, annak a helye addig is foglalt (üres darabszám-sor, `.head-gap`). Asztalon az elrendezése csak az ablak
  szélességétől függ: 1460 px-ig a gombsor a cím alatt, fölötte mellette, mindig egy sorban (a nem férő e-mail-cím
  rövidül). Telefonon két alacsony sor (a cím, alatta a darabszám és a gombok). **Új gombnál a betöltési állapotba is kell
  a helye, és mérd újra a határt; telefonon 360 px-en, négy gombbal (hosszabb darabszám-feliratnál is).** A Kilépés
  telefonon a Beállítások → Fiókban van; a fejlécben csak addig, amíg nincs ⋮ menü (betöltés, betöltési hiba).
  **Neonfelirat** (`NeonBrand`): munkamenetenként egyszer villan fel; a magától induló rebbenés csak látható lapon,
  nyitott `<dialog>` nélkül, a távollét és a témaváltás utáni felkapcsolás nyitott ablak mellett is (a témát a
  Beállítások ablakban váltod).
- **Szűrők alapállapota** (`DEFAULT_FILTERS`): Filmek – Megnézendő – Nem letöltött – Összes műfaj – Franchise
  nélkül. „Folyamatban” / „Abbahagyva” csak sorozatos típusnál. A Mama-szűrő sorozatnál / franchise-ra szűrve nem
  szűr. Franchise választásakor a típus „all” („Filmek és sorozatok”), az állapot „Mind”; megszűnésekor vissza Filmek
  – ha a választás előtt is „all” volt, az marad (`bothBeforeFranchise`) –, a franchise-lista minden frissülésekor is
  (`useListFilters`; a másik gépen törölt franchise jelzése elveszhet). Asztalon (≥ 641 px) saját lenyílók
  (`FranchiseFilter`), telefonon natív `<select>`. **2560 px-en a szűrősor mindhárom típusnál egy sor**
  (háromjegyű darabszámmal; a legszűkebb a „Filmek és sorozatok”: ~190 px tartalék, a lenyílók leghosszabb értékei
  ebből ~170 px-t elvisznek): új szűrőnél mérd újra.
- **Saját alapszűrő** (Beállítások → Lista, `user_settings.default_filters`, `defaultFilters()`): a `DEFAULT_FILTERS`
  helyett ez áll be induláskor és az alaphelyzet gombra (`useListFilters` `defaults`); franchise-ra nem szűrhet. **Új
  szűrőnél a `defaultFilters()` ellenőrzése és a `describeFilters()` is kell.**
- **„Hol nézhető?” szűrő** (`lib/providers.js`): a `titles.watch_providers` alapján, csak a `PROVIDERS` nyolc
  szolgáltatója + „Egyiken sem”; a még nem ellenőrzött cím (`null`) csak a „Bárhol”-ba számít. Választáskor a
  Letöltés „Mind”-re vált (nem áll vissza); a darabszám a Letöltés-szűrő nélkül számol. Csak akkor látszik, ha van
  ellenőrzött cím. Logó a borítón nincs.
- **„Kiemelt” sáv** (`PriorityBand`, a szűrősor alatt): az adatlap zászlójával kiemelt címek (`priority_at`), elöl a
  legutóbbi, **a szűrőktől függetlenül mind**; keresés közben és franchise-ra szűrve nincs. A cím a listában is a helyén
  marad. „Megnézve” / „Abbahagyva” leveszi, a visszavonása visszateszi: **új, állapotot író útnál az állapot mellé
  `unflag()`, a visszavonandó értékek az `undoValues()`-ból (évadokból számoltnál `lostFlag()`)** (`lib/titles.js`).
- **Keresés** (`lib/listSearch.js`, elírás-tűrés): gépeléskor a szűrők félreállnak; a mező azonnal frissül, a szűrés
  `startTransition`-ben. **A tesztek a keresőbe írás után az `input.list-search[data-searched]` értékére várnak**
  (új tesztben is).
- **Rendezés**: franchise-ra szűrve nézési sorrend (`WATCH_ORDER` – a lista ekkor tételekből áll: `{ key, title,
  item }`, sorozat évadonként) vagy megjelenés; kézi rendezés után az marad.
- Nézetek: ≥ 1400 px-en lista (`TitleTable`) | rács (`filmlista-nezet`), alatta mindig rács. Lapozás: a Beállítások Lista
  szakaszából (`lib/pageSize.js`, eszközönként): rács sorok × a mért oszlopszám (`useGridColumns` – a becslése a rács
  CSS-ével egyezzen), asztali lista sorok, telefon címek; az oldal első címét jegyzi (lapméret-váltáskor is).
- **Vászon** (`ListCanvas`, `14c-lista-vaszon.css`; nagy ablakban, `CANVAS_QUERY` a `Watchlist`-ben): listanézetben a
  táblázat balra zárt, mellette a mutatott sor filmje nagyban (rámutatásig az első soré; görgetés közben nem vált, a
  képcserék megakasztanák). Csak látvány: a felolvasónak rejtve, semmi nem kattintható benne. Videotékában és net
  nélkül nincs (a táblázat középen áll, mint keskenyebb ablakban); nyitott „Cím hozzáadása” panelnél sincs, de a
  táblázat balra marad (`main[data-canvas]`: balra zárt; `:has(.list-canvas)`: a vászon is látszik). A helye a
  `.table-wrap` 1720 px-éből számolódik: **annak változásakor a `14c`-ben is**. A fejléc és a szűrősor jobb széle a
  képen áll: **az oda kerülő új gomb üveg hátteret kapjon** (ott), és mérd a kontrasztot
  (`munka/eszkozok/kontrasztmeres/kepen.mjs vaszon`).
- **Sűrűség** (Sűrű – Alap – Tágas, `lib/density.js`, eszközönként; `<html data-density>`, a boot-szkript is állítja):
  a fokozatok értékkészlete és szabályai a `32b-suruseg.css`-ben, **mind `:root[data-density]` alatt** (az Alap a
  rács / lista alapszabálya, jelző nélkül). Új fokozat = új értékkészlet (+ `useGridColumns` `SIZES`). A letöltött
  képméret nem változik. A kártya szövege Alapnál és Sűrűn rövid, a teljes a Tágasé; a „Film” szó csak ott áll, ahol
  sorozat is lehet (`ul.grid[data-movies]`: csak filmek) – **új kártyasornál döntsd el, melyik fokozatban látszik**.
- **`kept`**: a most szerkesztett sor a szűrés változásáig a helyén marad, akkor is, ha már nem illik a szűrőbe.
- **Törlés visszavonással** (`requestDelete`): azonnal lekerül, 8 mp „Visszavonás”; az adatbázisból csak lejáratkor
  / ×-re törlődik. Nyitott ablak fölötti adatlapból a sáv az ablakok bezárásáig vár (`afterDialogs`). Mentés
  visszaállításakor a függő törlések elmaradnak.
- **Tömeges szerkesztés** (`useBulkEdit`, `BulkBar`): csak az asztali listanézetben, írható listán. **A `td.col-pick`
  jelölőnégyzet az első cella – a `td:first-child` szabályok (állapotpálca, sarkok) ide esnek**; csak olvasható listánál
  üresen marad, hogy a friss lista érkezésekor a sorok ne ugorjanak arrébb. Mentés címenként
  `saveRow`, de egy kötegelt kérésben (`updateTitlesBatch`), ami csak akkor indul, amikor minden érintett sor sorra
  került; visszavonás: a régi mezőértékek visszaírása, franchise-váltásnál a régi hely a nézési sorrendben is
  (`orderOf` / `restoreOrder`, `useListChanges` – az adatlapon is). Évados sorozatnál „Megnézve” = minden megjelent évad,
  „Abbahagyva” közvetlenül; a többi állapot és a „Letöltve” kimarad (a sáv megmondja).
- „Hogy tetszett?”: táblázatból Megnézve-re váltott, értékelés nélküli címnél, csak a mentett sorra, egyszer; a
  szerkesztőből nem.
- **Letapadt szűrősor** (sticky, `data-stuck`, mögötte `ProgressiveBlur`): **a sáv és az ősei nem kaphatnak
  `backdrop-filter`-t, `filter`-t, `opacity`-t, maszkot, `transform`-ot** (különben a rétegek nem látnak át, a telefonos
  panel rögzített üvege pedig levágódik). Telefonon nyitott szűrőknél a rétegek helyett egyetlen üveg (`::before`) áll a
  fejléc sávja és a panel mögött – két külön üveg határán csík látszana. A gyorsgombok (`.stuck-tools`) helye
  nyugalomban is foglalt (`visibility: hidden`), a „+” pedig csak olvasható listánál is bent van, tiltva – hogy a sor ne
  törjön másként. A fejléc felugrói a szűrősor (`z-index: 30`) fölött.
- **Csúszó kijelölő** (`lib/useSlidingThumb.js`): `className="… sliding"` + `ref={useSlidingThumb()}`; a kiválasztott
  közvetlen gyermek `aria-pressed` / `aria-selected`.
- **Animált átrendeződés**: `components/Reflow.js` – saját FLIP, **nem View Transitions** (az a letapadt szűrősor
  fölé rajzolna, és közben a lap nem kattintható). `data-flip="<kulcs>"`; a réteg ezért `position: relative`.
  `exit(kulcs)`: a kieső tétel saját mozgása.

### A lista elemei
- `PosterCard` (w342), `TitleTable` (w185, `table-layout: fixed`). Mama-oszlop / -jelölés csak `mamaApplies(t)`
  esetén. Mentés: `saveRow`. A `notes` oszlop megvan, de a felületen nincs megjegyzés mező.
- A sor jelenetképe (`td.cell-title::after`) átnyúlik a Letöltve és az Állapot oszlop alá; a két oszlop tartalma
  `position: relative`-val kerül fölé, **z-index nélkül** (azzal a sorozat lenyíló évadlistája a következő sorok alá
  szorulna). Az erejét változtatva a rajta futó leírás kontrasztját mérd (`munka/eszkozok/kontrasztmeres/kepen.mjs`).
- Megnézettre váltáskor kihúzás + színkifolyás (`lib/useStrike.js`); nyitott ablaknál a bezárásáig vár.
- `ImdbBadge`: a szám a skála színével (`--score` 0–100). **Az MC csak az adatlapon és az asztali listán**, a
  kártyán és Mamánál csak az IMDb. A toplista jelvénye nem színes.
- `Seasons.js`: „Abbahagyva” kézi, az évadjelölés és az új évad sem írja felül; a „Mind megnézve” feloldja. A TMDB-n
  is szereplő törölt évadot a heti frissítés visszahozza.
- `lib/genreColors.js`: a kulcs a TMDB magyar műfajneve.
- `FranchiseFilter`: saját listbox (asztalon a szűrősor többi lenyílója is); a felolvasónak „Név, 2 hátra” (a teszt
  `frOption()`-ja erre épít). **A `.grid` osztálynév foglalt** (borítórács) – a panelé `.ff-grid`. Nyitva
  Vissza-réteg (`useBackLayer`).
- `FranchiseSelect`: `.franchise-new` módban az adatlap nem zár kikattintásra.
- `StarRating` és `lib/radioKeys.js` (**új, azonnal mentő rádiógomb-csoportnál ezt használd**): a nyíl csak a
  fókuszt / előnézetet viszi, Enter / Szóköz ment; a kiválasztottra kattintva `null`, Delete töröl.
- `Toaster` + `lib/toast.js`: `toast({ text, image, content, action, hideClose, duration = 8000, onExpire, kind,
  needsNet, separate })`; az `onExpire` lejáratkor és ×-re fut (az action-re nem); legfeljebb 3 (a `separate`
  hibasávok külön számítanak, így a függő törlést nem szorítják ki); `duration: null` nem jár le.
  **Nyitott `<dialog>` fölött a sáv nem kattintható** – ablakon belül helyi visszajelzés kell.

### Adatlap – `components/TitleEditor.js`
- Natív `<dialog>`, **lapokat tart** (`stack`: `{ id, rowId, item, added }` vagy `{ id, person }`), mindig az utolsó
  látszik. Listán nem lévő címnél **előnézet** („Hozzáadás a listához” / „Már láttam”); felvétel után helyben rendes
  adatlap, nem zárul be. Előnézet a keresőből, Felfedezésből, Hasonló címekből, harangból; a franchise-gyűjteményből
  és importból nem.
- Az elöl lévő lap `apiRef`-en adja a `canLeave`-et. Fókusz a címen (`id="editor-title"` csak a látható lapé). A
  rejtett lapon nem szól az előzetes.
- „Cím másolása” (`CopyTitle`): telefonon nincs (≤ 640 px, CSS). A `<h2>`-n belül az utolsó szóval együtt törik
  (`.title-end`); **a gomb mérete nem változhat** (a „Másolva” `::after` buborék), különben a cím kattintásra
  újratörik. A gombban nincs szöveg (a tesztek a `#editor-title` szövegét hasonlítják); az ablak neve a rejtett
  `#editor-title-name` (a `PersonPage`-en is). Utána a kiemelés zászlója (`TitleFlag`, telefonon is; előnézetben
  nincs), ugyanezekkel a megkötésekkel; a neve bekapcsolva is „Kiemelés” (`aria-pressed`).
- **Azonnali mentés**: minden mező kattintásra ment (`save()` → `saveRow`), nincs Mentés / Mégse; `.saved-note`
  visszavonással (10 mp). A törölt franchise üresre állítása nem mentendő (`deleted` ref).
- `watched_at` nem látszik (megnézettre állításkor a mai nap). „Abbahagyva” csak sorozatnál.
- **Bezárás**: `DialogClose`, Esc, kikattintás asztalon, Vissza. Törlés-megerősítésnél (az utolsó évadénál is –
  `.season-confirm`) a kikattintás nem zár, az Esc igen. `closedby="none"` (Android – lásd Ablakok bezárása).
- **Nézetváltás** (`lib/viewTransition.js`): a borító átsiklik az adatlapra, ezért a `showModal()`
  `useLayoutEffect`-ben fut. Csak az első lapról siklik vissza, törléskor nem.
- Hangulatszín: az ablak saját háttere, nem `::before` réteg (az görgetéskor felgördült).
- **≥ 1800 px-en szélesebb az ablak** (66 helyett 88 rem, a színész lapja és A nap filmje is), nagyobb a fejléce, és a
  jelenetképes lapon 8 szereplő látszik 3 helyett: új résznél mindkét méretben nézd meg. A határ három helyen:
  `BIG_QUERY` (`TitleEditor`), `30-adatlap-mezok.css`, `39-adatlap-elrendezes.css`.
- „Miből készült” (`StoryBasis`, a műfajok alatt; `basis` a `/api/tmdb/credits` válaszában, a TMDB kulcsszavaiból –
  `pickBasis`): csak ha a TMDB jelzi, a hiánya nem jelent semmit. Mamánál, a kártyán és a listában nincs.
- Részek: `TopCast` (`/api/tmdb/credits`), `PersonPage` (`/api/tmdb/person`, közös forrás `lib/server/people.js`),
  `TitleGallery` (az Esc a window rögzítő fázisában), `WatchProviders` (HU `flatrate` + `free` + `ads`; **kötelező
  „Forrás: JustWatch”**), `SimilarTitles`, `Trailer` (`youtube-nocookie.com`; asztalon nagy nézet, telefonon /
  tableten helyben – **a mód és a lejátszó helye az indításkor dől el** (`playerAt`), és a bezárásig a fejléc sem kerül át
  a képre: a máshová kerülő `<iframe>` elforgatáskor elölről kezdené a videót). A később érkező részek beúsznak
  (`lib/useArrival.js`).
- **A nap filmje** (`lib/pickOfDay.js`, `PickOfDay`): a letöltött, megnézendő filmekből (Beállítások → Ajánlások:
  `pick_source = 'all'` → minden megnézendő filmből – `pickPool`); a napi film a budapesti
  dátumból és a felhasználóból számolódik, a „Másikat” választása eszközönként aznapra (`filmlista-napfilmje:<userId>`).
  Az adatlap `pick` propot kap: `section.potd` (nem `div` – az ablak `> div` szabályai); pörgés alatt
  `dialog[data-picking]` (az adatlap `display: none`); a sorsoló összecsukódása a `spinning` propból jön, nem saját
  állapotból. Pörgés alatt `aria-disabled`, nem `disabled` (a fókusz a gombon marad).

### Felfedezés, kereső
- `TitleSearch`: 400 ms késleltetés, személyek is (≤ 6). A mező felirata „Film vagy sorozat címe – vagy színész,
  rendező” (**az eleje a tesztek kapaszkodója**). `focus({ preventScroll: true })`, **nem `autoFocus`** (az
  megszakítaná az `openAdd` görgetését).
- `Discover` + `lib/server/discover.js`: **Norbit csak a magyar szinkronos címek érdeklik** – közelítés: film = HU
  megjelenés (`region=HU`, release type 2|3 vagy 4), sorozat = HU előfizetéses streaming, 90 napon belüli rész; angol
  vagy magyar eredeti, van magyar leírás; nincs dokumentum / valóságshow / talkshow / hírek / szappanopera /
  **animáció** – ez az alap; a Beállítások Ajánlások szakaszából négy szabály kapcsolható (`lib/discoverRules.js`,
  `user_settings.discover`; a kérésben `?r=` négyjegyű 0 / 1, a szerver gyorsítótár-kulcsában is – **új szabály = új
  jegy, és a `DISCOVER_V` emelése**). A megnyitáskor már listán lévőket és az elrejtetteket kihagyja. A Hasonló címek és a kereső nem szűr
  így. A `.discover` oszlopa `minmax(0, 1fr)` (különben telefonon az egész lap kicsinyedik).
- `FeaturedBand`: hibánál elmarad; „Neked ajánlott” a 8+ értékelésűekből. Lapozáskor a kép és a szöveg címenként új
  elem, **külön kulccsal (`kep:` / `szoveg:`)** – azonos kulcsnál a régiek a lapon maradtak.
- „Nem érdekel” (`lib/hiddenSuggestions.js`): a Felfedezés, a Hasonló címek és a „Döntésre vár”
  ncore-szakasza szűri; a keresés és a letöltési mappa kérdései nem (a letöltés erősebb jel).
- **„Döntésre vár”** (`NcoreInbox` a harang előtt, `components/list/useNcoreInbox.js`, `lib/ncore.js`): az ncore
  „Filmlista” könyvjelzőinek filmjei. Az app megnyitásakor (és ≥ 10 perc rejtés után) `POST /api/ncore/sync`
  (`lib/server/ncore.js`) – nincs időzített futás; a már beolvasottak a szinkron előtt látszanak, utána csak az újak
  kerülnek hozzájuk (a közben hozott döntés így nem jön vissza). Névbontás: `lib/ncoreName.js`; TMDB-keresés
  ±1 évvel, a pontosan egyező cím, különben az első. A döntés a filmhez kötődik (`media_type` + `tmdb_id`), nem a
  feltöltéshez (egy film több változatban is fent lehet); sorozatrész → a sorozat, egyszer. Kimarad a listán lévő és a
  „Nem érdekel”; a máshonnan listára vett film tételei a szinkronkor eldöntöttek lesznek (törlés után sem jönnek vissza).
  „Érdekel” → `addTitle`, „Nem érdekel” → `hideSuggestion`; a TMDB-n nem találtnál „Keresés” / „Elvetés”. Csak
  írható listán; ha nincs döntésre váró, a gomb nincs. **„Nem ez?”** (`MatchPicker`, a sor alatt; a mappás „új” és
  „ez az?” kérdésnél is): a választott film a rossz helyére kerül „javítva” jelöléssel, ott dönt – a rosszat nem
  rejti el; a választott „Nem érdekel”-t feloldja. ncore: `POST /api/ncore/repoint` (a film minden döntésre váró
  feltöltése), és a szinkron az azonos kinyert cím + év új feltöltésénél a javított filmet veszi (`corrected_at`). A tálca a letöltési mappa kérdéseit is mutatja (egy lista két
  szakasszal; csak ncore-ral szakaszcím nélkül); a szám a kettő összege.
- **Letöltési mappa** (`components/list/useDownloadFolder.js`, `lib/downloadFolder.js`, `lib/folderName.js`;
  Beállítások → `FolderSection`): asztali Chrome-ban (File System Access
  API) a kiválasztott mappa almappái, filmenként egy (a mappa IndexedDB-ben, felhasználónként, eszközönként).
  Megnyitáskor és ≥ 10 perc rejtés után; **csak a változásra reagál** (új / eltűnt mappa – a kézzel levett
  „Letöltve” nem kerül vissza; megnézett / abbahagyott címhez nem nyúl). Biztos találat (a listán, cím + év ±1) →
  „Letöltve” + sáv „Visszavonás”-sal + filmenként harangbejegyzés (`downloaded`); az első ellenőrzésnél csak egy sáv; a
  mappa sora csak a sikeres jelölés után mentődik (ha elbukik, a következő ellenőrzés újrapróbálja).
  A többi (év nélküli / bizonytalan, listán nem lévő – `POST /api/folder/match`, a TMDB-n nem talált, eltűnt →
  „Megnézted?”) kérdés a tálcán; **automatikusan soha**. A futó ellenőrzés a közben megválaszolt sort nem írja felül.
  Az „új a mappában” film, ha közben máshonnan a listára került, „ez az?” kérdés lesz. Sorozatmappa (évadjelölés)
  kimarad. Üres mappa → semmi; tömeges eltűnés (`isMassGone`) → egy kérdés, addig jelenlévőnek számít. Másik mappa /
  kikapcsolás: a sorok törlődnek. Elveszett engedélynél magától nem kérdez (a szakaszban „Engedély kérése”; a ⋮ „Beállítások” pontja szól, és
  ezt a szakaszt nyitja). Teszt: ál-mappa
  (`window.showDirectoryPicker`; a nem tárolható mappát az app a munkamenet végéig a memóriában tartja).
- Felvételkor a borító a fejléc számához repül (`lib/flyPoster.js`). **„✓ A listán” mindenhol
  `components/OnList.js`** (a tesztek a szöveget keresik; a pipa egy `.tick` span).

### Franchise-ok
- `FranchisesDialog`: ábécérend **névelő nélkül** (A / Az / The). Szerkesztés / megerősítés közben az Esc és a
  Vissza csak azt zárja. TMDB-hibánál újrapróbálás, nem „nincs TMDB-gyűjtemény”.
- `FranchiseSuggestions` + `lib/franchiseSuggest.js`: **csak felajánl**, magától soha nem rendel hozzá, a meglévőt
  nem írja át; nyitott `<dialog>` alatt a bezárásáig vár.
- `FranchiseCollection` (Gyűjtemény / Nézési sorrend fül): felvételkor az ablak nyitva marad.
- `FranchiseActions` (logóválasztó, `logo_path: ''` = „Csak a név”): **mentés közben a gombok nem tiltódnak** (a
  fókusz a body-ra esne, és az Esc az egész ablakot zárná). `/api/franchises/logos` csak `logo_path is null`-nál ír.
- `WatchOrder` + `lib/watchOrder.js`: kulcs `címId:évad` (0 = film); „Kész” → `set_franchise_order` RPC.
- Megosztott sorrend (`ShareOrder`, `lib/shares.js`, `app/sorrend/[token]/`): szerverkomponens (`connection()`, nem
  indexelt); állapot / értékelés / letöltve / Mama nem látszik; hibás link 404; a service worker nem kezeli.

### Egyéb ablakok
- **Toplisták** (`ToplistsDialog`, `lib/server/toplists.js`): minden osztály `toplist-` előtagú (**a `.top-*` a
  fejlécé, a `.tl-*` az évad-idővonalé**). Szűrés (`huOk()`, „laza”): film – angol / magyar eredetinél HU megjelenés
  vagy bármely HU szolgáltató, más nyelvűnél csak HU megjelenés; sorozat – HU streaming; magyar leírás kell;
  dokumentum / hírek / valóságshow / szappanopera / talkshow / koncertfilm nincs, **az animáció benne van**.
  IMDb-értékelés (`ratingsFor`, a „Döntésre vár” is): az IMDb adatfájljából; ha az nem érhető el, tartalékként
  `imdb_ratings` (30 nap) → saját lista → OMDb, napi keret 400 (`DAILY_OMDB`, párhuzamos összeállításnál sem lépi túl). Lista 7 napig tárolva (`toplists`); első összeállítás 10–30 mp (`maxDuration = 60`).
- **Színészek és rendezők**: `lib/people.js` (`followPerson` – követéskor rögtön `refreshPeople`, az első ellenőrzés
  csak megjegyez). `PeopleDialog`: az Esc / Vissza az idővonalról a csempékhez lép. `FollowSuggestions`
  (`/api/people/suggest`): elrejtés `localStorage`-ban.
- `MoreMenu` (⋮): pontok `{ id, label, description, icon, onSelect, disabled? }` – a tiltott pont látszik
  (`aria-disabled`), a leírása mondja meg, miért.
- `NotificationBell` + `lib/notifications.js`: `loadNotifications()` előbb lefuttatja a `collect_*_notifications()`-t;
  olvasottra csak azonosító szerint; törlés = `dismissed_at`. Az újra jelzett értesítés ugyanaz a sor új
  `created_at`-tel: a helyben olvasottnak / töröltnek jelöltet ezzel együtt nézzük. A `mama_interested` csak akkor látszik, ha a
  `mama_status` most is „Érdekli” / „Megkapta”. Fajtánként kikapcsolható (Beállítások → Értesítések, `NOTIFY_KINDS`,
  `user_settings.notify_off`: fajta → a kikapcsolás ideje): a kikapcsolt fajtát a betöltés kihagyja (a gyűjtők írják),
  visszakapcsoláskor az azóta jött olvasatlanok olvasottak lesznek. **Új értesítésfajtánál a `NOTIFY_KINDS`-ba is.**
- Telefonos felugrók portálon a `body`-ba (`lib/popupSide.js`, `lib/usePhonePopup.js`) – a fejléc gombsorának
  transzformja a `position: fixed` listát különben a gombsorhoz igazítaná.
- `lib/errorLog.js`: **kliensoldalon `console.error(error)` helyett `reportError(error)`** (konzolra is ír,
  `log_client_error` RPC; a hálózati hibát, megszakítást, böngészőzajt kihagyja). Új hibafajtához a
  `client_errors` ellenőrzése és a `log_client_error()` fajtalistája is kell (SQL).
- **Külső források figyelése** (`lib/sourceCheck.js`, `/api/sources/check`, `lib/server/sourceCheck.js`):
  eszközönként naponta egyszer (`filmlista-forrasok:<userId>`) próbacímeken nézi a TMDB / OMDb mezőit és az IMDb adatfájlját; a hiány a ⋮
  „Hibák”-ba (`source`). A szerver 6 óráig megjegyzi. **Ha az app új külső mezőre épít, a próbába is vedd fel.**
- Jelszó (`AccountSection`): a jelenlegi jelszót **külön, nem tároló Supabase-kliens** ellenőrzi (`persistSession: false`,
  saját `storageKey`, utána `signOut({ scope: 'local' })`); hibakódok: `lib/authErrors.js`. A tesztje a tesztfiók
  jelszavát a végén mindenképp visszaállítja.
- `ManualDialog`: a `FELHASZNALOI-LEIRAS.md`-ből a `scripts/leiras.mjs` készíti a `public/leiras/`-t (`npm run dev` /
  `build` elején; git-ből kizárva).
- Importok (a Beállítások Adatok szakaszából): `BulkImport` (csak asztalon), `ImdbRatingsImport` (az IMDb csillaga felülírja a sajátot, új cím nem
  kerül fel); bezárás után a háttérben végigfut (`runRef`). Automatikus IMDb-szinkron nincs (nincs API, a gépi
  olvasás tiltott).
- `lib/exportList.js`: CSV Excelhez (UTF-8 BOM, pontosvessző, tizedesvessző).

### Mama
- `MamaView` + `MamaDetail`: fülek „Filmek” / „Érdekel”; optimista `mama_mark()` (címenként sorba állítva). Helyben
  nem tárol. Visszatéréskor `useAppFreshness`; sikertelen betöltés után – mint a fő lista – magától újrapróbál (a net
  visszatértekor és félpercenként). Az adatlapja saját ×-szel / fogantyúval zár (nem `DialogClose`).

### Közös könyvtárak
- `lib/api.js` `apiGet()`: saját `/api` route Bearer tokennel.
- `lib/titles.js`: címműveletek (a `titles_with_genres` friss sorát adják vissza), háttérfrissítők (utolsó paraméter
  `isCancelled`), `releaseState(t)` (mozis bemutató után 120 napig moziban), `mamaApplies`, `todayDate()` (budapesti
  idő). A franchise nevét a kliens keresi ki (nincs a nézetben).
- **Gyorsítótár-verziók – a válasz mezőinek / szűrésének változásakor emeld**: `DETAILS_V`, `CREDITS_V`, `SIMILAR_V`
  (`lib/titles.js`, a kérők mind innen veszik), `PERSON_V`, `DISCOVER_V`, `SUGGEST_V`, `TOPLIST_V`.
- `lib/rowSaves.js` `saveRow(sor, apply, kérés, show)`: soronként sorba állított optimista mentés – **új optimista
  mentésnél ezt használd**. `isOptimistic(row)` (mellékhatás csak mentett sorra), `rebasePending` (a háttérfrissítés
  a függő mentés alapjába ír). **Helyi írások jelölése** (`noteLocalWrite` / `writtenSince`): a csendes újratöltés és
  az élő szinkron a kérés indulása után helyben írt címnél a helyi sort tartja meg – **új, a fő listát helyben író
  útnál (a `replaceTitle` / `handleAdded` / `applyRatingsLocally` / törlés mellett) jelölni kell**, az élő szinkronból
  jött sort is. Ugyanígy a franchise-sorrendnél (`orderWrittenSince`), az elrejtett ajánlásoknál és a követett
  személyeknél (`hidden:` / `follow:` kulccsal).
- `lib/useSaveError.js`: a sikertelen mentés hibája helyben jelenik meg, vagy ha az ablak / sor közben eltűnt,
  értesítősávban (`useSaveError(cím, active)`, tételenkénti hibánál `useLateError()`) – **új, ablakból vagy sorból
  induló mentésnél ezt használd**.
- `lib/fetchAll.js`: a PostgREST kérésenként legfeljebb **1000 sort** ad – **teljes listát lekérő új lekérdezésnél
  ezt használd**, egyértelmű rendezéssel; a címeknél kulcs szerinti lapozással (`afterId` / `afterCreated` –
  eltolással a két adag között felvett / törölt cím kettőzne vagy kimaradna).
- `lib/refreshDue.js`: esedékességi szabályok; **a route-ok ugyanezt kérdezik (részben SQL-ben) – változtatáskor
  mindkét helyen.**
- `lib/posterColor.js` `usePosterColor`: hangulatszín a w92-es borítóból, **saját gyorsítótár-kulccsal (`?szin`)** (a
  CORS nélkül tárolt kép a vásznat tiltaná).
- `lib/viewTransition.js` `afterTransition()`: **a szerkesztő megnyitásakor érkező, nem sürgős állapotfrissítést
  ezzel késleltesd** (terhelt gépen akadást okozott).
- `lib/afterDialogs.js`: `afterDialogs(fn)` – ha már nincs nyitott `<dialog>` (a nyitva eltávolítottat is
  észreveszi); `useAppearance(on)` – jelölés mozgása az adatlap bezárásakor (`'wait'` → `'play'`).
- `lib/useHoldEscape.js`: **mentés közben az Esc ne zárja az ablakot – ehhez ez kell**, a `cancel`
  `preventDefault`-ja nem elég (a Chrome a második Esc-et nem engedi megakasztani). **Ha az Esc csak a szerkesztést /
  megerősítést zárja, az ablakot nem: `useEscapeStep()`** – a `cancel`-t ott is csak néhányszor lehetne letiltani, utána
  az egész ablak bezárulna; az `onCancel` ilyenkor a Vissza gombé.
- `lib/prefetch.js`: rámutatásra előtöltés **ugyanazzal az URL-lel, mint a `TitleEditor` – ha ott a paraméterek
  változnak, itt is** (a szereplőkét a `ListCanvas` is így kéri).
- `lib/appVersion.js` + `/api/version`: `useAppFreshness` (≥ 5 perc rejtés után csendes újratöltés; új buildnél
  „Frissült az app” sáv).
- `PullRefresh`: csak érintéssel, a telepített appban.
- `lib/liveSync.js`: Realtime; feliratkozásonként új csatornanév; a törlésről csak a kulcs jön. Szünet után (pl. net
  nélkül csak olvasható lista) újrainduló szinkron a feliratkozás után csendesen újratölt (a köztes jelzés elveszne).
  A `useLiveTitles` a saját visszhangot, a függő mentésű és függő törlésű címet kihagyja; ha egy cím kikerül a
  franchise-ából, a franchise-okat is újratölti (ha a franchise törlésének jelzése elveszett volna).
- **Ablakok bezárása**:
  - `components/DialogClose.js`: **minden ablak `<dialog>`-jának első gyermeke** (asztalon ragadós „Bezárás” jobbra
    fent, telefonon fogantyú – lehúzva zár, az ablak ettől alsó lap). Ezért az ablak `> div` szabálya: `>
    div:not(.dialog-close-bar)`. Az ablak alján nincs „Bezárás” (a művelethez tartozó „Mégse” marad). Helye:
    `--close-top` / `--close-right`, a fejléc helyet hagy neki.
  - `lib/useBackdropClose.js` `useBackdropClose(dialogRef, { onClose, canClose, onBlocked })`: kikattintásra zár
    (asztalon); ha nem zárhat, `nudgeDialog()`. A `DialogClose` ugyanazt kapja (`const closing = { onClose, canClose
    }`). Nem zár bevitel / szerkesztés / megerősítés / folyamatban lévő mentés vagy felvétel alatt (az adatlap net
    nélkül zár); Statisztika, Leírás mindig zár; **az importablakok soha**.
  - `lib/backClose.js`: a Vissza gomb a legfelső réteget zárja (rétegenként `history.pushState`); a modális
    `<dialog>`-okat MutationObserver kezeli – **új ablakhoz nem kell semmi**; saját szabály: `dialog.backHandler` →
    'stay' | 'stepped' | 'closing'; nem dialog réteg: `useBackLayer(open, close)`. **Android**: nyitott modális
    ablaknál a vissza-gesztus `cancel`-ként jut az ablakhoz, ezért az adatlap `closedby="none"`, az Esc-et `keydown`
    kezeli, a lapjai saját bejegyzést kapnak (`pushDialogPage` / `popDialogPage`). A legfelső ablak alatt a figyelő a
    többi nyitott ablakot `none`-ra állítja, amíg az felül van (különben a Toplisták fölötti adatlapnál a gesztus semmit
    nem csinálna, néhány elnyelt kérés után pedig egy Esc / gesztus egyszerre két ablakot zárna). **A bejegyzések
    `scrollRestoration = 'manual'`-lal** (`pushOwn`) – különben a réteg bezárásakor a lap a nyitásakori helyre ugrana.
- `public/sw.js` + `lib/offline.js`: service worker (csak kiadott változatban); az `/api` és a Supabase nem
  tárolódik. Az oldal előbb a hálózatról jön; 3 mp után, net nélkül és szerverhibánál (5xx) a tárolt lap indul.
  A borítótároló a tárolt listából dönt: `LIST_SIZES` w342 / w185 – **a `PosterCard` / `TitleTable` /
  `FranchiseFilter` / `PriorityBand` képméretének változásakor itt is**. **A tárolás módjának változásakor emeld a `VERSION`-t.**
  Minden válasz a `respond()`-on át: a tároló hibájánál (már a `caches.open`-nél is) a hálózatról; a tárolóba írás
  hibája nem buktathatja el a választ. Lista: IndexedDB (`loadSnapshot` / `saveSnapshot` / `clearSnapshots`).
  „Helyben tárolt adatok” ürítése (`clearLocalData`): a tárolt listák + minden `filmlista-*` tároló, utána újratöltés;
  a belépés, a `localStorage` beállításai és a letöltési mappa (`filmlista-mappa` adatbázis) marad. **Új helyi tárnál
  döntsd el, ürüljön-e.**

### Szerveroldal
- Minden `lib/server/` modul `import 'server-only'`-val kezdődik (újba is tedd bele).
- `lib/server/auth.js` `checkAuth()`: a tokent helyben ellenőrzi (`getClaims()`); `{ user }` vagy `{ response }` (401
  – a névtelen munkamenet is –, az ellenőrzés hibájánál 503); `supabaseAsUser()`. Az `/api/tmdb/*` token nélkül 401.
- `lib/server/tmdb.js`: `tmdbFetch()` (10 mp), `cachedResponse(body, mp)` – **hibás vagy részben hiányos válasz soha
  nem tárolható** (ilyenkor sima `Response.json`), `cached()` (memória), `pick*` segédek (a `details`, `seasons`,
  `details-refresh` közös forrása), `ANIMATION_GENRE`.
- Lekérő route-ok (`app/api/tmdb/…`, GET): ha a cím már nincs a TMDB-n, üres / null. A `details`-ben az OMDb hibája
  nem akadályozza a felvételt. `similar`: ≥ 2000, TMDB ≥ 6,0, ≥ 50 szavazat, animáció nélkül.
- Háttérfrissítő `POST` route-ok (a felhasználó jogaival, kötegekben, a `Watchlist` hívja betöltéskor): `imdb/refresh`
  (lent), `tmdb/seasons`, `backdrops`, `releases`, `title-collections`, `collection-parts`, `details-refresh`,
  `watch-providers` (megnézendőnél hetente, megnézettnél havonta), `franchises/logos`, `people/refresh`. Szabályok:
  - **A címeket a frissítő egyben írja**: `writeChecked()` (`lib/server/titleWrites.js` → `update_titles_checked()`
    SQL-függvény) – **új írandó mezőt az SQL-függvény listájába is fel kell venni** (ismeretlen mezőnél hibát ad). Az új
    `updated_at`-et is visszaadja (a `details-refresh` a csak ellenőrzöttekét is, `checked`). Kivétel: `seasons`, és a
    `details-refresh` változott címei.
  - A címenként egyetlen TMDB-kérést küldők (`backdrops`, `releases`, `title-collections`, `watch-providers`) közös
    menete a `refreshTitles()` (`lib/server/titleWrites.js`; a böngészőben az adagoké a `refreshRounds()`,
    `lib/titles.js`) – **új, ilyen frissítőnél ezt használd**. A TMDB-n már nem létező címet is ellenőrzöttnek jelölik
    (`tmdbOrNull()`), különben minden betöltéskor újra kérnék.
  - Az értesítést írók (`collection-parts`, `people/refresh`) **előbb az értesítést, utána az ismerteket írják**, és
    első ellenőrzéskor csak megjegyeznek; le nem tölthető gyűjteményt nem jelölnek ellenőrzöttnek. A
    `people/refresh`-nél a dátum nélküli film nem ismert (különben a dátuma kiírásakor nem szólna); a
    `collection-parts` a dátum nélküli részt is megjegyzi, és rögtön szól róla.
  - A `tmdb/seasons` az állapothoz nem nyúl, kivéve az első kitöltést (az évad nélkül kézzel beállított állapot /
    „Letöltve” a megjelent évadokra kerül); a `series_status` / `runtime` itt frissül, a megnézett sorozatoknál is.
  - **IMDb-értékelés: az IMDb napi adatfájljából** (`title.ratings.tsv.gz`, `lib/server/imdbDataset.js`, 6 óráig a
    memóriában), **nem az OMDb-ből** – az a friss filmeknél hónapokig „N/A”-t vagy a megjelenés utáni első napok számát
    adja. Az OMDb csak a Metacriticet (saját ütem: `mc_checked_at`, napi keret) és a felvételkori értéket adja (ha nincs
    értékelés, az `imdb_rating_updated_at` üres – a következő betöltés pótolja). Ami nincs az adatfájlban, annál a
    meglévő érték marad. Ütem: `imdbRefreshDays()`.
  - A `details-refresh` a címet **csak akkor** cseréli magyarra, ha most az eredeti áll ott; a hiányzó `imdb_id`-t
    pótolja (a meglévőt nem írja át); a saját adatokhoz nem nyúl.
- `app/api/keepalive` + `vercel.json`: napi cron, a Supabase ingyenes projekt ébren tartása.
- `.github/workflows/mentes.yml`: heti külső mentés (`BACKUP_DB_URL`), 7 napnál régebbi mentésnél hibával áll le.
  Visszatöltés: `munka/e2e/eszkoz/mentes-feltoltes.mjs <fájl.json> <e-mail>`; a `backup_reader` jelszavának cseréje:
  `eszkoz/mentes-olvaso.mjs`, utána a GitHub-titok is.
- `supabase/*.sql`: a már lefuttatott adatbázis-szkriptek (számozva).

## Adatbázis (részletek: `supabase/`)
- `statuses`: `to_watch`, `watching`, `watched`, `dropped` (a `dropped`-ot a felület csak sorozatnál kínálja).
  `genres.id` = TMDB műfaj ID.
- `titles`: `user_id` (default `auth.uid()`), egyedi `(user_id, media_type, tmdb_id)`. `mama_status`: null |
  'interested' | 'declined' | 'received'. `franchise_id` on delete set null. `my_rating` 1–10. `release_date`
  sorozatnál `first_air_date`. `runtime` perc, sorozatnál a legutóbbi részé (a TMDB `episode_run_time` szinte mindig
  üres). `series_status` a TMDB `status` szövege (a kliens fordítja). `mc_rating` 0–100 (sorozatnál gyakran
  nincs; `mc_checked_at` NULL → az `imdb_rating_updated_at` számít, 1970: a felvételkor az OMDb hibázott, esedékes); az `rt_rating` (Rotten Tomatoes) oszlop a régi értékekkel megmaradt, de az OMDb már nem adja – semmi nem írja
  / olvassa. `watch_providers` int[] (`[]` sehol, NULL még nem néztük). `priority_at`: mikor lett kiemelve (NULL:
  nincs). `*_checked_at` ellenőrzési időbélyegek.
- Triggerek: „Megnézve”-re váltáskor `is_downloaded` hamis (utána kézzel bejelölhető; a felület is leveszi) – ugyanabban
  a kérésben nem írható vissza, ezért a visszavonásé külön kérés (`restoreDownloaded`, `lib/titles.js`).
  „Megnézve” / „Abbahagyva” váltáskor a `priority_at` is törlődik (`titles_unflag_when_done`; utána kézzel újra
  kiemelhető), kivéve, ha ugyanaz az UPDATE más időt ír bele (visszavonás). **A triggerek név szerinti sorrendben futnak: ennek a
  végleges, évadokból számolt állapot kell – maradjon az utolsó.**
  `title_seasons` (PK `(title_id, season_number)`): a sorozat `status` / `is_downloaded` / `watched_at` az évadokból
  számolódik – minden megjelent évad megnézve → `watched`; van megkezdett → `watching`; különben `to_watch`; a
  bejelentett évad nem számít; kivétel a kézi `dropped`. Évados sorozat `status`-ának közvetlen írásakor (a `dropped`
  kivételével) az évadokból számolt érték kerül be. Évadok nélkül a cím kézi.
- `franchises`: `logo_path` null = még nincs, `''` = „Csak a név”; `tmdb_collection_ids` NULL is lehet (üresnek
  veendő); egyedi `(user_id, lower(name))`.
- `franchise_order` (`season_number` 0 = film); `set_franchise_order` egy tranzakcióban, csak a franchise-ban lévő
  címeket veszi fel. Trigger: más franchise-ba került cím kikerül a régi sorrendből. Nincs az élő szinkronban, és az
  RPC a teljes sorrendet újraírja: **meglévő sorrend módosítása előtt az adatbázisból olvasd** (`loadOrder`), ne a helyi
  másolatból.
- `franchise_collection_parts`, `followed_person_credits`: ismert részek / filmek (ebből derül ki, mi új). A
  `followed_person_credits` jelzősora (`tmdb_id = 0`) **az első (csendes) ellenőrzés jele** (a `checked_at` nem jó – a
  mentés visszahozza).
- `hidden_suggestions`, `followed_people` (PK `(user_id, person_id, role)`).
- `user_settings` (PK `user_id`): a felhasználónként, minden eszközön érvényes beállítások (`pick_source`,
  `default_filters`, `discover`, `notify_off`); **NULL = az alap** (új oszlop is így). A kliens `lib/userSettings.js`
  (`useUserSettings`, `saveUserSettings` – optimista, sorba állított upsert); betöltés a listával, visszaállítás után és
  a Beállítások megnyitásakor – csak élő belépéssel (névtelenül „nincs sor” jönne: minden visszaállna az alapra).
  A mentésben benne van (v5); a v4-es mentés visszaállítása a mostani sort megtartja.
- `ncore_feeds (user_id, feed)`: kinek van ncore-hírcsatornája – a `feed` a környezeti változó **neve**
  (`NCORE_RSS_URL` | `NCORE_TEST_RSS_URL`), a cím soha; írni csak SQL-ből (Norbi sora fent van, a tesztfiókét a
  teszt teszi fel és veszi le). `ncore_items` (PK `(user_id, ncore_id)`): a feldolgozott feltöltések (név, kinyert cím
  + év, TMDB-találat vagy NULL, megjelenítendő adatok, `bookmarked_at`, `decided_at` – NULL: döntésre vár,
  `corrected_at` – kézzel javított párosítás); csak hírcsatornás fiók írhat bele.
- `folder_items` (PK `(user_id, name)`): a letöltési mappa látott almappái (kinyert cím + év, a listán lévő cím
  `title_id`-ja – törléskor NULL –, vagy a TMDB-találat), `ask` (NULL | 'new' | 'unsure' | 'gone' | 'rate' |
  'unmatched'), `gone_at`, `corrected_at` („Nem ez?”-vel javítva; a visszatért mappánál törlődik). A sorozat- és a
  nem bontható mappa nem tárolódik. Mentés visszaállításakor a címek
  törlődnek és újratöltődnek, így a `title_id` mindenhol NULL lesz, és a már látott mappáké nem épül újra (eltűnésükkor
  nincs „Megnézted?”) – elfogadott, ritka.
- `notifications.kind`: 'season_announced' | 'season_aired' | 'movie_digital' | 'mama_interested' | 'collection_new' |
  'person_new' | 'downloaded' (a `collection_new` / `person_new` sorban `title_id` üres; a `downloaded`-nál
  `season_number` 0, újraletöltéskor ugyanaz a sor éled fel – upsert). A törölt (`dismissed_at`) sor megmarad, így a
  gyűjtők nem írják újra.
- `backups`: `backup_snapshot(user)` version 5; a régebbi mentésből hiányzó táblák visszaállításkor nem változnak.
  Írni csak a függvények (`write_backup`, `create_my_backup`, `restore_my_backup` – előbb `before_restore` mentés);
  pg_cron hétfőn. **Visszaállítás alatt `set_config('filmlista.restoring', 'on', true)`**: a
  `clear_downloaded_when_watched`, `title_seasons_before_write`, `sync_title_from_seasons` trigger ilyenkor nem
  módosít – ha ezeket módosítod, a jelző-vizsgálat maradjon az elejükön (a `session_replication_role` itt nem
  állítható).
- Nincs a mentésben: `franchise_shares`, `list_viewers`, `client_errors`, `imdb_ratings`, `toplists`,
  `franchise_collection_parts`, `followed_person_credits`, `ncore_feeds`, `ncore_items`, `folder_items`, a cím nélküli
  értesítések.
- `franchise_shares` (token; visszavonás = törlés), `shared_watch_order(token)` (security definer, `anon` is):
  állapot, értékelés, letöltve, Mama, megjegyzés, user_id soha.
- Mama: `list_viewers (viewer_id → owner_id)` – írni csak SQL-ből (`munka/e2e/eszkoz/mama-kapcsolas.mjs`).
  `mama_list()`, `mama_mark()` (security definer; Mama a `titles`-t közvetlenül nem látja). „Nem érdekli” → „Érdekli”
  csak a listáján lévő filmre, vagy ha korábban „Érdekli” volt. **`title_released(t)` a `releaseState()` szabálya
  SQL-ben – ha az egyik változik, a másikat is.**
- `client_errors`: írni csak a `log_client_error()`; Mamánál a gazda naplójába kerül. `imdb_ratings`, `toplists`:
  **közös** gyorsítótár, írni csak a `store_*` függvények; a közös táblákat (`genres` is) a néző nem írhatja.
- `titles_with_genres` nézet (`security_invoker`): `titles.*` + `status_name` + `genres` + `seasons` + `overview_hash`. Realtime:
  `titles`, `title_seasons`, `notifications`, `franchises`.
- Minden táblán RLS (csak a saját sorok); az `anon` csak olvashat, TRUNCATE senkinek (az új táblákra is így).
- **Szabályok:**
  - Sémamódosításnál új számozott SQL fájl a `supabase/`-ba, élesítés előtt visszagörgetett tranzakcióban kipróbálva. Ha
    a nézet oszlopai változnak (a `t.*` is!), a nézetet újra kell létrehozni (`drop view` + `create view`).
  - **Mentett táblába új oszlop csak NULL-t engedő** (vagy a visszaállítás tölti ki), különben a régi mentések nem
    állíthatók vissza.
  - Futtatás: Claude a `SUPABASE_DB_URL`-lel (Session pooler, admin, RLS nélkül) a `pg` csomaggal (a scratchpadbe
    telepítve), egy tranzakcióban (hibánál `rollback`); csak a `supabase/` számozott fájljait. Adatot törlő vagy
    táblát eldobó lépés előtt kérdezz rá (a nézet újralétrehozása kivétel). Utána ellenőrizd.
  - Push csak a séma után (az új kód az új oszlopokra számít).

## Konvenciók
- Felületi szövegek magyarul, mondatkezdő nagybetűvel, cselekvő igékkel („Hozzáadás a listához”, nem „Submit”). A
  hibaüzenet mondja meg, mi a baj és mit tegyen a felhasználó.
- `aria-label` csak szereppel bíró elemre: sima `<div>`, `<span>`, `<b>` mellé `role="img"` / `role="group"` is kell,
  különben a képernyőolvasó nem mondja ki.
- Ha egy levágott (`overflow: hidden`) sorban `.sr-only` szöveg is van, a sor `position: relative` legyen – különben a
  láthatatlan szöveg kilóg belőle, és telefonon szélesebb lesz a lap.
- Az alapállapot (`to_watch`, `DEFAULT_STATUS`) a felületen **üresen** jelenik meg (csak a szűrőgomb nevezi meg). Az
  adatlapon a kiválasztott állapotra / Mamára újra kattintva üres lesz.
- Megnézett és abbahagyott cím: fekete-fehér, fakó borító, tompított, de olvasható szöveg (`--watched-text`, ≥ 4,5:1)
  – nem az egész sor átlátszó; rámutatva és fókuszban teljes színű.
- **Színek**:
  - **Új színtokennél a világosba is kell érték**, és mérd a kontrasztot (`munka/eszkozok/kontrasztmeres/kontraszt.mjs`).
    Tokenek OKLCH-ban, mellettük megjegyzésben a hex (hexből: `munka/eszkozok/szinkod-atvaltas/hex-oklch.mjs`); a build
    hex / `lab()` tartalékot generál, ezért a teszt vásznon át, sRGB-ben hasonlít (`rgbOf`).
  - **Beégetett színt ne használj**: fátyol `rgb(var(--tint) / 0.05)`, árnyék `rgb(var(--shade) / calc(0.6 *
    var(--shade-k)))`, üveg `rgb(var(--glass) / 0.8)`, `::backdrop` `rgb(var(--scrim) / calc(0.62 *
    var(--scrim-k)))`; teli piros gomb felirata `--danger-ink`.
  - `--ambient` (a film / franchise színe): keverési arány `min(100%, calc(N% * var(--ambient-k)))`, teli színű vonal
    / ikon `var(--ambient-ink)`; kivétel a `--ambient-label` és a `::backdrop`.
  - **Sötét szigetek**: a képes sávok világosban is sötétek (`.featured-slide`, `.featured-sk`,
    `.collection-banner[data-backdrop]`, `.share-hero[data-backdrop]`, `.fr-logo`, galéria, előzetes) – a sötét tokeneket
    a szabályok kiválasztójában álló lista adja nekik, hét helyen: `01-szinek.css` (a `:root`-é és a P3-asé),
    `02-vilagos.css`, `02b-szinparok.css` (a négy páré); **új képes sávot mind a hétbe fel kell venni**.
  - `--accent` (neon türkiz): gombok, állapotok („Folyamatban” is), kiválasztott szűrők, fókuszkeret. Teli türkiz
    csak a fő műveleteknél (Cím hozzáadása, Hozzáadás a listához, Belépés); a kiválasztott állapot `--accent-soft`
    háttér + `--accent-line` keret. P3-on élénkebb `--accent` / `--accent-2`.
  - `--accent-2` (borostyán): **csak a saját jelöléseken** (saját értékelés, Mama, kiemelés, harang száma, Statisztika
    értékelés-csempéi), soha nem gombszín.
  - Állapotszínek `--st-<kód>`; **új állapotnál szín és `[data-status=...]` szabály is kell** (kártya és sor).
  - Tartalomfajták (soha nem gombszínek; teljes erővel csak apró jelölésen): `--c-coral` mozi, `--c-indigo`
    bejelentett / hamarosan (a még meg nem jelent évad / rész mindenhol indigó szaggatott, `data-upcoming`), `--c-sky`
    digitális / letöltve, `--c-sage` megjelent, `--c-rose` ajánlás.
  - Értékelés-skála (csak a számon, soha nem gombon / állapoton): 40 alatt piros, 60-nál sárga (zöldes, nem
    borostyán), 80-tól zöld.
- Gombok kerek végűek, rámutatva világosodnak, lenyomva sötétednek.
- Saját lenyíló-nyíl (`--chevron`) és jelölőnégyzet (`--check-mark`); ahol egy szabály `background` rövidítést ad egy
  lenyílónak, a nyilat is újra meg kell adni. Natív `<select>`: `appearance: base-select` (`@supports` mögött); **a
  függőleges belső margóját a `--select-pad` adja, ne `padding`** (az üres mező magassága is ebből számolódik); a
  telefonos szűrő-opciók előtt ikon (`--opt-icon`) / szín (`--opt-dot`) – **új opciókódnál ide is kell ikon, és
  asztalra a `components/FilterIcons.js`-be is**.
- **Mozgás**: legfeljebb ~0,2 s-os átmenetek; kivételek a `36-mozgas.css`-ben (új kivétel is oda), valamint helyben,
  megjegyzéssel: aurora (`04-alap.css`), telefonos alsó lap (`39-adatlap-elrendezes.css`, `44-mama.css`), csúszó
  kijelölő (`45-csuszo.css`). A `46-kevesebb-mozgas.css` mindent kikapcsol – a rendszer „kevesebb mozgás”
  beállításánál és a Beállítások „Animációk: Ki” kapcsolójánál (`<html data-motion="off">`, eszközönként,
  `lib/motion.js`; a boot-szkript is állítja) – a két blokkja egyforma legyen (a natív lenyílóké külön). **A JS-ből indított mozgás (Web
  Animations, nézetváltás, sima görgetés) a `motionOk()` / `scrollBehavior()`-t kérdezze** (`lib/motion.js`), ne
  közvetlenül a `prefers-reduced-motion`-t.
- Görgetősáv: saját (`::-webkit-scrollbar`); elemre ne adj `scrollbar-width` / `scrollbar-color`-t (Chrome-ban akkor
  a `::-webkit-scrollbar` nem érvényes).
- Szegélykép levétele: `border-image-source: none` (a `border-image: none`-t a fordító üresen írja ki, így nem érvényes).
- „Squircle” sarkok (`corner-shape: squircle`, `@supports` mögött): borító 22 px, kis borító 13 px, szerkesztő ablak
  32 px, panelek 20 px, mezők 12 px; új lekerekített elemnél (és `::before` / `::after` keretnél) is kell; a pirula és
  a kör kivétel. A `34-squircle.css` után jövő fájlok elemeinél a szabály helyben áll (különben a későbbi
  `border-radius` felülírja).
- **Új ablaknál (`<dialog>`)**: `DialogClose` az első gyermek, és vizsgáld a kikattintásos bezárást (`canClose`):
  mikor ne zárjon (bevitel / szerkesztés / megerősítés / folyamatban lévő művelet); ha szándékosan nem zár, írd oda
  megjegyzésben. Ha egy másik `<dialog>`-on belül nyílik a React-fában, a külső `onClose` csak a sajátjára zárjon
  (`e.target === e.currentTarget`) – a React a belső „close” eseményét is továbbítja.
- Új dizájnötletnél: előbb látványterv (képek a valódi appból, `munka/eszkozok/latvanyterv-minta/` mintára), beépítés csak Norbi
  jóváhagyása után.
- **Felhasználói leírás** (`FELHASZNALOI-LEIRAS.md`, képek: `docs/kepek/*.jpg`): **csak Norbi kérésére, időszakosan
  frissül**; fejlesztés commitjában ne nyúlj hozzá. Frissítéskor: a leírás utolsó commitja óta készült változások
  (`git log $(git log -1 --format=%H -- FELHASZNALOI-LEIRAS.md)..HEAD`) alapján a szakaszok, a változott felület képei
  (`eszkoz/proba-lista.mjs`, majd `munka/eszkozok/leiras-kepek/leiras-kepek.mjs <név>`; a jelölők és a szöveg számai
  egyezzenek), az „Utolsó frissítés” dátuma, a végén a **Mérföldkövek** (csak nagyobb funkciók, legújabb felül, egy
  sor naponta; részletes változásnapló nincs). Új funkció a meglévő számozott fejezetbe kerül, ne újba; a címsorokat
  ne írd át (hivatkozások mutatnak rájuk). Norbi szemszögéből, pontos feliratokkal, könnyed, tegező, de pontos
  hangnemben; tervezett funkció nem kerül bele. Utána a tesztfiókot ürítsd ki.

## Elvetett ötletek
Norbi sok kinézeti és funkcióötletet elvetett. **Új ötlet vagy funkció javaslata előtt nézd át a
`munka/TERV.md` „Elvetett ötletek” részét**, és ami ott szerepel, magadtól ne javasold újra.

## Fejlesztői megjegyzés
- Ha a terminál nem ismeri a `node` / `npm` parancsot, a VS Code-ot újra kell indítani (Node: `C:\Program
  Files\nodejs`).
- Szkriptből (supabase-js) kilépéskor `signOut({ scope: 'local' })` kell – az alapértelmezett `global` a böngészőben
  futó munkamenetet is lezárja, és az `/api` route-ok 401-et adnak.
- **Tesztek**: `munka/e2e/<mappa>/<téma>.mjs` – `mukodes/` (böngészős, felületi működés), `kinezet/` (elrendezés,
  színek, kontraszt, mozgás), `adatbazis/` (triggerek, RLS, függvények – visszagörgetett tranzakcióban), `szerver/`
  (`/api` route-ok), `eszkoz/` (segéd, próbalista, karbantartó szkript – nem teszt). Melyik mit vizsgál:
  `munka/README.md`. Futtatás: a scratchpadbe másolva, ott `npm install` után; `playwright-core` (a scratchpadbe
  telepítve) a gépen lévő Chrome-mal (`C:\Program Files\Google\Chrome\Application\chrome.exe`), a helyben futó `npx
  next start -p 3123` ellen (előtte `npm run build`).
- Tesztfiók (`TEST_USER_*`): külön Supabase-fiók, Norbi listáját nem látja; **a teszt végén a listáját ürítsd ki**.
  A Supabase korlátozza a sűrű belépést: az ürítés az adatbázisból megy (`clearAccountDb`), a belépés újrapróbál
  (`signInWithRetry`, `loginForm`) – ne lépj be fölöslegesen. **Új, a fiókhoz kötött táblát a `clearAccountDb`-be és a
  `clearTestAccount`-ba (`eszkoz/common.mjs`) is fel kell venni.**
- **Chrome-ot csak a `launchChrome()` indít** (`eszkoz/bongeszo.mjs`; az `eszkozok/` szkriptjeiben is), ne a
  `chromium.launch()`: az mindig új profilt készít, és a Chrome új profilban üres jelszóval próbál belépni a
  Windows-fiókba (4625-ös esemény; 10 hiba 10 percre zárol). A közös tesztprofil megmarad
  (`%LOCALAPPDATA%\teszt-chrome`, ne töröld), egyszerre egy teszté – a többi megvárja. A `browser.contexts()[0]` a
  profil üres környezete, nem a teszté (`page.context()` kell).
- **Új teszt**: a közös keretre épül (`eszkoz/keret.mjs`: `step` / `check` / `assert`, `open({ phone, mama, … })`
  (belépett lap, „kevesebb mozgás”), `settle(page)`, `addFromTmdb`, `adminDb()` (visszagörgetett tranzakció),
  `clearAccountNowAndAtEnd`, `onCleanup`, `finish()`). Neve azt mondja meg, mit vizsgál (nem a terv számát),
  kisbetű, ékezet nélkül, kötőjellel; több független pont: `vegyes-<csomag>`; első sor megjegyzése a terv pontszáma
  (`// terv-3 132`). Fel kell venni a `teljes.sh`-ba és a `munka/README.md` tartalomjegyzékébe.
- A tesztek „kevesebb mozgás” módban futnak; a mozgást a saját lépése kapcsolja vissza (`emulateMedia({ reducedMotion:
  'no-preference' })`). A `page.reload` megvárja a friss listát (`main[data-list]`), a `plainReload` nem; a
  `clearSnapshot()` törli a tárolt listát. Fix várakozás helyett a mentés utáni friss sorra (`rowRefetched`) vagy két
  képkockára (`settle`) várj. Képernyőkép csak `SHOTS=1`-gyel. Segédek: `eszkoz/szuro.mjs` (a szűrősor lenyílói,
  asztalon és telefonon), `eszkoz/kinezet.mjs` (`pickTheme`, `pickPalette`).
- **Valódi „még meg nem jelent” címre épülő teszt** (bejelentett, „Hamarosan”, „várható”) a böngésző óráját a megjelenés
  elé állítsa (`beforeDune3` a keretben, `ctx.clock.install`) – a film idővel megjelenik, és a teszt elavulna.
- **A közös táblákat (`toplists`, `imdb_ratings`) író kód tesztje ne az élő adatbázisba írjon** (Norbi is azokat látja):
  `eszkoz/szerver-modul.mjs` – szerveroldali modul ál-adatbázissal, szerver nélkül.
- **A tesztek próbacímeinél minden `*_checked_at` „most” legyen** (`checkedNow()`), különben a frissítő teszt közben
  átírja a sort; a próbalista (`eszkoz/proba-lista.mjs`) is így vesz fel.
- **Mikor melyik teszt fut**: alapból **csak az érintettek** (az új teszt + amelyek a módosított komponenst / szelektort
  használják). **Teljes tesztkör csak**: csomagfrissítés után; nagy, több részből álló munka legvégén egyszer (nem
  részenként); ha az app közös alapja változik (belépés, a lista betöltése, mentés, offline működés); vagy ha Norbi
  kéri. Egymás utáni nagy munkáknál (pl. K1 + K2) egy közös kör, a legvégén. Ha nem Norbi kérte, indítás előtt mondd
  meg, miért kell és mennyi idő, és várd meg a válaszát. Ha kimarad, a záró üzenetben írd meg, mi nem lett ellenőrizve.
- **Teljes tesztkör**: `munka/e2e/teljes.sh` (a scratchpadbe másolt e2e mappából, Git Bash-ben, ~30 perc; egy mappa:
  `CSAK=kinezet`, a meglévő fordítással `NOBUILD=1`); minden teszt után üríti a tesztfiókot. Összesítő:
  `teljes/osszesito.txt`, lépésszámok: `node eszkoz/lepesszam.mjs teljes`.
- Képernyőkép / videó a tesztfiókról: a fejléc e-mail-címét mintacímre kell cserélni
  (`munka/e2e/eszkoz/email-kitakaras.mjs`); videóhoz a Playwright ffmpeg-je a scratchpadbe kerül
  (`PLAYWRIGHT_BROWSERS_PATH`), lásd `munka/eszkozok/video-felvetel/`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
