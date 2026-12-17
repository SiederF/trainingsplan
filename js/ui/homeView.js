/**
 * homeView.js — Startseite: wo stehe ich, was ist heute dran.
 *
 * Die Seite beantwortet drei Fragen in dieser Reihenfolge, weil man sie
 * in dieser Reihenfolge stellt: Was mache ich heute? Wie steht die
 * Woche? Und wie weit bin ich beim eigentlichen Ziel, dem Grad?
 *
 * Reine Darstellung — gerechnet wird in core/stats.js und core/metrics.js.
 */

import { el, clear, num } from './dom.js';
import { icon, iconFact } from './icons.js';
import { ring, balken, latte } from './gauges.js';
import { musikBlock } from './musikView.js';
import { FENSTER, uebersicht, serie, proWoche, wochenfortschritt, tageSeitLetzter } from '../core/stats.js';
import { hangProzent, einordnung, kiloBis, BENCHMARKS } from '../core/metrics.js';
import { bestenGrad, ZIELGRAD } from '../core/climbing.js';

const WOCHENTAG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

function begruessung() {
  const h = new Date().getHours();
  if (h < 5) return 'Noch wach';
  if (h < 11) return 'Guten Morgen';
  if (h < 14) return 'Mahlzeit';
  if (h < 18) return 'Guten Tag';
  return 'Guten Abend';
}

