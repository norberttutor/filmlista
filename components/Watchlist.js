'use client';

// A fő lista (Norbi oldala): fejléc, szűrősor, lista / rács, lapozás és az ablakok. A részei a components/list/
// mappában: adatok és betöltés (useListData, backgroundRefresh), értesítések (useNotificationList), szűrők
// (useListFilters, FilterBar), lapozás (usePaging), fejléc (useCollapsingHeader), nézet (useListView), módosítások
// (useListChanges), élő szinkron (useLiveTitles), ⋮ menü (moreItems).
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import PosterCard from '@/components/PosterCard';
import Pagination from '@/components/Pagination';
import ImdbRatingsImport from '@/components/ImdbRatingsImport';
import TitleSearch from '@/components/TitleSearch';
import { recommendSeeds } from '@/components/Discover';
import TitleEditor from '@/components/TitleEditor';
import TitleTable from '@/components/TitleTable';
import Reflow from '@/components/Reflow';
import { titleKey } from '@/lib/titles';
import FranchiseCollection from '@/components/FranchiseCollection';
import NotificationBell from '@/components/NotificationBell';
import NcoreInbox from '@/components/NcoreInbox';
import BulkImport from '@/components/BulkImport';
import ListSkeleton from '@/components/ListSkeleton';
import StatsDialog from '@/components/StatsDialog';
import ManualDialog from '@/components/ManualDialog';
import SettingsDialog from '@/components/SettingsDialog';
import ErrorsDialog from '@/components/ErrorsDialog';
import MoreMenu from '@/components/MoreMenu';
import ThemeToggle from '@/components/ThemeToggle';
import NeonBrand from '@/components/NeonBrand';
import FranchisesDialog from '@/components/FranchisesDialog';
import PeopleDialog from '@/components/PeopleDialog';
import ToplistsDialog from '@/components/ToplistsDialog';
import Toaster from '@/components/Toaster';
import EmptyState from '@/components/EmptyState';
import { shownNotifications } from '@/lib/notifications';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useTheme } from '@/lib/theme';
import { canMorph, MORPH_NAME, trackTransition } from '@/lib/viewTransition';
import { scrollBehavior } from '@/lib/motion';
import { signOut } from '@/lib/offline';
import { SearchHighlight } from '@/components/Highlight';
import { useBackLayer } from '@/lib/backClose';
import PullRefresh from '@/components/PullRefresh';
import { errorCounts } from '@/lib/errorLog';
import FilterBar from '@/components/list/FilterBar';
import PriorityBand from '@/components/list/PriorityBand';
import SearchNote from '@/components/list/SearchNote';
import { moreMenuItems } from '@/components/list/moreItems';
import { useListData } from '@/components/list/useListData';
import { useMissingLogos } from '@/components/list/backgroundRefresh';
import { useAppBadge, useNotificationList } from '@/components/list/useNotificationList';
import { useListFilters } from '@/components/list/useListFilters';
import { usePaging } from '@/components/list/usePaging';
import { useGridColumns } from '@/components/list/useGridColumns';
import { usePageSizes } from '@/lib/pageSize';
import { useCollapsingHeader } from '@/components/list/useCollapsingHeader';
import { useListView } from '@/components/list/useListView';
import { useListChanges } from '@/components/list/useListChanges';
import { useLiveTitles } from '@/components/list/useLiveTitles';
import { useBulkEdit } from '@/components/list/useBulkEdit';
import { useNcoreInbox } from '@/components/list/useNcoreInbox';
import { useDownloadFolder } from '@/components/list/useDownloadFolder';
import BulkBar from '@/components/BulkBar';
import { anotherPick, dailyPick, pickPool } from '@/lib/pickOfDay';
import { useUserSettings } from '@/lib/userSettings';
import { defaultFilters } from '@/components/list/listFilters';
import { toast } from '@/lib/toast';

// a helyben tárolt lista ideje: „okt. 8. 21:14”
const snapshotTime = (iso) =>
  new Date(iso).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// ennél szélesebb képernyőn választható a soros (táblázatos) nézet és a borítófal, alatta
