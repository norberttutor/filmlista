// A fő lista ⋮ menüjének pontjai (components/MoreMenu.js) – a fejlécben és (asztalon, lejjebb görgetve) a letapadt
// szűrősorban is (components/Watchlist.js)
import { downloadListCsv } from '@/lib/exportList';
import { checkedText } from '@/lib/downloadFolder';

// a ⋮ menü pontjai, amelyek net nélkül nem működnének (csak olvasható módban nem látszanak); a
// Színészek ablak a TMDB-ről számol (M4)
const ONLINE_ONLY = ['imdb', 'bulk', 'backups', 'password', 'people', 'toplists', 'errors', 'folder'];

// a „Letöltési mappa” pont leírása (terv-3 151)
function folderDescription(folder) {
  if (!folder.handle) return 'Válaszd ki, hol vannak a letöltött filmjeid – a Letöltve jelölés magától frissül';
  if (folder.permission !== 'granted') return `${folder.folderName} · engedély kell az olvasásához – kattints ide`;
  if (folder.error) return `${folder.folderName} · ${folder.error}`;
  const when = folder.info?.checkedAt ? ` · ellenőrizve ${checkedText(folder.info.checkedAt)}` : '';
  return `${folder.folderName}${when} – a Letöltve jelölés magától frissül`;
}

// openDialog(név): a Watchlist ablakai; imdbImport / bulkImport: az importok ref-jei (a saját ablakukat /
// fájlválasztójukat nyitják); errorInfo: a hibanapló számlálója (terv-3 113); pickCount / openPick: A nap filmje
// készletének mérete és megnyitása (terv-3 143); folder: useDownloadFolder, chooseFolder: a mappaválasztó (terv-3 151)
export function moreMenuItems({
  isPhone,
  isDesktop,
  readOnly,
  titles,
  franchiseName,
  errorInfo,
  openDialog,
  imdbImport,
  bulkImport,
  pickCount,
  openPick,
  folder,
  chooseFolder,
}) {
  return [
    // A nap filmje (terv-3 143): letöltött, megnézendő film nélkül tiltva – a leírás mondja meg, miért
    {
      id: 'pick',
      label: 'A nap filmje',
      description: pickCount
        ? 'Egy film a letöltött, megnézendők közül – naponta új, de kérhetsz másikat'
        : 'Nincs letöltött, megnézendő film – ezek közül sorsolok',
      icon: 'dice',
      disabled: !pickCount,
      onSelect: openPick,
    },
    {
      id: 'stats',
      label: 'Statisztika',
      description: 'Havonta megnézett címek, műfajok, átlagos értékelés',
      icon: 'chart',
      onSelect: () => openDialog('stats'),
    },
    {
      id: 'franchises',
      label: 'Franchise-ok',
      description: 'Az összes franchise logóval, ábécérendben; gyűjtemény, szűrés, átnevezés',
      icon: 'stack',
      onSelect: () => openDialog('franchises'),
    },
    {
      id: 'people',
      label: 'Színészek és rendezők',
      description: 'Akiket követsz: a filmjeik megjelenés szerint; szólok, ha újat jelentenek be',
      icon: 'people',
      onSelect: () => openDialog('people'),
    },
    {
      id: 'toplists',
      label: 'Toplisták',
      description: 'A legjobb filmek és sorozatok IMDb szerint – műfaj és évtized szerint is',
      icon: 'trophy',
      onSelect: () => openDialog('toplists'),
    },
    // a CSV-fájl betöltése asztali / tableten végzett teendő: telefonon nincs (Norbi kérése)
    ...(isPhone
      ? []
      : [
          {
            id: 'imdb',
            label: 'IMDb import',
            description: 'Az IMDb-értékeléseid vagy a figyelőlistád (Watchlist) CSV-exportjából: csillagok, új címek',
            icon: 'star',
            onSelect: () => imdbImport.current?.open(),
          },
        ]),
    ...(isDesktop
      ? [
          {
            id: 'bulk',
            label: 'Tömeges import',
            description: 'Sok cím felvétele egyszerre, soronként egy címmel',
            icon: 'list',
            onSelect: () => bulkImport.current?.open(),
          },
          {
            id: 'export',
            label: 'Mentés letöltése',
            description: `A teljes lista (${titles.length} cím) CSV-fájlba – Excelben megnyitható`,
            icon: 'download',
            onSelect: () => downloadListCsv(titles, franchiseName),
          },
        ]
      : []),
    // letöltési mappa (terv-3 151): csak asztali Chrome-ban (File System Access API); mappa nélkül rögtön a
    // mappaválasztó, egyébként az ablak
    ...(folder.supported && !isPhone
      ? [
          {
            id: 'folder',
            label: 'Letöltési mappa',
            description: folderDescription(folder),
            icon: 'folder',
            onSelect: () => (folder.handle ? openDialog('folder') : chooseFolder()),
          },
        ]
      : []),
    // Beállítások (terv-3 156): egyelőre a Kinézet – téma (a videotéka is, D10) és színpár (terv-3 142)
    {
      id: 'settings',
      label: 'Beállítások',
      description: 'Kinézet: sötét, világos, OLED vagy videotéka-téma, a gombok és a neonfelirat színpárja',
      icon: 'settings',
      onSelect: () => openDialog('settings'),
    },
    {
      id: 'backups',
      label: 'Mentések',
      description: 'Heti automatikus mentés; mentés most, visszaállítás',
      icon: 'history',
      onSelect: () => openDialog('backups'),
    },
    {
      id: 'password',
      label: 'Jelszó módosítása',
      description: 'Új jelszó a belépéshez (a jelenlegivel)',
      icon: 'key',
      onSelect: () => openDialog('password'),
    },
    {
      id: 'manual',
      label: 'Felhasználói leírás',
      description: 'Minden funkció, képekkel',
      icon: 'book',
      onSelect: () => openDialog('manual'),
    },
    // hibanapló (terv-3 113): csak ha van mit mutatni
    ...(errorInfo.total > 0
      ? [
          {
            id: 'errors',
            label: errorInfo.unseen > 0 ? `Hibák (${errorInfo.unseen})` : 'Hibák',
            description: 'Ami a böngészőben elromlott (nálad vagy Mamánál) – másolható leírással',
            icon: 'alert',
            onSelect: () => openDialog('errors'),
          },
        ]
      : []),
  ].filter((item) => !readOnly || !ONLINE_ONLY.includes(item.id));
}
