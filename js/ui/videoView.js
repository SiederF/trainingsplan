/**
 * videoView.js — der Videobaustein für Tagesansicht und Trainingsmodus.
 *
 * Zwei Zustände: Ist ein Video hinterlegt, steht da ein Standbild mit
 * Abspieltaste — ein Tipp, und es läuft. Ist keines hinterlegt, steht da
 * ein Feld, in das die Adresse einmal eingefügt wird.
 *
 * Der Player wird erst beim Antippen eingehängt. Vorher lädt die Seite
 * nichts von YouTube, was die App schnell und im Keller still hält.
 */

import { el, clear } from './dom.js';
import { fuer, merken, entfernen, bildUrl, playerUrl, seitenUrl, sucheUrl } from '../core/videos.js';

/**
 * @param {object} opts
 *  exerciseId  welche Übung
 *  name        Übungsname, für Beschriftung und Suche
 *  suchUrl     Rückfallebene, wenn noch nichts hinterlegt ist
 *  kompakt     true im Trainingsmodus: eingeklappt, stört den Satz nicht
 *  onChange    wird nach Hinterlegen oder Entfernen gerufen
 */
export function videoBlock({ exerciseId, name, suchUrl, kompakt = false, onChange }) {
  suchUrl = suchUrl || sucheUrl(name);
  const wurzel = el('div.video');
  zeichne();
  return wurzel;

  function zeichne() {
    clear(wurzel);
    const id = fuer(exerciseId);
    if (id) kompakt ? standbildKompakt(id) : standbild(id);
    else kompakt ? hinweisKompakt() : eingabe();
  }

  /* ---------- Video vorhanden ---------- */

  function spieler(id) {
    const rahmen = el('div.video__frame');
    rahmen.appendChild(el('iframe', {
      src: playerUrl(id), title: 'Beispiel: ' + name,
      allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture',
      allowfullscreen: true, loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin'
    }));
    return rahmen;
  }

  function standbild(id) {
    const flaeche = el('button.video__thumb', {
      type: 'button', 'aria-label': 'Beispiel abspielen: ' + name,
      style: `background-image:url(${bildUrl(id)})`,
      onclick: () => { clear(wurzel); wurzel.appendChild(spieler(id)); wurzel.appendChild(fusszeile(id)); }
    }, el('span.video__play', { 'aria-hidden': 'true' }));
    wurzel.appendChild(flaeche);
    wurzel.appendChild(fusszeile(id));
  }

  function standbildKompakt(id) {
    // Im Training eingeklappt: eine Zeile, die auf Wunsch aufgeht.
    const halter = el('div');
    const schalter = el('button.ex__toggle', {
      type: 'button', text: 'Beispiel ansehen',
      onclick: () => {
        clear(halter);
        halter.appendChild(spieler(id));
        halter.appendChild(el('button.ex__toggle', {
          type: 'button', text: 'Beispiel schließen',
          onclick: () => { clear(halter); halter.appendChild(schalter); }
        }));
      }
    });
    halter.appendChild(schalter);
    wurzel.appendChild(halter);
  }

  function fusszeile(id) {
    return el('div.video__foot', {},
      el('a', { href: seitenUrl(id), target: '_blank', rel: 'noopener', text: 'Bei YouTube öffnen' }),
      el('button.ex__toggle', {
        type: 'button', text: 'Anderes Video',
        onclick: () => { entfernen(exerciseId); onChange?.(); zeichne(); }
      })
    );
  }

  /* ---------- Noch kein Video ---------- */

  function eingabe() {
    const feld = el('input.input', {
      type: 'url', inputmode: 'url', placeholder: 'YouTube-Link einfügen',
      'aria-label': 'YouTube-Link für ' + name
    });
    const fehler = el('p.ex__meta', { hidden: true });

    const speichern = () => {
      try {
        merken(exerciseId, feld.value);
        fehler.hidden = true;
        onChange?.();
        zeichne();
      } catch (err) {
        fehler.textContent = err.message;
        fehler.hidden = false;
      }
    };

    feld.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); speichern(); } });

    wurzel.appendChild(el('p.ex__meta', {
      text: 'Einmal einen Link hinterlegen — danach genügt hier Play, auch im Training.'
    }));
    wurzel.appendChild(feld);
    wurzel.appendChild(el('div.btnrow', {},
      el('button.btn.btn--sm', { type: 'button', text: 'Video merken', onclick: speichern }),
      el('a.btn.btn--sm.btn--ghost', { href: suchUrl, target: '_blank', rel: 'noopener', text: 'Auf YouTube suchen' })
    ));
    wurzel.appendChild(fehler);
  }

  // Im Training wird nichts angezeigt, solange kein Video hinterlegt ist.
  // Ein Hinweis direkt unter dem Hauptknopf ist mitten im Satz nur
  // Störung — eingetragen wird ohnehin im Plan, nicht hier.
  function hinweisKompakt() {}
}
