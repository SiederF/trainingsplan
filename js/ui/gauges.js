/**
 * gauges.js — kleine Diagramme als SVG: Ring, Balkenreihe, Messlatte.
 *
 * Alles selbst gezeichnet statt mit einer Diagrammbibliothek: Die drei
 * Formen hier sind zusammen gut hundert Zeilen, eine Bibliothek wäre ein
 * Vielfaches an Gewicht für eine App, die offline starten soll.
 */

import { el } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

/**
 * Ring mit Zahl in der Mitte.
 * @param {object} o anteil 0..1, wert, einheit, label, ton ('accent'|'rest')
 */
export function ring({ anteil, wert, einheit, label, ton = 'accent', groesse = 112 }) {
  const r = 46, umfang = 2 * Math.PI * r;
  const svg = svgEl('svg', { viewBox: '0 0 110 110', width: groesse, height: groesse,
                             class: 'ring__svg', 'aria-hidden': 'true' });
  svg.appendChild(svgEl('circle', { cx: 55, cy: 55, r, class: 'ring__track' }));
  svg.appendChild(svgEl('circle', {
    cx: 55, cy: 55, r, class: 'ring__fill ring__fill--' + ton,
    'stroke-dasharray': umfang,
    'stroke-dashoffset': umfang * (1 - Math.max(0, Math.min(1, anteil)))
  }));

  return el('div.ring', { style: `width:${groesse}px` }, svg,
    el('div.ring__mitte', {},
      el('span.ring__wert', { text: String(wert) }),
      einheit ? el('span.ring__einheit', { text: einheit }) : null),
    label ? el('p.ring__label', { text: label }) : null);
}

/**
 * Balkenreihe, z. B. Sätze je Woche. Leere Daten ergeben nichts —
 * ein Diagramm aus Nullen behauptet mehr, als es weiss.
 */
export function balken(werte, { hoehe = 64, beschriftung = w => String(w.label) } = {}) {
  if (!werte.length) return null;
  const max = Math.max(...werte.map(w => w.wert), 1);

  const reihe = el('div.bars', { style: `height:${hoehe}px` });
  werte.forEach(w => {
    const anteil = w.wert / max;
    reihe.appendChild(el('div.bars__col' + (w.aktiv ? '.bars__col--aktiv' : ''), {
      title: `${beschriftung(w)}: ${w.wert}`
    },
      el('div.bars__stab', { style: `height:${Math.max(anteil * 100, 3)}%` }),
      el('span.bars__lab', { text: beschriftung(w) })
    ));
  });
  return reihe;
}

/**
 * Messlatte mit Marken: zeigt einen Wert in einer Spanne und wo die
 * Zwischenziele liegen. Für die Hanglast in Prozent Körpergewicht.
 */
export function latte({ wert, von, bis, marken = [], einheit = '%' }) {
  const pos = v => Math.max(0, Math.min(100, (v - von) / (bis - von) * 100));

  const spur = el('div.latte__spur', {},
    el('div.latte__fuell', { style: `width:${pos(wert)}%` }),
    ...marken.map(m => el('span.latte__marke' + (wert >= m.wert ? '.latte__marke--erreicht' : ''), {
      style: `left:${pos(m.wert)}%`, title: `${m.label}: ${m.wert}${einheit}`
    }))
  );

  return el('div.latte', {}, spur,
    el('div.latte__skala', {},
      el('span', { text: `${von}${einheit}` }),
      el('span', { text: `${bis}${einheit}` })));
}
