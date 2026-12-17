/**
 * icons.js — Sinnbilder als eingebettetes SVG.
 *
 * Keine Schriftart, keine Bilddateien: SVG im Markup erbt die Textfarbe,
 * bleibt beim Zoomen scharf und kostet keinen zusätzlichen Abruf. Alle
 * Zeichnungen sitzen im selben 24er-Raster mit gleicher Strichstärke,
 * sonst wirken sie nebeneinander wie zusammengesucht.
 */

const PFADE = {
  uhr:      '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  hantel:   '<path d="M3.5 9v6M6.5 7.5v9M17.5 7.5v9M20.5 9v6M6.5 12h11"/>',
  stapel:   '<path d="M12 3.5 21 8l-9 4.5L3 8l9-4.5Z"/><path d="m3.5 12.5 8.5 4.2 8.5-4.2"/><path d="m3.5 16.5 8.5 4.2 8.5-4.2"/>',
  haken:    '<path d="m4.5 12.5 4.8 4.8L19.5 7"/>',
  fels:     '<path d="m3.5 19 5-10 4 5.5 2.5-3.5 5.5 8Z"/>',
  pause:    '<path d="M12 21a9 9 0 1 0-9-9"/><path d="m3 12 2.6 2.6L8.5 12"/><path d="M12 8v4.3l2.8 1.7"/>',
  flamme:   '<path d="M12 3.5s4.8 3.6 4.8 8a4.8 4.8 0 0 1-9.6 0c0-1.4.5-2.6 1.2-3.5.3 1.2 1 2 1.9 2.3 0-2.8 1.7-5.4 1.7-6.8Z"/>',
  minus:    '<path d="M6 12h12"/>',
  plus:     '<path d="M12 6v12M6 12h12"/>',
  pfeil:    '<path d="m9 5 7 7-7 7"/>',
  play:     '<path d="M8 5.5v13l11-6.5Z"/>',
  // 'pause' ist bereits die Uhr für die Satzpause; die zwei Balken
  // der Abspielsteuerung brauchen deshalb einen eigenen Namen.
  pausetaste: '<path d="M9 5.5v13M15 5.5v13"/>',
  // Beim Rücksprung steht der Strich links und das Dreieck zeigt nach
  // links; beim Vorsprung genau andersherum. Vertauscht man eines von
  // beidem, zeigen die Tasten in die falsche Richtung.
  vortitel:   '<path d="M6 6v12"/><path d="M18 6.5v11L9 12Z"/>',
  nachtitel:  '<path d="M18 6v12"/><path d="M6 6.5v11L15 12Z"/>',
  zurueck:  '<path d="M3.5 12a8.5 8.5 0 1 1 2.6 6.1"/><path d="M3.5 7.5v5h5"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  kurve:    '<path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 15 3.5-4.5L14 13l5-6.5"/>',
  rad:      '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.4M12 18.6V21M21 12h-2.4M5.4 12H3M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7M18.4 18.4l-1.7-1.7M7.3 7.3 5.6 5.6"/>'
};

/**
 * icon('uhr') → <svg> mit der Strichfarbe des umgebenden Textes.
 * @param {string} name Schlüssel aus PFADE
 * @param {number} groesse Kantenlänge in px
 */
export function icon(name, groesse = 18) {
  const pfad = PFADE[name];
  if (!pfad) return document.createTextNode('');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(groesse));
  svg.setAttribute('height', String(groesse));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  svg.innerHTML = pfad;
  // Das Dreieck des Abspielknopfes ist eine Fläche, keine Linie.
  // Dreiecke sind Flächen, keine Linien. Bei den Sprungtasten ist es
  // das zweite Element — der senkrechte Strich davor bleibt eine Linie.
  if (name === 'play' || name === 'fels') svg.querySelector('path').setAttribute('fill', 'currentColor');
  if (name === 'vortitel' || name === 'nachtitel') svg.querySelectorAll('path')[1].setAttribute('fill', 'currentColor');
  return svg;
}

/** Wert mit Sinnbild davor, z. B. Uhr + "30 min". */
export function iconFact(name, wert, einheit) {
  const span = document.createElement('span');
  span.className = 'fact';
  span.appendChild(icon(name, 16));
  const b = document.createElement('b');
  b.textContent = wert;
  span.appendChild(b);
  if (einheit) {
    const u = document.createElement('span');
    u.className = 'fact__unit';
    u.textContent = einheit;
    span.appendChild(u);
  }
  return span;
}