// mindig borítófal
const DESKTOP_QUERY = '(min-width: 1400px)';
const PHONE_QUERY = '(max-width: 640px)'; // telefonos nézet
// itt fér el a listanézetben a táblázat mellett a „Vászon” (components/list/ListCanvas.js, terv-3 176.1)
const CANVAS_QUERY = '(min-width: 2300px) and (min-height: 900px)';

// a telepített app gyorsindítói (app/manifest.js, terv-3 43): ?nyit=… → mit nyisson meg
const SHORTCUTS = {
  hozzaadas: ({ openAdd }) => openAdd(),
  'franchise-ok': ({ openDialog }) => openDialog('franchises'),
  statisztika: ({ openDialog }) => openDialog('stats'),
  'a-nap-filmje': ({ openPick }) => openPick(), // terv-3 143
};

export default function Watchlist({ session }) {
  const userId = session.user.id;
  const notes = useNotificationList();
  const data = useListData(userId, notes);
  // a felhasználói beállítások (terv-3 158.5 – alapszűrő, A nap filmje, értesítések; minden eszközön ugyanazok)
  const settings = useUserSettings(userId);
  const { titles, statuses, franchises, orders, loading, loadError, stale, failed, online, readOnly } = data;
  const { notifications } = notes;

  // hibanapló (terv-3 113): a ⋮ „Hibák (N)” csak akkor látszik, ha van naplózott hiba; N: az olvasatlanok
  const [errorInfo, setErrorInfo] = useState({ total: 0, unseen: 0 });
  const refreshErrorInfo = () =>
    errorCounts()
      .then(setErrorInfo)
      .catch((err) => console.warn('A hibanapló számlálója nem tölthető be:', err.message));
  useEffect(() => {
    if (online) refreshErrorInfo();
  }, [userId, online]);

  const [adding, setAdding] = useState(false);
  const [addQuery, setAddQuery] = useState(''); // a „Cím hozzáadása” panel kezdő keresése
  // a nyitott ablak: 'stats' | 'franchises' | 'people' (M4) | 'toplists' (terv-3 120) | 'errors' | 'manual' |
  // 'settings' (terv-3 156), vagy null
  const [dialog, setDialog] = useState(null);
  const openDialog = (name) => setDialog(name);
  const closeDialog = () => setDialog(null);
  // a Beállítások nyitáskori szakasza (null: az első; a fejléc e-mail-címéről a Fiók)
  const [settingsSection, setSettingsSection] = useState(null);
  function openSettings(section = null) {
    setSettingsSection(section);
    setDialog('settings');
  }
  // a Beállításokból nyíló másik ablak (Névjegy: Felhasználói leírás, Hibák – terv-3 158.3): a Beállítások bezárása
  // után nyílik – a „close” esemény később jön, és a sima setDialog(null) felülírná
  const afterSettings = useRef(null);
  function closeSettings() {
    setDialog(afterSettings.current);
    afterSettings.current = null;
  }
  // a Beállítások Adatok szakaszából nyíló importok (a saját ablakukat / fájlválasztójukat nyitják)
  const imdbImportRef = useRef(null);
  const bulkImportRef = useRef(null);
  // a szerkesztő ablakban megnyitott cím (a lista sora, vagy egy TMDB-találat előnézete), vagy null
  const [editing, setEditing] = useState(null);
  // a borító, amelyről a szerkesztő nyílt: oda siklik vissza bezáráskor (nézetváltás)
  const editorFrom = useRef(null);
  // A nap filmje (terv-3 143): a szerkesztő a sorsolóval nyílt (⋮ menü / gyorsindító)
  const [picked, setPicked] = useState(false);

  // szerkesztő megnyitása: asztalon a kattintott borító átsiklik az ablak nagy borítójának
  // helyére (lib/viewTransition.js); egyébként egyszerűen megnyílik
  function openEditor(t, fromEl = null) {
    editorFrom.current = fromEl;
    if (!canMorph(fromEl)) {
      setEditing(t);
      return;
    }
    fromEl.style.viewTransitionName = MORPH_NAME;
    const transition = document.startViewTransition(() => {
      fromEl.style.viewTransitionName = '';
      flushSync(() => setEditing(t));
    });
    transition.ready.catch(() => {}); // ha a böngésző kihagyja a mozgást (pl. épp rejtett lap), az nem hiba
    trackTransition(transition); // a szerkesztő nem sürgős frissítései megvárják a végét
  }

  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { view, changeView, gridRef } = useListView();
  // a „Vászon”: a videotékának saját látványa van, net nélkül pedig nem lenne kép
  const canvasFits = useMediaQuery(CANVAS_QUERY);
  const theme = useTheme();
  const canvas = canvasFits && view === 'list' && theme !== 'teka' && online;

  const franchiseName = useMemo(
    () => new Map(franchises.map((f) => [f.id, f.name])),
    [franchises]
  );

  // az app ikonján ugyanannyi olvasatlan, amennyit a harang mutat (kódaudit #20)
  const titleById = useMemo(() => new Map(titles.map((t) => [t.id, t])), [titles]);
  const unreadCount = shownNotifications(notifications, titleById, franchiseName).filter((n) => !n.read_at).length;
  useAppBadge(unreadCount);

  // az alapszűrő (terv-3 158.7): a saját, ha a Beállítások Lista szakaszában megadta, különben az eredeti
  const listDefaults = useMemo(() => defaultFilters(settings.default_filters), [settings.default_filters]);
  const f = useListFilters({ titles, statuses, franchises, orders, franchiseName, defaults: listDefaults });
  const { visible, ofType, filterKey, searching } = f;

  // a keresőben ezek alapján látszik, mi van már a listán
  const existingKeys = useMemo(() => new Set(titles.map(titleKey)), [titles]);

  // A nap filmje (terv-3 143): a letöltött (vagy – terv-3 158.6, a Beállítások Ajánlások szakaszából – minden)
  // megnézendő filmek közül a mai; az adatlapja a sorsolóval nyílik
  const pickAll = settings.pick_source === 'all';
  const pool = useMemo(() => pickPool(titles, pickAll ? 'all' : 'downloaded'), [titles, pickAll]);
  function openPick() {
    const row = dailyPick(pool, userId);
    if (!row) {
      toast({ text: `Nincs ${pickAll ? '' : 'letöltött, '}megnézendő film – a nap filmjét ezek közül sorsolom.` });
      return;
    }
    setPicked(true);
    openEditor(row);
  }
  const pick = picked ? { pool, another: (id) => anotherPick(pool, id, userId) } : null;

  useMissingLogos(!loading && !readOnly, titles, franchises, data.setFranchises);

  // a szűrősor eredeti helye: lapozáskor ide görget (a letapadt szűrősorhoz nem lehetne)
  const filtersAnchorRef = useRef(null);
  // hány cím egy oldalon (terv-3 156.3, a Beállítások Lista szakaszából, eszközönként): telefonon a címek száma, az asztali
  // listanézetben a sorok, rácsban az oszlopok × a választott sorok száma (mindig teli sorok)
  const pageSizes = usePageSizes();
  const gridColumns = useGridColumns(gridRef, isDesktop);
  const pageSize = isPhone ? pageSizes.phone : isDesktop && view === 'list' ? pageSizes.list : gridColumns * pageSizes.grid;
  const listShown = !loading && !loadError;
  const { page, pageCount, paged, changePage, paging } = usePaging(visible, filterKey, pageSize, filtersAnchorRef, listShown);
  const { headRef, filtersRef, filtersStuck, fabHidden } = useCollapsingHeader(listShown, adding);

  const changes = useListChanges({
    data,
    keepShown: f.keepShown,
    releaseFranchise: f.releaseFranchise,
    openFranchises: () => openDialog('franchises'),
  });
  const { handleAdded, handleRowUpdated, requestDelete } = changes;

  // „Döntésre vár” (terv-3 150): az ncore-könyvjelzők – csak friss, írható listán (net nélkül nem dönthető)
  const inbox = useNcoreInbox({ ready: listShown && !stale && !readOnly, existingKeys, onAdded: handleAdded });
  const onUpdatedQuiet = (row) => handleRowUpdated(row, false); // a gyűjtemény-ablakokból: nem kérdez értékelést

  // letöltési mappa (terv-3 151): asztali Chrome-ban a kiválasztott mappa új / eltűnt filmjei – csak friss, írható listán
  const folder = useDownloadFolder({
    userId,
    ready: listShown && !stale && !readOnly,
    titles,
    titlesRef: data.titlesRef,
    statuses,
    existingKeys,
    onAdded: handleAdded,
    onUpdated: onUpdatedQuiet,
    // a harang friss listája (a „Letöltve” bejegyzések után)
    reloadNotifications: notes.reload,
  });

  // tömeges szerkesztés (terv-3 145, Norbi döntése): csak az asztali listanézetben, írható listán
  const bulk = useBulkEdit({
    enabled: listShown && isDesktop && view === 'list' && !readOnly,
    visible,
    paged,
    filterKey,
    statuses,
    franchises,
    rowOf: (id) => data.titlesRef.current.find((t) => t.id === id),
    show: onUpdatedQuiet,
    requestDelete,
    orderOf: changes.orderOf,
    restoreOrder: changes.restoreOrder,
  });

  useLiveTitles(!loading && !readOnly && !failed, userId, {
    data,
    notes,
    replaceTitle: changes.replaceTitle,
  });

  // a Franchise-ok ablakból („Szűrés erre”): a lista ennek a franchise-nak minden címét mutatja, a lista
  // elejére görget
  function showFranchise(id) {
    f.showFranchise(id);
    closeDialog();
    filtersAnchorRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }

  // a „Cím hozzáadása” panel (opcionálisan kitöltött kereséssel), a lap tetején
  function openAdd(q = '') {
    setAddQuery(q);
    setAdding(true);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  }
  // a „Cím hozzáadása” panelt a Vissza gomb is bezárja (terv-3 62)
  useBackLayer(adding && !readOnly, () => setAdding(false));

  // gyorsindítók (terv-3 43): a telepített app ikonjának menüjéből /?nyit=… címmel indul – a lista
  // betöltése után egyszer megnyitja a kért részt, és a címből eltünteti a paramétert (újratöltéskor
  // ne nyíljon újra). Belépés nélkül a cím a belépés után is megmarad, így akkor nyílik.
  const shortcutDone = useRef(false);
  useEffect(() => {
    if (loading || shortcutDone.current) return;
    shortcutDone.current = true;
    const url = new URL(window.location.href);
    const target = url.searchParams.get('nyit');
    if (!target) return;
    url.searchParams.delete('nyit');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    if (loadError) return;
    SHORTCUTS[target]?.({ openAdd, openDialog, openPick });
  }, [loading, loadError]);

  // a ⋮ menü pontjai – a fejlécben és (asztalon, lejjebb görgetve) a letapadt szűrősorban is
  const moreItems = moreMenuItems({
    readOnly,
    errorInfo,
    openDialog,
    openSettings,
    pickCount: pool.length,
    pickAll,
    openPick,
    folder,
  });

  // a harang a fejlécben és a letapadt szűrősorban
  const bellProps = {
    notifications,
    titles,
    franchiseName,
    onOpenTitle: (t) => openEditor(t),
    onRead: notes.readNotifications,
    onRemove: notes.removeNotifications,
    readOnly,
  };

  return (
    // data-list: honnan jön a lista (a teszt ezen várja meg a friss adatot); data-docked: asztalon a lábléc (és a
    // lapozó, ha van) az ablak alján – egyoldalas találatnál is ugyanaz a keskeny lábléc (átnézés K4)
    <main
      data-list={loading ? 'loading' : stale ? 'stale' : 'live'}
      data-docked={isDesktop ? '' : undefined}
      // asztalon összecsukva a fejléc sávja is felgördül (CSS: --head-c 0) – a nyitott „Cím hozzáadása” panelnél nem
      data-head-away={adding && !readOnly ? undefined : ''}
      // net nélkül a tiltott vezérlők halványabbak (CSS, átnézés J3)
      data-readonly={readOnly ? '' : undefined}
      // van kijelölt cím (terv-3 145): minden sor jelölőnégyzete látszik, alul a műveletsáv
      data-selecting={bulk.count > 0 ? '' : undefined}
      // a táblázat balra zárva, mellette a „Vászon” (CSS, terv-3 176.1)
      data-canvas={canvas && listShown && visible.length > 0 ? '' : undefined}
    >
      <header className="top collapsing" ref={headRef}>
        {/* összecsukva a sáv bal szélén a kis cím (terv-3 99); felolvasónak a nagy cím elég */}
        <p className="top-compact" aria-hidden="true">
          <span className="long">Megnézendő filmek és sorozatok</span>
          <span className="short">Megnézendő filmek</span>
        </p>
        <div className="top-title">
          <NeonBrand />
          {/* a darabszám és a gombok helye betöltés közben (és betöltési hibánál) is megvan: semmi ne ugorjon arrébb,
              amikor a lista megjön */}
          {listShown ? (
            <p className="count">
              {/* a szám felvételkor dobban (terv-3 134, lib/flyPoster.js) */}
              <span className="count-n">{titles.length}</span> cím<span className="count-where"> a listán</span>
              {/* a tárolt lista látszik, a friss a háttérben jön (a sáv csak hibánál szól); telefonon mellette „a listán”
                  nem látszik (CSS) – keskeny kijelzőn nem férne ki */}
              {stale && online && !failed && <span className="muted"> · frissítés…</span>}
            </p>
          ) : (
            <p className="count" aria-hidden="true">
              &nbsp;
            </p>
          )}
        </div>
        <div className="account">
          {/* betöltés közben és csak olvasható módban is a helyén van, tiltva (terv-3 131, P1) */}
          <button
            type="button"
            className="primary"
            disabled={readOnly || !listShown}
            aria-expanded={adding && !readOnly}
            aria-controls="add-panel"
            onClick={() => (adding ? setAdding(false) : openAdd())}
          >
            Cím hozzáadása
          </button>
          {/* (a mappafigyelés alatt akkor is a lapon, ha épp nincs kérdés: nyitva „Mindenről döntöttél.” – terv-3 151) */}
          {listShown && !readOnly && (inbox.enabled || folder.handle || folder.waiting > 0) && (
            <NcoreInbox inbox={inbox} folder={folder} onOpenTitle={(t) => openEditor(t)} onSearch={openAdd} />
          )}
          {listShown ? <NotificationBell {...bellProps} /> : <span className="head-gap" aria-hidden="true" />}
          {/* az e-mail-címre kattintva a Beállítások Fiók szakasza: jelszó módosítása, kilépés mindenhol (terv-3 27, 156;
              net nélkül csak felirat) */}
          {readOnly ? (
            <span className="muted small">{session.user.email}</span>
          ) : (
            <button
              type="button"
              className="muted small account-email"
              title="Fiók: jelszó módosítása, kilépés mindenhol"
              aria-label={`${session.user.email} – fiók beállításai`}
              onClick={() => openSettings('account')}
            >
              {session.user.email}
            </button>
          )}
          {/* telefonon a ⋮ menü mellett nem látszik (CSS, terv-3 174.3): ott a Beállítások → Fiókban van */}
          <button type="button" className="ghost sign-out" onClick={signOut}>
            Kilépés
          </button>
          {/* világos / sötét téma (terv-3 50, Norbi kérése: a ⋮ menü mellett) */}
          <ThemeToggle />
          {/* a ritkábban használt műveletek a ⋮ menüben (mint a Chrome-ban); az importok a Beállítások Adatok
              szakaszából nyílnak (a tömeges import csak asztali nézetben – de az ablaka keskenyebben is a lapon van:
              nyitva, a beírt címekkel, ne tűnjön el, ha a böngésző közben 1400 px alá szűkül) */}
          {listShown ? (
            <>
              <MoreMenu items={moreItems} />
              <ImdbRatingsImport
                ref={imdbImportRef}
                titles={titles}
                onApplied={changes.applyRatingsLocally}
                onAdded={handleAdded}
              />
              <BulkImport ref={bulkImportRef} existingKeys={existingKeys} onAdded={handleAdded} />
            </>
          ) : (
            <span className="head-gap" aria-hidden="true" />
          )}
        </div>
      </header>

      {/* betöltés közben csontváz: a nézetnek megfelelő sorok / kártyák körvonala */}
      {loading && <ListSkeleton table={isDesktop && view === 'list'} />}
      {loadError && (
        <p className="state error" role="alert">
          {loadError}
        </p>
      )}
      {/* net nélkül (vagy ha a szerver nem érhető el): a tárolt / már betöltött lista, csak olvasható */}
      {!loading && !loadError && (!online || (stale && failed)) && (
        <p className="offline-note" role="status">
          {/* a szöveg a valódi ok szerint (S10): van net, csak a szerver nem válaszol */}
          <strong>{online ? 'A szerver most nem érhető el.' : 'Nincs internetkapcsolat.'}</strong>{' '}
          {stale ? `A lista a ${snapshotTime(stale)}-kor elmentett állapotot mutatja; most` : 'Most'} csak nézelődni
          lehet.{' '}
          {online ? 'Hamarosan magától újrapróbálom.' : 'Ha visszajön a net, magától frissül.'}
        </p>
      )}

      {!loading && !loadError && (
        <>
          {adding && !readOnly && (
            <TitleSearch
              key={addQuery}
              initialQuery={addQuery}
              existingKeys={existingKeys}
              recommendSeeds={recommendSeeds(titles)}
              onAdded={handleAdded}
              onPreview={openEditor}
              onPerson={(person) => openEditor({ person })}
              onClose={() => setAdding(false)}
            />
          )}

          <div ref={filtersAnchorRef} className="filters-anchor" aria-hidden="true" />
          <FilterBar
            f={f}
            isPhone={isPhone}
            isDesktop={isDesktop}
            view={view}
            changeView={changeView}
            sectionRef={filtersRef}
            stuck={filtersStuck}
            // nyitott „Cím hozzáadása” panelnél a fejléc sávja marad (benne ezek), a letapadt sávban csak a „↑”; a „+”
            // csak olvasható módban is a helyén van, tiltva: nélküle a szűrősor másként törne, és a lista megugrana
            stuckTools={
              !adding && (
                <>
                  <button
                    type="button"
                    className="primary"
                    aria-label="Cím hozzáadása"
                    title="Cím hozzáadása"
                    disabled={readOnly}
                    onClick={() => openAdd()}
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                  <NotificationBell quiet {...bellProps} />
                  <MoreMenu items={moreItems} />
                </>
              )
            }
          />

          {/* a zászlóval kiemelt címek (terv-3 163): a szűrőktől függetlenül mind; keresés közben és franchise-ra szűrve
              nincs */}
          {!searching && !f.franchiseChosen && <PriorityBand titles={titles} onOpen={openEditor} />}

          {/* franchise-ra szűrve: a gyűjtemény sávja (hány címét láttad; az ablakban a TMDB-gyűjtemények, a további címek, kézi hozzárendelés) */}
          {f.franchiseChosen && !searching && franchiseName.has(Number(f.franchise)) && (
            <FranchiseCollection
              key={f.franchise}
              franchise={franchises.find((x) => String(x.id) === f.franchise)}
              franchiseNames={franchiseName}
              titles={titles}
              orders={orders}
              onAdded={handleAdded}
              onUpdated={onUpdatedQuiet}
              onOrderChanged={changes.handleOrderChanged}
              onFranchiseUpdated={changes.handleFranchiseUpdated}
              onRename={changes.handleRenameFranchise}
              onDelete={changes.handleDeleteFranchise}
              readOnly={readOnly}
            />
          )}

          <SearchHighlight.Provider value={f.highlight}>
          {/* keresésnél: elírás javítva, ill. a franchise neve szerinti találatok (terv-3 66) */}
          {searching && visible.length > 0 && (f.corrected.length > 0 || f.frMatches) && <SearchNote f={f} />}

          {/* üres állapot: net nélkül (readOnly) a hozzáadó gombok nem látszanak (kódaudit #8) */}
          {titles.length === 0 ? (
            <EmptyState
              title="A listád még üres"
              text="Keress rá egy filmre vagy sorozatra, vagy válassz a népszerűek közül."
            >
              {!readOnly && (
                <button type="button" className="primary" onClick={() => openAdd()}>
                  Első cím hozzáadása
                </button>
              )}
              {isDesktop && !readOnly && (
                <button type="button" className="ghost" onClick={() => bulkImportRef.current?.open()}>
                  Tömeges import
                </button>
              )}
            </EmptyState>
          ) : ofType.length === 0 ? (
            <EmptyState
              title={`Még nincs ${f.type === 'tv' ? 'sorozat' : 'film'} a listádon`}
              text="Váltsd át a típust, vagy adj hozzá egyet."
            >
              {!readOnly && (
                <button type="button" className="primary" onClick={() => openAdd()}>
                  {f.type === 'tv' ? 'Sorozat' : 'Film'} hozzáadása
                </button>
              )}
              <button type="button" className="ghost" onClick={() => f.changeType(f.type === 'tv' ? 'movie' : 'tv')}>
                {f.type === 'tv' ? 'Filmek' : 'Sorozatok'} mutatása
              </button>
            </EmptyState>
          ) : visible.length === 0 && searching ? (
            // a keresés a listán nem talált: egy kattintással a TMDB-n keres tovább
            <EmptyState
              title={`Nincs „${f.query.trim()}” a listádon`}
              text={
                f.atSearchFilters
                  ? 'A címekben, az eredeti címekben és a franchise-ok nevében kerestem, a szűrőktől függetlenül.'
                  : `A címekben, az eredeti címekben és a franchise-ok nevében kerestem, ezzel a szűréssel: ${f.filterSummary}.`
              }
            >
              {!readOnly && (
                <button type="button" className="primary" onClick={() => openAdd(f.query.trim())}>
                  Keresés a TMDB-n: „{f.query.trim()}”
                </button>
              )}
              {f.atSearchFilters ? (
                <button type="button" className="ghost" onClick={() => f.changeQuery('')}>
                  Keresés törlése
                </button>
              ) : (
                <button type="button" className="ghost" onClick={f.clearFilters}>
                  Szűrők törlése
                </button>
              )}
            </EmptyState>
          ) : visible.length === 0 ? (
            <EmptyState title="Nincs a szűrésnek megfelelő cím" text={`Szűrés: ${f.filterSummary}.`}>
              <button type="button" className="primary" onClick={f.clearFilters}>
                Szűrők törlése
              </button>
              {!readOnly && (
                <button type="button" className="ghost" onClick={() => openAdd()}>
                  Felfedezés
                </button>
              )}
            </EmptyState>
          ) : isDesktop && view === 'list' ? (
            <TitleTable
              entries={paged}
              statuses={statuses}
              franchises={franchises}
              onCreateFranchise={changes.handleCreateFranchise}
              onDeleteFranchise={changes.handleDeleteFranchise}
              onRenameFranchise={changes.handleRenameFranchise}
              onEdit={openEditor}
              onUpdated={handleRowUpdated}
              onDelete={requestDelete}
              readOnly={readOnly}
              paging={paging}
              reflowKey={filterKey}
              bulk={bulk}
              canvas={canvas && !(adding && !readOnly)} // a nyitott „Cím hozzáadása” panelre rálógna
            />
          ) : (
            <Reflow trigger={filterKey} boxRef={gridRef}>
              <ul
                ref={gridRef}
                className="grid"
                data-movies={f.type === 'movie' ? '' : undefined} // csak filmek: a kártyán nem kell kiírni, hogy „Film”
                data-paging={paging ? '' : undefined}
              >
                {paged.map((e) => (
                  <li key={e.key} data-flip={e.key}>
                    <PosterCard
                      title={e.title}
                      item={e.item}
                      franchise={franchiseName.get(e.title.franchise_id)}
                      onEdit={openEditor}
                    />
                  </li>
                ))}
              </ul>
            </Reflow>
          )}
          </SearchHighlight.Provider>

          {ofType.length > 0 && (
            <Pagination
              page={page}
              pageCount={pageCount}
              total={visible.length}
              pageSize={pageSize}
              onChange={changePage}
              docked={isDesktop} // asztalon lista- és rácsnézetben is az ablak alján (egységesen, Norbi kérése, 2026-10-15)
            />
          )}
          {bulk.count > 0 && <BulkBar bulk={bulk} statuses={statuses} franchises={franchises} />}
        </>
      )}

      {dialog === 'franchises' && (
        <FranchisesDialog
          franchises={franchises}
          titles={titles}
          orders={orders}
          onCreate={changes.handleCreateFranchise}
          onRename={changes.handleRenameFranchise}
          onDelete={changes.handleDeleteFranchise}
          onShow={showFranchise}
          onAdded={handleAdded}
          onUpdated={onUpdatedQuiet}
          onOrderChanged={changes.handleOrderChanged}
          onFranchiseUpdated={changes.handleFranchiseUpdated}
          onClose={closeDialog}
          readOnly={readOnly}
        />
      )}
      {dialog === 'people' && (
        <PeopleDialog
          titles={titles}
          userId={userId}
          onClose={closeDialog}
          onPreview={(item) => openEditor(item)}
          onPerson={(person) => openEditor({ person })}
          onAdded={handleAdded}
          readOnly={readOnly}
        />
      )}
      {dialog === 'toplists' && (
        <ToplistsDialog
          titles={titles}
          onClose={closeDialog}
          onPreview={(item) => openEditor(item)}
          onAdded={handleAdded}
          readOnly={readOnly}
        />
      )}
      {dialog === 'stats' && <StatsDialog titles={titles} franchiseName={franchiseName} onClose={closeDialog} />}

      {dialog === 'manual' && <ManualDialog onClose={closeDialog} />}
      {dialog === 'settings' && (
        <SettingsDialog
          section={settingsSection}
          onClose={closeSettings}
          context={{
            folder,
            readOnly,
            isDesktop,
            gridColumns,
            titles,
            franchiseName,
            imdbImport: imdbImportRef,
            bulkImport: bulkImportRef,
            email: session.user.email,
            userId: session.user.id,
            listFilters: f,
            // a harang listája újra (az Értesítések szakasz be- / kikapcsolása után – terv-3 158.9)
            reloadNotifications: notes.reload,
            onRestored: data.reloadAfterRestore,
            errorInfo,
            openAfter: (name) => (afterSettings.current = name),
          }}
        />
      )}

      {dialog === 'errors' && <ErrorsDialog userId={userId} onChanged={refreshErrorInfo} onClose={closeDialog} />}

      {/* telefonon lebegő "+" gomb a fejléc "Cím hozzáadása" gombja helyett (a CSS csak
          640 px alatt mutatja); lefelé görgetéskor elhúzódik; nyitott panelnél nincs (takarná a találatokat – J7) */}
      {!loading && !loadError && !readOnly && !adding && (
        <button
          type="button"
          className={fabHidden ? 'fab hidden' : 'fab'}
          aria-label="Cím hozzáadása"
          aria-expanded={adding}
          aria-controls="add-panel"
          onClick={() => openAdd()}
        >
          <svg
            viewBox="0 0 24 24"
            width="26"
            height="26"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      )}

      {editing && (
        <TitleEditor
          title={editing}
          titles={titles}
          statuses={statuses}
          franchises={franchises}
          onCreateFranchise={changes.handleCreateFranchise}
          onDeleteFranchise={changes.handleDeleteFranchise}
          onRenameFranchise={changes.handleRenameFranchise}
          existingKeys={existingKeys}
          onAdded={handleAdded}
          onChanged={changes.replaceTitle}
          orderOf={changes.orderOf}
          restoreOrder={changes.restoreOrder}
          onDelete={requestDelete}
          readOnly={readOnly}
          morphTo={editorFrom.current}
          pick={pick}
          onClose={() => {
            setEditing(null);
            setPicked(false);
            // a „Kiemelt” sávból nyitott cím közben lekerülhetett onnan (pl. Megnézve): a kapszulája már nem kaphatja
            // vissza a fókuszt, a sáv elejére (ha már sáv sincs, a szűrőkre) kerül
            const from = editorFrom.current;
            if (from && !from.isConnected && from.matches('.prio-thumb')) {
              const next = document.querySelector('.prio-item') ?? document.querySelector('.filters button');
              next?.focus({ preventScroll: true });
            }
          }}
        />
      )}

      <PullRefresh enabled={!loading} onRefresh={data.pullRefresh} />
      <Toaster />
    </main>
  );
}
