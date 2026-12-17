/**
 * spotifyView.js — Fernbedienung und Einrichtung.
 *
 * Die Fernbedienung fragt den Zustand im Takt ab, weil Spotify von sich
 * aus nichts meldet. Ein einziger Abfrager versorgt alle sichtbaren
 * Anzeigen: Lägen Start- und Trainingsansicht je eigene an, verdoppelte
 * sich die Last gegen eine API mit Ratengrenze ohne jeden Gewinn.
 *
 * Abgefragt wird nur, solange die App im Vordergrund ist. Im Keller mit
 * gesperrtem Bildschirm wäre jede Anfrage verschenkt.
 */

import { el, clear } from './dom.js';
import { icon } from './icons.js';
import * as auth from '../core/spotifyAuth.js';
import * as api from '../core/spotifyApi.js';
import { gespeichert, seitenUrl, TYP_NAME } from '../core/musik.js';

const TAKT = 5000;

const hoerer = new Set();
let uhr = null;
let letzter = { stand: null, fehler: null };

async function abfragen() {
  try {
    letzter = { stand: await api.zustand(), fehler: null };
  } catch (e) {
    letzter = { stand: null, fehler: e.message };
  }
  hoerer.forEach(fn => fn(letzter));
}

function anmelden(fn) {
  hoerer.add(fn);
  fn(letzter);
  if (!uhr) {
    abfragen();
    uhr = setInterval(() => { if (document.visibilityState === 'visible') abfragen(); }, TAKT);
  }
  return () => {
    hoerer.delete(fn);
    if (!hoerer.size && uhr) { clearInterval(uhr); uhr = null; }
  };
}

/* ---------------- Fernbedienung ---------------- */

export function fernbedienung({ kompakt = false } = {}) {
  const wurzel = el('div.sp' + (kompakt ? '.sp--kompakt' : ''));

  const titel = el('div.sp__titel', { text: 'Verbinde …' });
  const unter = el('div.sp__unter', { text: '' });
  const balken = el('div.sp__balken', {}, el('div.sp__balken-fuell'));
  const fuell = balken.firstChild;

  const taste = (name, label, fn, gross = false) => el('button.sp__taste' + (gross ? '.sp__taste--gross' : ''), {
    type: 'button', 'aria-label': label,
    onclick: async () => {
      try { await fn(); setTimeout(abfragen, 350); }
      catch (e) { unter.textContent = e.message; }
    }
  }, icon(name, gross ? 24 : 20));

  const playTaste = taste('play', 'Abspielen', async () => {
    const s = letzter.stand;
    if (s?.laeuft) return api.anhalten();
    // Läuft nichts, startet die hinterlegte Playlist — sonst wüsste
    // Spotify nicht, was es abspielen soll.
    const quelle = gespeichert();
    if (!s && quelle) return api.starte(quelle);
    return api.abspielen();
  }, true);

  const tasten = el('div.sp__tasten', {},
    taste('vortitel', 'Vorheriger Titel', api.zurueck),
    playTaste,
    taste('nachtitel', 'Nächster Titel', api.weiter)
  );

  wurzel.appendChild(el('div.sp__text', {}, titel, unter));
  wurzel.appendChild(tasten);
  if (!kompakt) wurzel.appendChild(balken);

  const ab = anmelden(({ stand, fehler }) => {
    clear(playTaste);
    playTaste.appendChild(icon(stand?.laeuft ? 'pausetaste' : 'play', 24));

    if (fehler) { titel.textContent = 'Spotify nicht erreichbar'; unter.textContent = fehler; fuell.style.width = '0%'; return; }
    if (!stand) {
      const quelle = gespeichert();
      titel.textContent = quelle ? TYP_NAME[quelle.typ] + ' bereit' : 'Nichts läuft';
      unter.textContent = quelle ? 'Antippen startet sie in Spotify.' : 'Hinterleg eine Playlist, dann startet sie hier.';
      fuell.style.width = '0%';
      return;
    }
    titel.textContent = stand.titel;
    unter.textContent = [stand.kuenstler, stand.geraet].filter(Boolean).join(' · ');
    fuell.style.width = (stand.dauer ? Math.min(100, stand.position / stand.dauer * 100) : 0) + '%';
  });

  // Aufräumen, sobald die Anzeige aus dem Dokument fällt.
  const waechter = new MutationObserver(() => {
    if (!wurzel.isConnected) { ab(); waechter.disconnect(); }
  });
  queueMicrotask(() => {
    if (wurzel.isConnected) waechter.observe(document.body, { childList: true, subtree: true });
    else ab();
  });

  return wurzel;
}

