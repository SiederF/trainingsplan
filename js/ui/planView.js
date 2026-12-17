/**
 * planView.js — zeigt die Woche und den gewählten Tag.
 * Reine Darstellung; jede Aktion läuft über Rückrufe an app.js.
 */

import { el, clear, formatPrescription, formatRest, DAY_LABEL } from './dom.js';
import { getExercise } from '../data/exercises.js';
import { applyLevel, effectiveLevel, describeLevel } from '../core/progression.js';
import { boulderDaysWarning, anordnungsHinweis } from '../core/schedule.js';
import { hinweis as scheibenHinweis, hinweisKurzhantel } from '../core/plates.js';
import { videoBlock } from './videoView.js';
import { icon, iconFact } from './icons.js';

function exerciseRow(item, i, levels, stange = 8, griff = 2) {
  const ex = getExercise(item.ex);
  if (!ex) return null;

  const lvl = effectiveLevel(levels[item.ex]);
  const shown = applyLevel(item, lvl);
  const hinweis = describeLevel(item.ex, lvl);

  const info = el('div.ex__info', { hidden: true },
    el('p', { text: ex.desc }),
    videoBlock({ exerciseId: item.ex, name: ex.name }),
    ex.link && !ex.link.includes('youtube')
      ? el('p.ex__meta', {}, el('a', { href: ex.link, target: '_blank', rel: 'noopener', text: 'Quelle und Protokoll' }))
      : null
  );

  // Scheibenangabe für alles, was beladen wird: Langhantel wie
  // Kurzhantel. Die Weste braucht keine, da steckt man Gewichte ein.
  const scheiben = !shown.load ? null
    : item.ex.startsWith('sz_') ? scheibenHinweis(shown.load, stange)
    : ex.paar !== undefined ? hinweisKurzhantel(shown.load, griff, ex.paar)
    : null;
  const meta = item.note || '';

  // Der Kennstreifen sagt im Vorbeiscrollen, worum es geht: Finger,
  // Zug, Druck, Rumpf. Schneller erfassbar als der Übungsname.
  const rail = el('span.ex__rail');
  const gruppe = { finger: 'finger', pull: 'pull', push: 'push', prehab: 'push',
                   core: 'core', climb: 'climb', mobility: '' }[ex.group];
  if (gruppe) rail.classList.add('ex__rail--' + gruppe);

  // Eine Zeile statt eines Stapels: Name links, Vorgabe rechts auf
  // derselben Grundlinie. Vorher brauchte jede Übung vier gestapelte
  // Zeilen plus Knopf — vier Übungen füllten zwei Bildschirme. Die
  // ganze Zeile öffnet die Erklärung, der Knopf darunter entfällt.
  const nebensache = [scheiben ? 'Scheiben: ' + scheiben : null, meta].filter(Boolean).join(' · ');

  const chevron = el('span.ex__chev', { 'aria-hidden': 'true' });
  const kopf = el('button.ex__head', {
    type: 'button', 'aria-expanded': 'false',
    onclick: e => {
      info.hidden = !info.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!info.hidden));
      e.currentTarget.classList.toggle('ex__head--offen', !info.hidden);
    }
  },
    el('span.ex__name', { text: ex.name }),
    chevron
  );

  // Werte unter den Namen: Die Vorgabe als Pille neben den Namen zu
  // setzen drängte lange Übungsnamen auf zwei Zeilen. Unten steht sie
  // in voller Breite und bleibt die auffälligste Angabe der Zeile.
  const werte = el('div.ex__sub', {},
    el('span.ex__presc', { text: formatPrescription(shown) }),
    ex.geraet ? iconFact('hantel', ex.geraet) : null,
    item.rest ? iconFact('pause', formatRest(item.rest).replace('Pause ', '')) : null,
    nebensache ? el('span', { text: nebensache }) : null,
    hinweis ? el('span', { class: 'badge ' + (lvl > 0 ? 'badge--up' : 'badge--down'), text: hinweis }) : null
  );

  return el('li.ex', {}, rail, kopf, werte, info);}

