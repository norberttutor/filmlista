// A fő lista ⋮ menüjének pontjai (components/MoreMenu.js) – a fejlécben és (asztalon, lejjebb görgetve) a letapadt
// szűrősorban is (components/Watchlist.js)

// a ⋮ menü pontjai, amelyek net nélkül nem működnének (csak olvasható módban nem látszanak); a
// Színészek ablak a TMDB-ről számol (M4)
const ONLINE_ONLY = ['people', 'toplists', 'errors'];

// openDialog(név): a Watchlist ablakai; openSettings(szakasz?): a Beállítások ablak; errorInfo: a hibanapló
// számlálója (terv-3 113); pickCount / openPick: A nap filmje készletének mérete és megnyitása (terv-3 143); folder:
// useDownloadFolder (terv-3 151); pickAll: A nap filmje minden megnézendő filmből sorsol (terv-3 158.6)
export function moreMenuItems({ readOnly, errorInfo, openDialog, openSettings, pickCount, pickAll, openPick, folder }) {
  const pickFrom = pickAll ? 'megnézendő' : 'letöltött, megnézendő';
  // a letöltési mappa elveszett engedélye: a Beállítások pont szól róla, és rögtön a mappa szakaszát nyitja (magától a
  // mappa nem kér engedélyt)
  const folderAsks = !readOnly && folder.supported && folder.handle && folder.permission !== 'granted';
  return [
    // A nap filmje (terv-3 143): üres készletnél tiltva – a leírás mondja meg, miért
    {
      id: 'pick',
      label: 'A nap filmje',
      description: pickCount
        ? `Egy film a ${pickFrom}k közül – naponta új, de kérhetsz másikat`
        : `Nincs ${pickFrom} film – ezek közül sorsolok`,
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
    // Beállítások (terv-3 156, 158): Kinézet, Lista, Ajánlások, Értesítések, Letöltési mappa, Adatok, Fiók, Névjegy
    {
      id: 'settings',
      label: 'Beállítások',
      description: folderAsks
        ? `A letöltési mappához (${folder.folderName}) engedély kell – kattints ide`
        : 'Kinézet, ajánlások, értesítések, importok, mentések, jelszó, kilépés',
      icon: 'settings',
      onSelect: () => openSettings(folderAsks ? 'folder' : null),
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