export function renderHome(root, ctx) {
  const { week, layout, dayIndex, log, boulders, completed, settings,
          hangLast, fenster, onFenster, onStart, onTab } = ctx;
  clear(root);

  const heute = layout[dayIndex];
  const u = uebersicht(log, boulders, fenster);
  const wf = wochenfortschritt(layout, week.n, completed);

  /* ---- Begrüssungsband ---------------------------------------- */
  root.appendChild(el('div.hero', {},
    el('p.hero__gruss', { text: begruessung() }),
    el('h2.hero__tag', { text: WOCHENTAG[new Date().getDay()] }),
    el('p.hero__block', { text: `Woche ${week.n} von ${ctx.wochenGesamt} · ${week.blockName.split(' — ')[0]}` })
  ));

  /* ---- Heute ---------------------------------------------------- */
  const erledigtHeute = heute && completed[week.n + '.' + heute.id];
  if (heute) {
    const saetze = heute.items.reduce((n, it) => n + (it.sets || 1), 0);
    root.appendChild(el('button.today' + (erledigtHeute ? '.today--done' : ''), {
      type: 'button', onclick: () => (erledigtHeute ? onTab('plan') : onStart(heute))
    },
      el('div.today__text', {},
        el('p.today__kicker', { text: erledigtHeute ? 'Heute erledigt' : 'Heute' }),
        el('h3.today__title', { text: heute.title }),
        el('div.today__facts', {},
          iconFact('uhr', heute.duration.replace(' min', ''), 'min'),
          iconFact('stapel', String(saetze), saetze === 1 ? 'Satz' : 'Sätze'))
      ),
      el('span.today__go', {}, icon(erledigtHeute ? 'haken' : 'play', 22))
    ));
  } else {
    root.appendChild(el('div.today.today--rest', {},
      el('div.today__text', {},
        el('p.today__kicker', { text: 'Heute' }),
        el('h3.today__title', { text: 'Ruhetag' }),
        el('p.today__note', { text: 'Regeneration ist Teil des Plans, nicht die Lücke dazwischen.' }))
    ));
  }

  /* ---- Woche als Ring plus Kennzahlen --------------------------- */
  const pause = tageSeitLetzter(log, boulders);
  // Die Beschriftung steht neben dem Ring, nicht darunter: unter einem
  // 112-Pixel-Ring bricht jede Zeile um und schiebt die Karte auseinander.
  root.appendChild(el('div.card.weekcard', {},
    ring({
      anteil: wf.anteil, groesse: 128,
      wert: `${wf.erledigt}/${wf.geplant}`,
      einheit: 'Einheiten',
      ton: wf.anteil >= 1 ? 'rest' : 'accent'
    }),
    el('div.weekcard__seite', {},
      el('p.card__titel', { text: 'Diese Woche' }),
      zahl(String(serie(log, boulders)), 'Tage in Folge'),
      zahl(pause == null ? '–' : String(pause), pause === 1 ? 'Tag Pause' : 'Tage Pause'),
      zahl(String(u.felstage), u.felstage === 1 ? 'Felstag' : 'Felstage')
    )
  ));

  /* ---- Musik ----------------------------------------------------- */
  root.appendChild(el('div.card.sect', {},
    el('div.sect__kopf', {},
      el('span.sect__ikon', {}, icon('play', 16)),
      el('h3.sect__titel', { text: 'Musik' })),
    // Kein onChange, das die Seite neu zeichnet: Der Block zeichnet sich
    // selbst. Zeichnete die Seite zusätzlich neu, entstünde für einen
    // Moment ein zweiter Block, und da appendChild den Knoten verschiebt,
    // landete der laufende Player im bereits verworfenen Baum.
    musikBlock()));

  /* ---- Zeitfenster ---------------------------------------------- */
  const segment = el('div.seg', { role: 'tablist' });
  FENSTER.forEach(f => segment.appendChild(el('button.seg__btn', {
    type: 'button', role: 'tab', 'aria-selected': String(f.id === fenster),
    text: f.label, onclick: () => onFenster(f.id)
  })));
  root.appendChild(segment);

  /* ---- Kacheln je Trainingsart ---------------------------------- */
  const KACHELN = [
    { id: 'finger', name: 'Finger', ikon: 'hantel' },
    { id: 'pull',   name: 'Zug',    ikon: 'stapel' },
    { id: 'push',   name: 'Druck',  ikon: 'flamme' },
    { id: 'core',   name: 'Rumpf',  ikon: 'rad' }
  ];
  const kacheln = el('div.tiles');
  KACHELN.forEach(k => kacheln.appendChild(el('div.tile.tile--' + k.id, {},
    el('span.tile__ikon', {}, icon(k.ikon, 18)),
    el('span.tile__wert', { text: String(u.gruppen[k.id]) }),
    el('span.tile__name', { text: k.name })
  )));
  root.appendChild(kacheln);
  root.appendChild(el('p.hint', { text: 'Sätze je Trainingsart im gewählten Zeitraum.' }));

  /* ---- Sätze je Woche ------------------------------------------- */
  const verlauf = proWoche(log, 8);
  if (verlauf.length > 1) {
    root.appendChild(el('div.card', {},
      el('p.card__titel', { text: 'Sätze je Woche' }),
      balken(verlauf.map(v => ({ wert: v.saetze, label: v.woche, aktiv: v.woche === week.n })),
             { beschriftung: w => String(w.label) })
    ));
  }

  /* ---- Fingerkraft zum Ziel ------------------------------------- */
  const pct = hangProzent(settings.koerpergewicht, hangLast);
  if (pct != null) {
    const ein = einordnung(pct);
    const fehlt = kiloBis(settings.koerpergewicht, 158, hangLast);
    root.appendChild(el('div.card', {},
      el('p.card__titel', { text: 'Fingerkraft im Verhältnis zum Körpergewicht' }),
      el('div.bigrow', {},
        el('div', {},
          el('span.big', { text: num(pct) }),
          el('span.big__unit', { text: '%' }),
          el('p.big__lab', { text: 'Max Hang, 20 mm' })),
        ein?.erreicht
          ? el('div', {}, el('span.big.big--klein', { text: ein.erreicht.grad.split(' / ')[0].replace('Font ', '') }),
                          el('p.big__lab', { text: 'entspricht etwa' }))
          : null
      ),
      latte({
        wert: pct, von: 110, bis: 165,
        marken: BENCHMARKS.map(b => ({ wert: b.pct, label: b.grad }))
      }),
      el('p.hint', {
        text: fehlt > 0
          ? `Bis zur 7c-Marke von 158 % fehlen rund ${num(fehlt)} kg Zusatzlast.`
          : 'Die 7c-Marke ist erreicht — ab hier entscheiden Technik und Explosivkraft.'
      })
    ));
  }

  /* ---- Grad ------------------------------------------------------ */
  const best = bestenGrad(boulders, 90);
  root.appendChild(el('div.card', {},
    el('p.card__titel', { text: 'Grad' }),
    el('div.bigrow', {},
      el('div', {}, el('span.big', { text: best || '–' }),
                    el('p.big__lab', { text: 'bestes der letzten 90 Tage' })),
      el('div', {}, el('span.big.big--ziel', { text: ZIELGRAD }),
                    el('p.big__lab', { text: 'Ziel' }))
    ),
    el('button.btn.btn--wide', { type: 'button', text: 'Boulder eintragen', onclick: () => onTab('progress') })
  ));
}

function zahl(wert, label) {
  return el('div.kpi', {},
    el('span.kpi__wert', { text: wert }),
    el('span.kpi__lab', { text: label }));
}
