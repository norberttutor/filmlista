// A téma kulcsa és a kirajzolás előtti szkript (terv-3 50) – React nélkül, mert az app/layout.js
// (szerverkomponens) is használja. A többi: lib/theme.js.

export const THEME_LAST_KEY = 'filmlista-tema';
// a színpár (terv-3 142) – az Alapnál nincs jelző
export const PALETTE_LAST_KEY = 'filmlista-szinpar';
export const PALETTE_IDS = ['mergezo', 'vaporwave', 'melytenger', 'zoldsarga'];
// a fő lista sűrűsége (terv-3 156.4, lib/density.js) – eszközönként, az Alapnál nincs jelző
export const DENSITY_KEY = 'filmlista-suruseg';
export const DENSITY_IDS = ['suru', 'tagas'];
// az animációk kikapcsolása (terv-3 158.1, lib/motion.js) – eszközönként; bekapcsolva nincs jelző
export const MOTION_KEY = 'filmlista-mozgas';

// a kirajzolás előtti szkript (app/layout.js): az utoljára használt téma (világos / videotéka – D10 / OLED – terv-3
// 148), színpár, a lista sűrűsége és a kikapcsolt animáció (ez a megosztott oldalon is – a látogató eszköze); a
// megosztott nézési sorrend oldala (/sorrend/…) a látogató gépének beállítását követi (Norbi döntése) – változáskor is
// –, színpár nélkül; akkor is, ha a böngésző a tárolót tiltja (a mozgás kiolvasása ezért külön try)
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement,t,p;
try{if(localStorage.getItem('${MOTION_KEY}')==='off')d.dataset.motion='off';}catch(e){}
if(location.pathname.indexOf('/sorrend/')===0){var m=matchMedia('(prefers-color-scheme: light)');t=m.matches?'light':'dark';
m.addEventListener('change',function(e){if(e.matches)d.dataset.theme='light';else delete d.dataset.theme;});}
else{t=localStorage.getItem('${THEME_LAST_KEY}');p=localStorage.getItem('${PALETTE_LAST_KEY}');
var s=localStorage.getItem('${DENSITY_KEY}');if(${JSON.stringify(DENSITY_IDS)}.indexOf(s)>=0)d.dataset.density=s;}
if(t==='light'||t==='teka'||t==='oled')d.dataset.theme=t;
if(${JSON.stringify(PALETTE_IDS)}.indexOf(p)>=0)d.dataset.pal=p;}catch(e){}})();`;
