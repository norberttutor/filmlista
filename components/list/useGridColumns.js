'use client';

// A fő lista borítófalának oszlopszáma (terv-3 156.3): a rácsos lapméret = oszlopok × a választott sorok száma, így
// az utolsó sor mindig teli. Ha a rács a lapon van, a valódi oszlopszám (a számított grid-template-columns, átméretezéskor
// újra); ha nincs (listanézet, betöltés), becslés az ablak szélességéből a 12-boritofal.css / 32-lablec.css szabályai
// szerint (auto-fill, legkisebb kártyaszélesség + rés, két oldalt --gutter) és a sűrűségé (32b-suruseg.css, terv-3 156.4)
// – ha ezek változnak, itt is.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDensity } from '@/lib/density';

// [legkisebb kártyaszélesség, oszlopköz] px-ben: ≥ 1400 px / alatta; telefonon fix oszlopszám
const SIZES = {
  suru: { wide: [150, 16], narrow: [120, 14.4], phone: 4 },
  alap: { wide: [185, 24], narrow: [150, 20], phone: 3 },
  tagas: { wide: [235, 28], narrow: [190, 25.6], phone: 2 },
};

function estimate(width, isDesktop, density) {
  const sizes = SIZES[density] ?? SIZES.alap;
  if (width <= 640) return sizes.phone;
  const gutter = Math.min(48, Math.max(16, width * 0.04)); // --gutter: clamp(1rem, 4vw, 3rem)
  const [min, gap] = isDesktop ? sizes.wide : sizes.narrow;
  return Math.max(1, Math.floor((width - 2 * gutter + gap) / (min + gap)));
}

const countColumns = (el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter((t) => t && t !== 'none').length;

// gridRef: a borítófal (<ul class="grid">) ref-je; isDesktop: ≥ 1400 px (nagyobb kártyák)
export function useGridColumns(gridRef, isDesktop) {
  const [width, setWidth] = useState(() => document.documentElement.clientWidth); // a Watchlist csak a böngészőben fut
  const [measured, setMeasured] = useState(null);
  const observed = useRef(null);
  const observer = useRef(null);
  const density = useDensity();

  useEffect(() => {
    const onResize = () => setWidth(document.documentElement.clientWidth);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      observer.current?.disconnect();
    };
  }, []);

  // a rács megjelenése / cseréje / eltűnése után (a ref nem vált ki újrarajzolást – minden rajzolás után megnézzük)
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (el === observed.current) return;
    observer.current?.disconnect();
    observed.current = el;
    if (!el) {
      setMeasured(null);
      return;
    }
    const measure = () => setMeasured(countColumns(el) || null);
    measure();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  });

  // sűrűségváltáskor a rács szélessége nem változik (a ResizeObserver nem jelez): újramérés – a <html data-density>
  // jelző ekkor már az újé (lib/density.js)
  useLayoutEffect(() => {
    if (observed.current) setMeasured(countColumns(observed.current) || null);
  }, [density]);

  return measured ?? estimate(width, isDesktop, density);
}
