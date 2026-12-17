/**
 * musikView.js — der Spotify-Player für Startseite und Training.
 *
 * Zwei Zustände wie beim Beispielvideo: Ist eine Quelle hinterlegt,
 * steht der Player da; sonst ein Feld für den Link. Im Training ist er
 * eingeklappt, damit er dem Satz nicht die Fläche nimmt.
 *
 * Der iframe wird bewusst nur einmal erzeugt und nicht bei jedem
 * Neuzeichnen ersetzt — sonst stoppt die Musik nach jedem abgehakten
 * Satz, weil das Element austauscht wird.
 */

import { el, clear } from './dom.js';
import { icon } from './icons.js';
import { gespeichert, merken, entfernen, playerUrl, seitenUrl, hoehe, TYP_NAME } from '../core/musik.js';
import { istVerbunden } from '../core/spotifyAuth.js';
import { fernbedienung } from './spotifyView.js';

/* Der laufende Player überlebt das Neuzeichnen der Ansicht.
   Achtung bei Änderungen: appendChild verschiebt einen Knoten, statt ihn
   zu kopieren. Existieren zwei Blöcke gleichzeitig, wandert der Player
   zum zuletzt gezeichneten — deshalb zeichnet der Block sich selbst neu
   und löst kein Neuzeichnen der ganzen Seite aus. */
let rahmen = null;
let rahmenFuer = null;

function spieler(quelle, kompakt) {
  const schluessel = quelle.typ + ':' + quelle.id + (kompakt ? ':k' : '');
  if (rahmen && rahmenFuer === schluessel) return rahmen;

  // Im Training die flache Fassung: Spotify richtet sich nach der Höhe
  // und zeigt bei 152 px nur Titel und Abspielleiste statt der ganzen
  // Liste. Zwischen Übungskopf und Stellrad ist nicht mehr Platz.
  rahmen = el('div.musik__frame', { style: `height:${kompakt ? 152 : hoehe(quelle)}px` },
    el('iframe', {
      src: playerUrl(quelle), title: 'Spotify-Player',
      allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
      loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin'
    }));
  rahmenFuer = schluessel;
  return rahmen;
}

/** Nach dem Entfernen einer Quelle muss auch der Player weg. */
function vergessen() { rahmen = null; rahmenFuer = null; }

/**
 * @param {object} o
 *  kompakt  true im Training: eingeklappt
 *  onChange nach Hinterlegen oder Entfernen
 */
export function musikBlock({ kompakt = false, onChange } = {}) {
  const wurzel = el('div.musik');
  zeichne();
  return wurzel;

  function zeichne() {
    clear(wurzel);

    // Ist Spotify verbunden, ist die Fernbedienung die bessere Anzeige:
    // Sie zeigt den laufenden Titel und steuert die Spotify-App, statt
    // einen zweiten Player im Browser aufzumachen.
    if (istVerbunden()) {
      wurzel.appendChild(fernbedienung({ kompakt }));
      if (!kompakt) wurzel.appendChild(quellenZeile());
      return;
    }

    const quelle = gespeichert();
    if (quelle) kompakt ? eingeklappt(quelle) : offen(quelle);
    else kompakt ? hinweisKompakt() : eingabe();
  }

  function quellenZeile() {
    const quelle = gespeichert();
    return el('div.musik__foot', {},
      quelle
        ? el('a', { href: seitenUrl(quelle), target: '_blank', rel: 'noopener', text: 'In Spotify öffnen' })
        : null,
      el('button.ex__toggle', {
        type: 'button', text: quelle ? 'Andere Musik' : 'Playlist hinterlegen',
        onclick: () => { entfernen(); vergessen(); onChange?.(); zeichneEingabe(); }
      })
    );
  }

  // Nach "Andere Musik" bleibt die Verbindung bestehen, nur die Quelle
  // wird neu gewählt — deshalb hier gezielt das Eingabefeld, nicht der
  // allgemeine Neuaufbau, der sofort wieder die Fernbedienung zeigte.
  function zeichneEingabe() {
    clear(wurzel);
    eingabe();
  }

  function offen(quelle) {
    // Der Knopf steht über dem Player: Mit installierter Spotify-App ist
    // er der bessere Weg, und das soll man sehen, ohne zu suchen.
    wurzel.appendChild(el('a.btn.btn--primary.btn--wide', {
      href: seitenUrl(quelle), target: '_blank', rel: 'noopener'
    }, icon('play', 18), 'In Spotify öffnen'));
    wurzel.appendChild(el('p.hint', {
      text: 'Öffnet die Spotify-App, falls installiert — volle Titel, Steuerung über die Benachrichtigung. Der Player darunter läuft im Browser und spielt ohne angemeldetes Spotify nur Ausschnitte.'
    }));
    wurzel.appendChild(spieler(quelle));
    wurzel.appendChild(el('div.musik__foot', {},
      el('button.ex__toggle', {
        type: 'button', text: 'Andere Musik',
        onclick: () => { entfernen(); vergessen(); onChange?.(); zeichne(); }
      })
    ));
  }

  // Im Training ein Link, kein eingebetteter Player.
  //
  // Wer Spotify auf dem Telefon installiert hat, fährt damit besser: Die
  // App fängt den Link ab, spielt volle Titel statt der
  // Dreissig-Sekunden-Ausschnitte, und die Bedienung sitzt danach in der
  // Benachrichtigung — erreichbar, ohne diese App zu verlassen. Der
  // eingebettete Player kann beides nicht.
  function eingeklappt(quelle) {
    wurzel.appendChild(el('a.musikbtn', {
      href: seitenUrl(quelle), target: '_blank', rel: 'noopener',
      'aria-label': 'Musik in Spotify öffnen'
    }, icon('play', 15), 'Musik'));
  }

  function eingabe() {
    const feld = el('input.input', {
      type: 'url', inputmode: 'url', placeholder: 'Spotify-Link einfügen',
      'aria-label': 'Spotify-Link'
    });
    const fehler = el('p.hint', { hidden: true });

    const speichern = () => {
      try {
        merken(feld.value);
        vergessen();
        fehler.hidden = true;
        onChange?.();
        zeichne();
      } catch (err) {
        fehler.textContent = err.message;
        fehler.hidden = false;
      }
    };
    feld.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); speichern(); } });

    wurzel.appendChild(el('p.hint', {
      text: 'Playlist, Album oder Titel aus Spotify: Teilen → Link kopieren. Danach genügt ein Tipp, um sie in deiner Spotify-App zu starten.'
    }));
    wurzel.appendChild(feld);
    wurzel.appendChild(el('div.btnrow', {},
      el('button.btn', { type: 'button', text: 'Musik merken', onclick: speichern })));
    wurzel.appendChild(fehler);
  }

  // Wie beim Video: ohne hinterlegte Quelle bleibt das Training leer.
  function hinweisKompakt() {}
}

/** Sinnbild plus Titel für die Kartenüberschrift. */
export const musikIkon = () => icon('flamme', 17);
