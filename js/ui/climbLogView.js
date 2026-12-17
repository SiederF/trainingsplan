/**
 * climbLogView.js — Boulder eintragen und ansehen.
 * Bewusst knapp gehalten: Wer nach einer Session am Fels steht, tippt
 * keinen Roman. Grad, Ergebnis, fertig — der Rest ist optional.
 */

import { el, clear, statTile , abschnitt } from './dom.js';
import { icon } from './icons.js';
import { balken } from './gauges.js';
import { GRADE, ERGEBNIS, bestenGrad, verteilung, entwicklung, abstandZumZiel, felstage, ZIELGRAD }
  from '../core/climbing.js';

export function renderClimbForm(root, { onSave, onAbbruch, vorgabeOrt }) {
  clear(root);
  let grad = '7a';
  let ergebnis = 'send';
  let versuche = 1;

  root.appendChild(el('div.pagehead', {},
    el('h2', { text: 'Boulder eintragen' }),
    el('p', { text: 'Nur was du wirklich geklettert bist — Projekte kannst du getrennt festhalten.' })
  ));

  // Grad
  root.appendChild(el('p.sectiontitle', { text: 'Grad' }));
  const gradRow = el('div.chiprow', { style: 'padding-inline:0' });
  const gradBtns = GRADE.map(g => el('button.chip', {
    type: 'button', 'aria-pressed': String(g === grad), text: g,
    onclick: e => { grad = g; gradBtns.forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }
  }));
  gradBtns.forEach(b => gradRow.appendChild(b));
  root.appendChild(gradRow);

  // Ergebnis
  root.appendChild(el('p.sectiontitle', { text: 'Ergebnis' }));
  const ergRow = el('div.ratings');
  const ergBtns = ERGEBNIS.map(r => el('button.rating', {
    type: 'button', 'aria-pressed': String(r.id === ergebnis), text: r.label, title: r.text,
    onclick: e => { ergebnis = r.id; ergBtns.forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); }
  }));
  ergBtns.forEach(b => ergRow.appendChild(b));
  root.appendChild(ergRow);

  // Versuche
  root.appendChild(el('p.sectiontitle', { text: 'Versuche' }));
  const anzeige = el('span.stepper__val', { text: '1' });
  root.appendChild(el('div.stepper', {},
    el('button.stepper__btn', { type: 'button', text: '−', 'aria-label': 'weniger',
      onclick: () => { versuche = Math.max(1, versuche - 1); anzeige.textContent = String(versuche); } }),
    anzeige,
    el('button.stepper__btn', { type: 'button', text: '+', 'aria-label': 'mehr',
      onclick: () => { versuche += 1; anzeige.textContent = String(versuche); } })
  ));

  // Ort und Notiz
  const feldStil = 'margin-top:12px';
  const ort = el('input', { type: 'text', placeholder: 'Ort oder Sektor', value: vorgabeOrt || '', class: 'input', style: feldStil });
  const notiz = el('input', { type: 'text', placeholder: 'Notiz, etwa Griffart oder was gefehlt hat', class: 'input', style: feldStil });
  root.appendChild(el('p.sectiontitle', { text: 'Optional' }));
  root.appendChild(ort);
  root.appendChild(notiz);

  root.appendChild(el('div.btnrow', {},
    el('button.btn.btn--primary.btn--wide', {
      type: 'button', text: 'Eintragen',
      onclick: () => onSave({ grad, ergebnis, versuche, ort: ort.value, notiz: notiz.value })
    })
  ));
  root.appendChild(el('div.btnrow', {},
    el('button.btn.btn--sm.btn--ghost', { type: 'button', text: 'Abbrechen', onclick: onAbbruch })
  ));
}

/** Übersicht für die Fortschrittsansicht. */
export function renderClimbStats(root, { boulders, onNeu, onLoeschen }) {
  // Alles dieses Abschnitts sammelt sich in einer Karte, statt als lose
  // Folge von Überschrift, Text und Knopf nebeneinanderzuliegen.
  const karte = abschnitt('Bouldern am Fels', icon('fels', 17));
  root.appendChild(karte);
  const an = n => karte.appendChild(n);

  if (!boulders.length) {
    an(el('div.note', { text: 'Noch nichts eingetragen. Ohne Protokoll siehst du zwar, ob deine Dips stärker werden — aber nicht, ob du dem Zielgrad näher kommst. Und genau das ist die Frage.' }));
    an(el('div.btnrow', {},
      el('button.btn.btn--primary', { type: 'button', text: 'Boulder eintragen', onclick: onNeu })));
    return;
  }

  const best90 = bestenGrad(boulders, 90);
  const ent = entwicklung(boulders);
  const abstand = abstandZumZiel(boulders);
  const tage = felstage(boulders, 28);

  an(el('div.stats', {},
    statTile(best90 || '—', 'bester, 90 Tage'),
    statTile(ZIELGRAD, 'Zielgrad'),
    statTile(abstand ? String(abstand.diff) : '—', 'Grade bis zum Ziel'),
    statTile(String(tage), 'Felstage, 4 Wochen')
  ));

  an(el('div.note', { text: ent.text, style: 'margin-top:16px' }));

  if (tage < 4) {
    an(el('div.note.note--warn', { style: 'margin-top:12px' },
      el('strong', { text: 'Wenig Felszeit. ' }),
      `${tage} Tage am Fels in vier Wochen. Bewegungslernen braucht Wiederholung, und das lässt sich am Board nicht ersetzen — das ist auf deinem Weg der wahrscheinlichste Engpass, nicht die Kraft.`));
  }

  // Verteilung als Balken
  const vert = verteilung(boulders, 90);
  if (vert.length) {
    an(el('p.card__titel', { text: 'Verteilung der letzten 90 Tage', style: 'margin-top:20px' }));
    an(balken(vert.map(v => ({ wert: v.anzahl, label: v.grad, aktiv: true })), { hoehe: 72 }));
  }

  // Letzte Einträge
  const letzte = [...boulders].reverse().slice(0, 8);
  an(el('p.card__titel', { text: 'Letzte Einträge', style: 'margin-top:20px' }));
  an(el('table.table', {},
    el('thead', {}, el('tr', {}, el('th', { text: 'Datum' }), el('th', { text: 'Boulder' }), el('th', { text: '' }))),
    el('tbody', {}, letzte.map(e => el('tr', {},
      el('td', { text: new Date(e.at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) }),
      el('td', {},
        el('div', { text: `${e.grad} · ${ERGEBNIS.find(r => r.id === e.ergebnis)?.label || e.ergebnis}` }),
        e.ort || e.notiz ? el('div.ex__meta', { text: [e.ort, e.notiz].filter(Boolean).join(' — ') }) : null),
      el('td', {}, el('button.btn.btn--sm.btn--ghost', {
        type: 'button', text: 'Löschen', onclick: () => onLoeschen(e.at)
      }))
    )))
  ));

  an(el('div.btnrow', {},
    el('button.btn.btn--primary', { type: 'button', text: 'Boulder eintragen', onclick: onNeu })));
}
