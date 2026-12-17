/**
 * spotifyApi.js — Fernbedienung für die laufende Spotify-App.
 *
 * Die Web API kann selbst kein Abspielgerät sein; sie dirigiert, was
 * ohnehin läuft. Genau das passt hier: Die Musik bleibt in der
 * Spotify-App — stabil, im Hintergrund, über die Benachrichtigung
 * bedienbar — und diese App zeigt Titel und Tasten, ohne dass man den
 * Trainingsbildschirm verlässt.
 *
 * Alle Steuerbefehle setzen Premium voraus; Spotify antwortet sonst mit
 * 403. Die Fehler werden hier in Klartext übersetzt, weil "403" am
 * Hangboard niemandem weiterhilft.
 */

import { token } from './spotifyAuth.js';

const BASIS = 'https://api.spotify.com/v1';

async function ruf(pfad, { method = 'GET', body } = {}) {
  const t = await token();
  if (!t) throw new Error('Nicht mit Spotify verbunden.');

  const antwort = await fetch(BASIS + pfad, {
    method,
    headers: {
      Authorization: 'Bearer ' + t,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });

  // 204 heisst: angenommen, kein Inhalt. Das ist der Normalfall bei
  // Play, Pause und Weiter.
  if (antwort.status === 204) return null;
  if (antwort.status === 202) throw new Error('Spotify ist noch nicht bereit. Starte in der Spotify-App einmal kurz einen Titel.');
  if (antwort.status === 404) throw new Error('Kein aktives Gerät. Starte in der Spotify-App einmal kurz einen Titel, danach bleibt sie steuerbar.');
  if (antwort.status === 403) throw new Error('Spotify lehnt den Befehl ab. Steuern von aussen setzt Premium voraus.');
  if (antwort.status === 429) throw new Error('Zu viele Anfragen an Spotify. Kurz warten.');

  const daten = await antwort.json().catch(() => null);
  if (!antwort.ok) throw new Error(daten?.error?.message || 'Spotify meldet HTTP ' + antwort.status);
  return daten;
}

/**
 * Was läuft gerade? Gibt null zurück, wenn nichts spielt — das ist
 * kein Fehler, sondern der Zustand vor dem ersten Antippen.
 */
export async function zustand() {
  const d = await ruf('/me/player');
  if (!d || !d.item) return null;
  return {
    laeuft: Boolean(d.is_playing),
    titel: d.item.name,
    kuenstler: (d.item.artists || []).map(a => a.name).join(', '),
    album: d.item.album?.name || '',
    bild: d.item.album?.images?.slice(-1)[0]?.url || null,
    dauer: d.item.duration_ms || 0,
    position: d.progress_ms || 0,
    geraet: d.device?.name || ''
  };
}

export const abspielen = () => ruf('/me/player/play', { method: 'PUT' });
export const anhalten  = () => ruf('/me/player/pause', { method: 'PUT' });
export const weiter    = () => ruf('/me/player/next', { method: 'POST' });
export const zurueck   = () => ruf('/me/player/previous', { method: 'POST' });

/** Hinterlegte Playlist starten. */
export const starte = ({ typ, id }) => ruf('/me/player/play', {
  method: 'PUT',
  body: typ === 'track'
    ? { uris: ['spotify:track:' + id] }
    : { context_uri: `spotify:${typ}:${id}` }
});

/** Geräte, auf die sich die Wiedergabe schieben lässt. */
export async function geraete() {
  const d = await ruf('/me/player/devices');
  return (d?.devices || []).map(g => ({ id: g.id, name: g.name, aktiv: g.is_active, typ: g.type }));
}

export const aufGeraet = id => ruf('/me/player', { method: 'PUT', body: { device_ids: [id], play: true } });