export function renderPlan(root, ctx) {
  const { week, layout, dayIndex, levels, settings, completed, onStart } = ctx;
  clear(root);

  const session = layout[dayIndex];

  if (session) {
    const uebungen = session.items.length;
    const saetze = session.items.reduce((n, it) => n + (it.sets || 1), 0);
    const erledigtSchon = Boolean(completed[week.n + '.' + session.id]);

    // Sinnbild statt Wort: Dauer, Übungen, Sätze sind auf einen Blick
    // unterscheidbar, ohne dass man die Zeile liest.
    const platte = el('div.panel' + (session.kind === 'climb' ? '.panel--climb' : '')
                                  + (erledigtSchon ? '.panel--done' : ''), {},
      el('div.panel__head', {},
        el('div.panel__kicker', { text: `Woche ${week.n} · ${DAY_LABEL[dayIndex]}` }),
        el('h2.panel__title', { text: session.title })
      ),
      el('div.panel__facts', {},
        iconFact('uhr', session.duration.replace(' min', ''), 'min'),
        iconFact('hantel', String(uebungen), uebungen === 1 ? 'Übung' : 'Übungen'),
        session.items.some(it => it.type !== 'free')
          ? iconFact('stapel', String(saetze), saetze === 1 ? 'Satz' : 'Sätze')
          : null,
        erledigtSchon ? iconFact('haken', 'fertig') : null
      ),
      el('div.btnrow', {},
        el('button.btn.btn--primary.btn--wide', {
          type: 'button', onclick: () => onStart(session)
        }, icon(erledigtSchon ? 'zurueck' : 'play', 19),
           erledigtSchon ? 'Einheit wiederholen' : 'Einheit starten')
      )
    );
    root.appendChild(platte);
  } else {
    root.appendChild(el('div.pagehead', {},
      el('h2', { text: 'Ruhetag' }),
      el('p', { text: `Woche ${week.n} · ${DAY_LABEL[dayIndex]}` })
    ));
  }

  const warn = boulderDaysWarning(settings.boulderDays);
  if (warn) root.appendChild(el('div.note.note--warn', {}, el('strong', { text: 'Hinweis. ' }), warn));

  // Warum die Woche so liegt, wie sie liegt — sichtbar nur auf dem
  // ersten Tag eines benachbarten Paares, sonst wiederholt es sich.
  const ordnung = anordnungsHinweis(layout, settings.boulderDays);
  const ruhetage = layout.filter(x => !x).length;
  if (ordnung && dayIndex === 0) {
    root.appendChild(el('div.note', {}, el('strong', { text: 'Zur Wochenaufteilung. ' }), ordnung));
  }
  if (!settings.boulderDays.length && dayIndex === 0) {
    root.appendChild(el('div.note', {},
      el('strong', { text: 'Keine Fels-Tage eingetragen. ' }),
      'Die Kletter-Einheiten fallen weg, die Woche hat zwei Ruhetage und keine zwei harten Tage hintereinander. Als Kraftblock über den Winter ist das stimmig — aber Bewegungslernen am Fels lässt sich dadurch nicht ersetzen, und genau das ist auf dem Weg zum Grad der größte Faktor. Die täglichen No-Hangs sind in dieser Zeit wichtiger, weil die Finger sonst kaum Reiz bekommen.'));
  }

  if (ruhetage === 0 && dayIndex === 0) {
    root.appendChild(el('div.note.note--warn', {},
      el('strong', { text: 'Kein Ruhetag. ' }),
      'Mit zwei Fels-Tagen füllen die sieben Einheiten die ganze Woche. Das geht ein paar Wochen gut, aber nicht dauerhaft — streich bei Müdigkeit eine Mobility- oder Krafteinheit, bevor die Finger es für dich entscheiden.'));
  }

  if (!session) {
    root.appendChild(el('div.note', {},
      el('strong', { text: 'Kein Training. ' }),
      'Regeneration ist Teil des Plans, nicht die Lücke dazwischen.'));
  } else {
    if (session.note) root.appendChild(el('div.note', { text: session.note }));

    if (session.warmup?.length) {
      root.appendChild(el('p.sectiontitle', { text: 'Aufwärmen' }));
      const ol = el('ol.exlist');
      session.warmup.forEach((id, i) => {
        const row = exerciseRow({ ex: id, type: 'free' }, i, levels, settings.stangengewicht, settings.kurzhantelgewicht);
        if (row) ol.appendChild(row);
      });
      root.appendChild(ol);
    }

    root.appendChild(el('p.sectiontitle', { text: 'Hauptteil' }));
    const ol = el('ol.exlist');
    session.items.forEach((item, i) => {
      const row = exerciseRow(item, i, levels, settings.stangengewicht, settings.kurzhantelgewicht);
      if (row) ol.appendChild(row);
    });
    root.appendChild(ol);
  }

  if (week.daily) {
    root.appendChild(el('p.sectiontitle', { text: 'Täglich zusätzlich' }));
    const ol = el('ol.exlist');
    const row = exerciseRow(week.daily, 0, levels, settings.stangengewicht, settings.kurzhantelgewicht);
    if (row) ol.appendChild(row);
    root.appendChild(ol);
    root.appendChild(el('div.note', {
      text: week.n <= 3
        ? 'Zweimal täglich mit mindestens sechs Stunden Abstand. Ab Woche 4 nur noch einmal täglich.'
        : 'Einmal täglich an Tagen ohne Hangboard.'
    }));
  }
}

/**
 * Die 14 Wochen als Skala mit Teilung: lange Striche für Blockanfänge,
 * kurze für die Wochen dazwischen. Eine Skala zeigt die Lage im Zyklus,
 * eine Reihe gleicher Pillen zeigt nur Zahlen.
 */
export function renderWeekChips(root, { weeks, current, completed, onSelect }) {
  clear(root);
  const strip = el('div.scale');
  let letzterBlock = null;

  weeks.forEach(w => {
    const total = w.sessions.length;
    const done = w.sessions.filter(s => completed[w.n + '.' + s.id]).length;
    const blockStart = w.block !== letzterBlock;
    letzterBlock = w.block;

    const t = el('button.tick', {
      type: 'button',
      'aria-pressed': String(w.n === current),
      'aria-label': 'Woche ' + w.n + (w.deload ? ', Deload' : ''),
      onclick: () => onSelect(w.n)
    },
      el('span.tick__num', { text: String(w.n) }),
      el('span.tick__mark')
    );
    if (blockStart) t.classList.add('tick--block');
    if (done === total && total) t.classList.add('tick--done');
    strip.appendChild(t);
  });

  root.appendChild(strip);
  root.appendChild(el('div.scale__base'));
}

export function renderDayStrip(root, { layout, week, dayIndex, completed, onSelect }) {
  clear(root);
  DAY_LABEL.forEach((label, i) => {
    const s = layout[i];
    const dot = el('span.daystrip__dot');
    if (s) {
      dot.classList.add(s.kind === 'climb' ? 'daystrip__dot--rock' : 'daystrip__dot--work');
      if (completed[week.n + '.' + s.id]) dot.classList.add('daystrip__dot--done');
    }
    root.appendChild(el('button.daystrip__day', {
      type: 'button', 'aria-pressed': String(i === dayIndex), onclick: () => onSelect(i)
    }, label, dot));
  });
}
