/**
 * videos.js — ein Beispielvideo je Übung.
 *
 * Warum nicht einfach fertige Videos ausliefern: Für jede der rund vierzig
 * Übungen eine belastbare Quelle festzuschreiben hiesse, Links zu setzen,
 * die in einem Jahr tot sind oder das Falsche zeigen. In einem Trainingsplan
 * ist ein falsches Formvideo schlimmer als keines. Deshalb hinterlegst du
 * pro Übung einmal ein Video, das du für gut hältst — danach ist es Play.
 *
 * Gespeichert wird nur die Video-Kennung, nicht die ganze Adresse. Das
 * Vorschaubild kommt von YouTube, der Player erst beim Antippen: Vorher
 * lädt die Seite nichts von dort, und offline bleibt die App offline.
 *
 * Reine Funktionen plus Speicherzugriff, kein DOM.
 */

import { read, write } from './storage.js';

const KEY = 'videos';

/**
 * Zieht die Video-Kennung aus den gängigen YouTube-Adressen:
 * watch?v=, youtu.be/, /embed/, /shorts/ — oder einer blanken Kennung.
 */
export function kennungAus(eingabe) {
  const text = String(eingabe || '').trim();
  if (!text) return null;

  if (/^[\w-]{11}$/.test(text)) return text;

  const muster = [
    /[?&]v=([\w-]{11})/,
    /youtu\.be\/([\w-]{11})/,
    /\/embed\/([\w-]{11})/,
    /\/shorts\/([\w-]{11})/,
    /\/live\/([\w-]{11})/
  ];
  for (const m of muster) {
    const treffer = text.match(m);
    if (treffer) return treffer[1];
  }
  return null;
}

export const alle = () => read(KEY, {});

export function fuer(exerciseId) {
  const v = alle()[exerciseId];
  return v ? v.id : null;
}

/** Hinterlegt ein Video. Wirft, wenn die Adresse keine Kennung enthält. */
export function merken(exerciseId, eingabe) {
  const id = kennungAus(eingabe);
  if (!id) throw new Error('Das sieht nicht nach einem YouTube-Link aus. Kopier die Adresse aus der Adresszeile oder aus "Teilen".');
  const liste = alle();
  liste[exerciseId] = { id, at: new Date().toISOString() };
  write(KEY, liste);
  return id;
}

export function entfernen(exerciseId) {
  const liste = alle();
  delete liste[exerciseId];
  write(KEY, liste);
}

export const anzahl = () => Object.keys(alle()).length;

/* Vorschaubild ohne Player: lädt ein Bild, kein Skript von YouTube. */
export const bildUrl = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/* Der Player startet erst auf Antippen, ohne Cookies und ohne Vorschläge
   fremder Kanäle am Ende. */
export const playerUrl = id =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;

export const seitenUrl = id => `https://www.youtube.com/watch?v=${id}`;

/* Rueckfallebene, solange nichts hinterlegt ist: die Suche, auf Deutsch
   wenig ergiebig, deshalb mit englischem Zusatz. */
export const sucheUrl = name =>
  'https://www.youtube.com/results?search_query=' +
  encodeURIComponent(name.replace(/\s*[—–-]\s*.*$/, '').trim() + ' climbing exercise technique');
