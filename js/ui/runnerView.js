/**
 * runnerView.js — die Ansicht während des Trainings.
 *
 * Führt Satz für Satz: Ziel anzeigen, Satz abhaken, Ergebnis erfassen,
 * Pausentimer starten. Der Bildschirm bleibt hier durchgehend an.
 */

import { el, clear, formatPrescription, num } from './dom.js';
import { getExercise } from '../data/exercises.js';
import { RATINGS } from '../core/progression.js';
import { zielwert } from '../core/workout.js';
import { hinweis as scheibenHinweis, hinweisKurzhantel } from '../core/plates.js';
import { videoBlock } from './videoView.js';
import { musikBlock } from './musikView.js';
import { icon } from './icons.js';

/**
 * Rundes Stellrad: grosse Zahl, Fortschrittsring, zwei Daumentasten.
 * @param {object} o start, ziel, einheit, onChange
 */
function dial({ start, ziel, einheit, onChange }) {
  let wert = start;
  const UMFANG = 2 * Math.PI * 46;   // r = 46 im 110er-Feld

  const ziffern = el('div.counter__digits', { text: String(wert) });
  const bogen = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('viewBox', '0 0 110 110');
  ring.setAttribute('aria-hidden', 'true');
  ring.classList.add('counter__ring');
  const spur = bogen.cloneNode();
  [['counter__track', spur], ['counter__fill', bogen]].forEach(([k, n]) => {
    n.setAttribute('cx', '55'); n.setAttribute('cy', '55'); n.setAttribute('r', '46');
    n.classList.add(k); ring.appendChild(n);
  });
  bogen.setAttribute('stroke-dasharray', String(UMFANG));

  const minus = el('button.counter__btn', { type: 'button', 'aria-label': 'weniger' }, icon('minus', 22));
  const plus  = el('button.counter__btn', { type: 'button', 'aria-label': 'mehr' }, icon('plus', 22));

  const zeichne = () => {
    ziffern.textContent = String(wert);
    const anteil = ziel > 0 ? Math.min(wert / ziel, 1) : (wert > 0 ? 1 : 0);
    bogen.setAttribute('stroke-dashoffset', String(UMFANG * (1 - anteil)));
    bogen.classList.toggle('counter__fill--ueber', ziel > 0 && wert > ziel);
    minus.disabled = wert <= 0;
  };

  const setze = d => { wert = Math.max(0, wert + d); zeichne(); onChange(wert); };
  minus.addEventListener('click', () => setze(-1));
  plus.addEventListener('click', () => setze(1));
  zeichne();

  return el('div.counter', {},
    minus,
    el('div.counter__face', {}, ring,
      el('div.counter__inner', {}, ziffern, el('div.counter__label', { text: einheit }))),
    plus
  );
}

