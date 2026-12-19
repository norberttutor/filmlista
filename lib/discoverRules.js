// A Felfedezés szabályai (terv-3 158.8; a kliens és a szerver közös leírása – React és szerverfüggés nélkül). Az alap
// a régi, beégetett működés: magyar megjelenés, angol vagy magyar eredeti nyelv, animáció és dokumentum- /
// valóságműsor nélkül (Norbit a magyar szinkronos címek érdeklik – CLAUDE.md). A felhasználó a Beállítások Ajánlások
// szakaszában kapcsolja (user_settings.discover), a kérésben egy négyjegyű 0 / 1 jelsor (?r=1000) – a szerver és a
// böngésző gyorsítótárának kulcsában is.
export const DISCOVER_RULES = [
  {
    key: 'hu_only',
    title: 'Csak Magyarországon megjelent címek',
    description: 'Film: hazai mozi- vagy digitális megjelenés; sorozat: magyar előfizetéses streaming',
  },
  {
    key: 'other_lang',
    title: 'Más nyelvű eredeti',
    description: 'Nem angol és nem magyar eredeti nyelvű címek – ezeknek ritkábban van szinkronja',
  },
  { key: 'animation', title: 'Animációs filmek és sorozatok', description: 'Rajz- és animációs filmek, animék' },
  {
    key: 'docs',
    title: 'Dokumentum- és valóságműsorok',
    description: 'Dokumentumfilm, valóságshow, talkshow, hírek, szappanopera',
  },
];

export const DISCOVER_DEFAULTS = { hu_only: true, other_lang: false, animation: false, docs: false };

// a mentett (részleges / null) értékből a teljes szabálykészlet
export const discoverRules = (saved) => ({ ...DISCOVER_DEFAULTS, ...(saved ?? {}) });

export const rulesParam = (rules) => DISCOVER_RULES.map((r) => (rules[r.key] ? '1' : '0')).join('');

// a kérés ?r= paraméteréből (hibás / hiányzó: az alap)
export function parseRules(param) {
  if (!/^[01]{4}$/.test(param ?? '')) return { ...DISCOVER_DEFAULTS };
  return Object.fromEntries(DISCOVER_RULES.map((r, i) => [r.key, param[i] === '1']));
}

export const isDefaultRules = (rules) => rulesParam(rules) === rulesParam(DISCOVER_DEFAULTS);
