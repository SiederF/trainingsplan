/**
 * musik.js — eine hinterlegte Spotify-Quelle für das Training.
 *
 * Eingebettet wird Spotifys eigener Player in einem iframe. Der Weg über
 * das Web-Playback-SDK wäre der schönere — eigene Tasten, Titel in der
 * App — verlangt aber ein Spotify-Konto mit Premium, eine Anmeldung über
 * OAuth und einen Server, der die Schlüssel hält. Für eine App, die ganz
 * ohne Server auskommt und offline startet, ist das der falsche Tausch.
 *
 * Grenzen des eingebetteten Players, damit sie nicht überraschen:
 * Er braucht Internet, er lässt sich von aussen nicht steuern, und ohne
 * in diesem Browser angemeldetes Spotify-Konto spielt er nur die
 * Dreissig-Sekunden-Ausschnitte.
 */

import { read, write } from './storage.js';

const KEY = 'musik';

/** Was sich einbetten lässt. Profile und Suchseiten gehören nicht dazu. */
const TYPEN = ['playlist', 'album', 'track', 'artist', 'show', 'episode'];

/**
 * Zerlegt eine Spotify-Adresse oder -URI.
 * Erkannt werden https://open.spotify.com/<typ>/<id>, mit Ländercode
 * davor (…/intl-de/…), sowie spotify:<typ>:<id>.
 * @returns {{typ:string, id:string}|null}
 */
export function quelleAus(eingabe) {
  const text = String(eingabe || '').trim();
  if (!text) return null;

  const uri = text.match(/^spotify:([a-z]+):([A-Za-z0-9]{22})$/);
  if (uri && TYPEN.includes(uri[1])) return { typ: uri[1], id: uri[2] };

  const url = text.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?([a-z]+)\/([A-Za-z0-9]{22})/);
  if (url && TYPEN.includes(url[1])) return { typ: url[1], id: url[2] };

  return null;
}

export const gespeichert = () => read(KEY, null);

/** Hinterlegt eine Quelle. Wirft mit lesbarem Grund, wenn sie nicht passt. */
export function merken(eingabe) {
  const q = quelleAus(eingabe);
  if (!q) {
    throw new Error('Das sieht nicht nach einem Spotify-Link aus. In der App: Teilen → Link kopieren.');
  }
  write(KEY, { ...q, at: new Date().toISOString() });
  return q;
}

export function entfernen() { write(KEY, null); }

/** Adresse des eingebetteten Players. theme=0 ist die dunkle Fassung. */
export const playerUrl = ({ typ, id }) =>
  `https://open.spotify.com/embed/${typ}/${id}?utm_source=generator&theme=0`;

/**
 * Normale Adresse. Ist die Spotify-App installiert, fängt sie den Link
 * ab und spielt in der App — volle Titel, Bedienung über die
 * Benachrichtigung, kein angemeldeter Browser nötig. Ohne App öffnet
 * sich die Webseite. Deshalb diese Adresse und nicht spotify:…, das
 * ohne installierte App ins Leere läuft.
 */
export const seitenUrl = ({ typ, id }) => `https://open.spotify.com/${typ}/${id}`;

/** Wie hoch der Player sein muss. Einzeltitel kommen mit weniger aus. */
export const hoehe = ({ typ }) => (typ === 'track' || typ === 'episode' ? 152 : 232);

export const TYP_NAME = {
  playlist: 'Playlist', album: 'Album', track: 'Titel',
  artist: 'Künstler', show: 'Podcast', episode: 'Folge'
};