/* ---------------- Einrichtung ---------------- */

export function einrichtung({ onChange, onMeldung } = {}) {
  const wurzel = el('div');
  zeichne();
  return wurzel;

  function zeichne() {
    clear(wurzel);
    auth.istVerbunden() ? verbunden() : formular();
  }

  function verbunden() {
    const quelle = gespeichert();
    wurzel.appendChild(el('p.note', {
      text: 'Verbunden. Titel und Tasten stehen auf der Startseite und im Training; die Musik läuft weiter in deiner Spotify-App.'
    }));
    if (quelle) {
      wurzel.appendChild(el('p.hint', {},
        'Hinterlegt: ', el('a', { href: seitenUrl(quelle), target: '_blank', rel: 'noopener', text: TYP_NAME[quelle.typ] })));
    }
    wurzel.appendChild(el('div.btnrow', {},
      el('button.btn.btn--ghost', {
        type: 'button', text: 'Verbindung lösen',
        onclick: () => { auth.abmelden(); onChange?.(); zeichne(); }
      })));
  }

  function formular() {
    const feld = el('input.input', {
      type: 'text', value: auth.clientId(), placeholder: 'Client-ID aus dem Spotify-Dashboard',
      'aria-label': 'Spotify Client-ID', autocomplete: 'off', spellcheck: 'false'
    });

    wurzel.appendChild(el('p.note', {
      text: 'Damit steuerst du Spotify aus dem Trainingsbildschirm: Titel, Play, Pause, Weiter. Abgespielt wird weiterhin in deiner Spotify-App, deshalb läuft die Musik auch bei gesperrtem Bildschirm.'
    }));

    wurzel.appendChild(el('div.btnrow', {},
      el('button.btn.btn--primary.btn--wide', {
        type: 'button', text: 'Mit Spotify verbinden',
        onclick: async () => {
          auth.setzeClientId(feld.value);
          try { await auth.anmelden(); }
          catch (e) { onMeldung?.(e.message, true); }
        }
      })
    ));

    wurzel.appendChild(el('details.falte', {},
      el('summary', { text: 'Eigene Spotify-App verwenden' }),
      el('p.hint', { text: 'Die App ist bereits eingerichtet — der Knopf oben genügt. Wer eine eigene Entwickler-App anlegen will, folgt diesen Schritten und trägt die Client-ID unten ein.' }),
      el('ol.steps', {},
      el('li', {}, 'Auf ', el('a', { href: 'https://developer.spotify.com/dashboard', target: '_blank', rel: 'noopener', text: 'developer.spotify.com/dashboard' }), ' mit deinem Konto anmelden und „Create app“ wählen.'),
      el('li', {}, 'Name und Beschreibung frei wählen. Bei „Redirect URI“ diese beiden Adressen eintragen — je nachdem, ob du die App vom Startbildschirm oder aus dem Browser öffnest, kommt die eine oder die andere zum Zug:'),
      el('li', {}, ...auth.redirectKandidaten().map(a => el('code.code', { text: a }))),
      el('li', {}, 'Unter „Which API/SDKs are you planning to use?“ die ', el('b', { text: 'Web API' }), ' ankreuzen, speichern.'),
      el('li', {}, 'In den Einstellungen der neuen App die ', el('b', { text: 'Client ID' }), ' kopieren und hier einfügen.')
      ),
      feld,
      el('p.hint', { text: 'Die Weiterleitungsadresse muss zeichengenau stimmen, sonst lehnt Spotify die Anmeldung ab.' })
    ));

    wurzel.appendChild(el('p.hint', {
      text: 'Zugangsdaten bleiben auf diesem Gerät und wandern nicht in Sicherung oder Geräteabgleich. Auf dem Tablet verbindest du dich also einmal gesondert.'
    }));
  }
}