export function renderRunner(root, ctx) {
  const { workout, onTimer, onFinish, onAbort, wakeText } = ctx;
  clear(root);

  const item = workout.current();
  const ex = item ? getExercise(item.ex) : null;
  if (!item || !ex) { onFinish(); return; }

  const gesamt = workout.setsTotal();
  const erledigt = workout.setsDone();
  const zaehlbar = workout.isCountable();
  const ziel = zielwert(item);

  // Der Kern füllt die Bildschirmhöhe: Kopf oben, Rad in der Mitte,
  // Bewertung und Hauptknopf unten am Daumen. Vorher stand alles als
  // Liste untereinander, und das Rad lag irgendwo in der Mitte des
  // Scrollbereichs statt dort, wo man hinschaut.
  const kern = el('div.runner__kern');
  root.appendChild(kern);
  const alt_root = root;
  root = { appendChild: n => kern.appendChild(n) };

  // ---- Kopf ----
  // Die Musik sitzt in der Kopfzeile, nicht am Seitenende: Dort unten
  // lag sie unter dem Hauptknopf am Bildschirmrand und war mitten im
  // Training praktisch nicht zu finden.
  root.appendChild(el('div.runner', {},
    el('div.runner__topzeile', {},
      el('p.runner__step', { text: `Übung ${workout.state.index + 1} von ${workout.state.items.length}` }),
      musikBlock({ kompakt: true })
    ),
    el('h2.runner__name', { text: ex.name }),
    ex.geraet ? el('p.runner__geraet', {}, icon('hantel', 14), ex.geraet) : null
  ));

  // ---- Anzeigefenster: Vorgabe, Teilung, Scheiben ----
  const gauge = el('div.setgauge');
  for (let i = 0; i < gesamt; i++) {
    const seg = el('span.setgauge__seg');
    if (i < erledigt) seg.classList.add('setgauge__seg--done');
    else if (i === erledigt) seg.classList.add('setgauge__seg--current');
    gauge.appendChild(seg);
  }

  const scheiben = !item.load ? null
    : item.ex.startsWith('sz_') ? scheibenHinweis(item.load, ctx.stangengewicht || 8)
    : ex.paar !== undefined ? hinweisKurzhantel(item.load, ctx.kurzhantelgewicht || 2, ex.paar)
    : null;

  root.appendChild(el('div.readout.setpanel', {},
    el('div.setpanel__row', {},
      el('span.setpanel__target', { text: formatPrescription(item) }),
      el('span.setpanel__count', {
        text: erledigt >= gesamt ? `${gesamt} von ${gesamt}` : `Satz ${erledigt + 1} von ${gesamt}`
      })
    ),
    gauge,
    scheiben ? el('p.setgauge__label', { text: 'Scheiben: ' + scheiben, style: 'margin-top:8px' }) : null
  ));

  // ---- Timer für die Belastung ----
  const timerRow = el('div.btnrow');
  const satzOffen = zaehlbar && erledigt < gesamt;
  const pauseText = item.rest >= 60 ? `Pause ${num(item.rest / 60)} min` : `Pause ${item.rest} s`;

  if (item.type === 'hold') {
    timerRow.appendChild(el('button.btn', {
      type: 'button', text: `${num(item.hold)} s Haltezeit starten`,
      onclick: () => onTimer({ mode: 'countdown', seconds: item.hold, label: ex.name })
    }));
  }
  if (item.type === 'interval') {
    timerRow.appendChild(el('button.btn', {
      type: 'button', text: `Durchgang starten (${item.rounds}×)`,
      onclick: () => onTimer({
        mode: 'interval', work: item.work, rest: item.pause, rounds: item.rounds,
        workLabel: 'Hängen', restLabel: 'Ab', label: ex.name
      })
    }));
  }
  // Der lose Pausenknopf erscheint nur, wenn kein Satz mehr offen ist.
  // Sonst würde die Pause laufen, ohne dass der Satz gezählt wird —
  // der Abhak-Knopf unten startet sie gleich mit.
  if (item.rest && !satzOffen) {
    timerRow.appendChild(el('button.btn.btn--rest', {
      type: 'button', text: pauseText,
      onclick: () => onTimer({ mode: 'countdown', seconds: item.rest, label: 'Pause', isRest: true })
    }));
  }
  if (timerRow.childNodes.length) root.appendChild(timerRow);

  // ---- Erfassung ----
  if (zaehlbar && erledigt < gesamt) {
    let wert = ziel;
    let bewertung = 'ok';

    // Ein Wort, nicht zwei: "Wiederholungen geschafft" brach auf dem
    // Telefon mitten im Wort um — "Wiederholung / en geschafft".
    const einheit = item.type === 'hold' ? 'Sekunden'
                  : item.type === 'interval' ? 'Durchgänge' : 'Wiederholungen';

    // Stellrad statt Zahlenfeld.
    //
    // Am Brett liegt das Handy zwei Meter weiter auf der Bank, die Finger
    // sind voll Magnesia. Zwei runde Tasten in Daumengrösse und eine
    // Zahl, die man aus der Entfernung liest, treffen besser als ein
    // Eingabefeld. Der Ring zeigt nebenher, wie der Satz zur Vorgabe
    // steht: voll bei Soll, darüber hinaus wechselt er die Farbe.
    const stepper = dial({
      start: wert,
      ziel,
      einheit,
      onChange: v => { wert = v; }
    });

    const ratingRow = el('div.ratings');
    const buttons = RATINGS.map(r => el('button.rating', {
      type: 'button', 'aria-pressed': String(r.id === bewertung), text: r.label,
      onclick: e => {
        bewertung = r.id;
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      }
    }));
    buttons.forEach(b => ratingRow.appendChild(b));

    root.appendChild(stepper);
    root.appendChild(el('p.field__label', { text: 'Wie hat sich der Satz angefühlt?' }));
    root.appendChild(ratingRow);

    root.appendChild(el('div.btnrow', {},
      el('button.btn.btn--primary.btn--wide', {
        type: 'button',
        text: item.rest && erledigt + 1 < gesamt ? `Satz abhaken · ${pauseText}` : 'Satz abhaken',
        onclick: () => {
          const warLetzterSatz = erledigt + 1 >= gesamt;
          ctx.onRecord(wert, bewertung);
          if (!item.rest) return;

          if (!warLetzterSatz) {
            // Satzstand mit in die Pause: Beim Blick aufs Telefon soll
            // ohne Zurückblättern klar sein, wie viel noch aussteht.
            onTimer({
              mode: 'countdown', seconds: item.rest, isRest: true,
              label: `${ex.name}\nSatz ${erledigt + 1} von ${gesamt} geschafft`
            });
            return;
          }

          // Letzter Satz: In der Pause steht, was als Nächstes kommt —
          // Zeit genug, um Scheiben umzustecken oder die Weste zu laden.
          const naechste = workout.current();
          if (!naechste || naechste.ex === item.ex) return;
          const nx = getExercise(naechste.ex);
          if (!nx) return;

          // In der Pause steht alles, was zum Umbauen nötig ist: Gerät,
          // Last und Scheibenbelegung. Vorher standen nur Name und
          // Vorgabe da — man wusste also nicht, ob die Stange, die
          // Kurzhanteln oder die Weste drankommen.
          const zeilen = ['Als Nächstes: ' + nx.name];
          if (nx.geraet) zeilen.push(nx.geraet);
          zeilen.push(formatPrescription(naechste));
          // Scheibenangabe auch beim Wechsel auf eine Kurzhantelübung:
          // Die Scheiben sind dieselben, nur die Verteilung ist anders.
          if (naechste.load) {
            const h = naechste.ex.startsWith('sz_')
              ? scheibenHinweis(naechste.load, ctx.stangengewicht || 8)
              : (nx.paar !== undefined
                  ? hinweisKurzhantel(naechste.load, ctx.kurzhantelgewicht || 2, nx.paar)
                  : null);
            if (h) zeilen.push('Scheiben: ' + h);
          }
          onTimer({ mode: 'countdown', seconds: item.rest, label: zeilen.join('\n'), isRest: true });
        }
      })
    ));
  }

  if (!zaehlbar) {
    root.appendChild(el('div.note', { text: 'Freies Training — hier wird nichts gezählt. Hak die Übung ab, wenn du fertig bist.' }));
    root.appendChild(el('div.btnrow', {},
      el('button.btn.btn--primary.btn--wide', {
        type: 'button', text: 'Erledigt', onclick: () => ctx.onRecord(1, 'ok')
      })
    ));
  }

  if (zaehlbar && erledigt >= gesamt) {
    root.appendChild(el('div.note', { text: 'Alle Sätze erfasst.' }));
  }

  // Ab hier das Zweitrangige, unterhalb des Bildschirmrands: Beispiel,
  // Navigation, Speichern. Erreichbar durch Wischen, aber nicht im Weg.
  root = alt_root;

  // Beispiel nur als Ergänzung, deshalb unterhalb der Satzsteuerung und
  // eingeklappt: wer die Ausführung nachsehen will, findet es, alle
  // anderen bleiben beim Zählen ungestört.
  root.appendChild(videoBlock({ exerciseId: item.ex, name: ex.name, kompakt: true }));

  // ---- Navigation ----
  root.appendChild(el('div.btnrow', {},
    erledigt > 0 ? el('button.btn.btn--sm', { type: 'button', text: 'Satz zurück', onclick: ctx.onUndo }) : null,
    workout.state.index > 0 ? el('button.btn.btn--sm', { type: 'button', text: 'Vorige Übung', onclick: ctx.onPrev }) : null,
    !workout.isLastExercise()
      ? el('button.btn.btn--sm', { type: 'button', text: 'Nächste Übung', onclick: ctx.onNext })
      : null
  ));

  // Speichern ist IMMER erreichbar, nicht erst auf der letzten Übung.
  // Wer vorzeitig aufhört, soll trotzdem behalten, was er geschafft hat.
  const saetze = workout.erfassteSaetze();
  const satzOffenJetzt = zaehlbar && workout.setsDone() < gesamt;
  root.appendChild(el('div.btnrow', {},
    el('button.btn' + (satzOffenJetzt ? '' : '.btn--primary') + '.btn--wide', {
      type: 'button',
      text: saetze
        ? `Training speichern (${saetze} ${saetze === 1 ? 'Satz' : 'Sätze'})`
        : 'Training speichern',
      onclick: onFinish
    })
  ));

  root.appendChild(el('p.ex__meta', {
    text: 'Nach jedem Satz wird automatisch gesichert. Speichern schließt die Einheit ab und passt die Vorgaben fürs nächste Mal an.'
  }));

  root.appendChild(el('div.btnrow', {},
    el('button.btn.btn--sm.btn--ghost', { type: 'button', text: 'Training verwerfen', onclick: onAbort })
  ));

  if (wakeText) {
    const aktiv = wakeText.startsWith('Bildschirm bleibt');
    root.appendChild(el('div', {
      class: 'note' + (aktiv ? '' : ' note--warn'), style: 'margin-top:16px'
    }, el('strong', { text: aktiv ? '🔆 ' : '⚠ ' }), wakeText));
  }
}

/** Rückmeldung nach dem Abschluss: was wurde angepasst. */
export function renderSummary(root, { anpassungen, onBack }) {
  clear(root);
  root.appendChild(el('div.pagehead', {},
    el('h2', { text: 'Einheit abgeschlossen' }),
    el('p', { text: anpassungen.length ? 'Die Vorgaben für das nächste Mal wurden angepasst.' : 'Die Vorgaben bleiben unverändert.' })
  ));

  if (anpassungen.length) {
    const table = el('table.table', {},
      el('thead', {}, el('tr', {}, el('th', { text: 'Übung' }), el('th', { text: 'Anpassung' }))),
      el('tbody', {}, anpassungen.map(a => el('tr', {},
        el('td', {}, el('div', { text: a.name }), el('div.ex__meta', { text: a.reason })),
        el('td', {}, el('span', {
          class: 'badge ' + (a.delta > 0 ? 'badge--up' : 'badge--down'),
          text: a.delta > 0 ? 'schwerer' : 'leichter'
        }))
      )))
    );
    root.appendChild(table);
  }

  root.appendChild(el('div.btnrow', {},
    el('button.btn.btn--primary.btn--wide', { type: 'button', text: 'Zurück zum Plan', onclick: onBack })
  ));
}
