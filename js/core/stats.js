/**
 * stats.js — Zusammenfassung des Trainingstagebuchs für die Startseite.
 *
 * Reine Funktionen über dem Log. Das Log hält je Einheit
 * { at, week, sessionId, readiness, items: [{ ex, sets: [...] }] } —
 * alles Weitere wird hier daraus gerechnet, nicht zusätzlich gespeichert.
 * Doppelt gehaltene Summen laufen sonst irgendwann auseinander.
 */

import { getExercise } from '../data/exercises.js';

const TAG = 86400000;

/** Zeitfenster der Startseite. 0 bedeutet: alles. */
export const FENSTER = [
  { id: 7,  label: '7 Tage' },
  { id: 28, label: '28 Tage' },
  { id: 0,  label: 'Gesamt' }
];

const imFenster = (at, tage) =>
  !tage || new Date(at).getTime() >= Date.now() - tage * TAG;

/**
 * Datumsschlüssel in ORTSZEIT.
 *
 * toISOString liefert UTC. In Mitteleuropa liegt die lokale Mitternacht
 * eine Stunde vor der UTC-Mitternacht, der Schlüssel zeigte also auf den
 * Vortag — die Serie liess den heutigen Trainingstag aus und zählte um
 * eins zu niedrig. Deshalb durchgehend Ortszeit, nie gemischt.
 */
const tagesSchluessel = at => {
  const d = new Date(at);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * Alles, was die Startseite an Zahlen braucht.
 * @param {Array} log Trainingstagebuch
 * @param {Array} boulders Boulder-Einträge
 * @param {number} tage Fensterbreite, 0 für alles
 */
export function uebersicht(log = [], boulders = [], tage = 28) {
  const eintraege = log.filter(e => imFenster(e.at, tage));

  const gruppen = { finger: 0, pull: 0, push: 0, core: 0 };
  let saetze = 0;

  eintraege.forEach(e => {
    (e.items || []).forEach(i => {
      const anzahl = i.sets?.length || 0;
      if (!anzahl) return;
      saetze += anzahl;
      const ex = getExercise(i.ex);
      if (!ex) return;
      const g = ex.group === 'prehab' ? 'push' : ex.group;
      if (g in gruppen) gruppen[g] += anzahl;
    });
  });

  const fels = (boulders || []).filter(b => imFenster(b.at, tage));
  const felstage = new Set(fels.map(b => tagesSchluessel(b.at))).size;

  // Aktive Tage statt roher Einheitenzahl: zwei Einheiten an einem Tag
  // sind ein Trainingstag, und danach richtet sich die Erholung.
  const aktiveTage = new Set([
    ...eintraege.map(e => tagesSchluessel(e.at)),
    ...fels.map(b => tagesSchluessel(b.at))
  ]).size;

  return {
    einheiten: eintraege.length,
    saetze,
    gruppen,
    felstage,
    boulder: fels.length,
    aktiveTage,
    letzte: letzteAktivitaet(log, boulders)
  };
}

/** Zeitpunkt der letzten Aktivität, egal ob Einheit oder Fels. */
export function letzteAktivitaet(log = [], boulders = []) {
  const zeiten = [...log.map(e => e.at), ...(boulders || []).map(b => b.at)]
    .filter(Boolean).map(at => new Date(at).getTime()).filter(t => !isNaN(t));
  return zeiten.length ? new Date(Math.max(...zeiten)) : null;
}

/** Ganze Tage seit der letzten Aktivität, oder null wenn es keine gibt. */
export function tageSeitLetzter(log = [], boulders = []) {
  const d = letzteAktivitaet(log, boulders);
  if (!d) return null;
  return Math.floor((Date.now() - d.getTime()) / TAG);
}

/**
 * Trainingstage in Folge, rückwärts ab heute gezählt. Der heutige Tag
 * zählt mit, wenn trainiert wurde; sonst beginnt die Kette bei gestern,
 * damit die Zahl nicht jeden Morgen auf null springt.
 */
export function serie(log = [], boulders = []) {
  const tage = new Set([
    ...log.map(e => tagesSchluessel(e.at)),
    ...(boulders || []).map(b => tagesSchluessel(b.at))
  ]);
  if (!tage.size) return 0;

  const heute = new Date(); heute.setHours(12, 0, 0, 0);   // Mittag: immun gegen Zeitumstellung
  let zaehler = 0;
  let cursor = new Date(heute);
  if (!tage.has(tagesSchluessel(cursor))) cursor = new Date(heute.getTime() - TAG);

  while (tage.has(tagesSchluessel(cursor))) {
    zaehler += 1;
    cursor = new Date(cursor.getTime() - TAG);
  }
  return zaehler;
}

/**
 * Sätze je Trainingswoche für das Balkenbild.
 * @returns {Array<{woche:number, saetze:number}>} älteste zuerst
 */
export function proWoche(log = [], anzahl = 8) {
  const summe = new Map();
  log.forEach(e => {
    const w = e.week;
    if (typeof w !== 'number') return;
    const s = (e.items || []).reduce((n, i) => n + (i.sets?.length || 0), 0);
    summe.set(w, (summe.get(w) || 0) + s);
  });
  return [...summe.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(-anzahl)
    .map(([woche, saetze]) => ({ woche, saetze }));
}

/** Anteil der in dieser Woche erledigten Einheiten, 0 bis 1. */
export function wochenfortschritt(layout = [], weekNr, completed = {}) {
  const geplant = layout.filter(Boolean);
  if (!geplant.length) return { erledigt: 0, geplant: 0, anteil: 0 };
  const erledigt = geplant.filter(s => completed[weekNr + '.' + s.id]).length;
  return { erledigt, geplant: geplant.length, anteil: erledigt / geplant.length };
}
