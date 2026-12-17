/**
 * spotifyAuth.js — Anmeldung bei Spotify ohne Server.
 *
 * Verfahren: Authorization Code mit PKCE. Der klassische Weg verlangt
 * ein Client-Secret, das auf einem Server liegen müsste — den hat diese
 * App nicht und soll sie nicht haben. PKCE ersetzt das Secret durch ein
 * Einmalgeheimnis, das nur im Browser entsteht: Die App würfelt einen
 * Verifier, schickt dessen SHA-256-Abdruck mit zur Anmeldung und weist
 * sich beim Tausch von Code gegen Token mit dem Verifier aus. Wer den
 * Code unterwegs abfängt, kann ohne Verifier nichts damit anfangen.
 *
 * Die Zugangsdaten bleiben auf diesem Gerät. Sie wandern bewusst NICHT
 * in Sicherung und Geräteabgleich: Ein Auffrischungs-Token ist ein
 * Dauerschlüssel zum Konto, und der gehört nicht in eine Datei, die
 * zwischen Geräten hin und her geht.
 */

import { read, write, remove } from './storage.js';

const AUTH = 'https://accounts.spotify.com/authorize';
const TOKEN = 'https://accounts.spotify.com/api/token';

/* Nur was die Fernbedienung wirklich braucht. */
export const SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing'
].join(' ');

const K_CLIENT = 'spotifyClient';
const K_TOKEN  = 'spotifyToken';
const K_PKCE   = 'spotifyPkce';

/* ---------- Client-ID ---------- */

/**
 * Florians eigene App im Spotify-Dashboard, fest hinterlegt, damit beim
 * Einrichten nichts abgetippt werden muss.
 *
 * Eine Client-ID ist kein Geheimnis: Sie steht in jeder Anmeldeanfrage
 * und ist bei einem Browser-Client ohne Server grundsätzlich öffentlich
 * — anders als das Client-Secret, das hier nirgends vorkommt, weil
 * PKCE ohne es auskommt. Token bekommt nur, wer auf eine der im
 * Dashboard eingetragenen Weiterleitungsadressen umleiten kann, und das
 * sind ausschliesslich die Adressen dieser Seite.
 */
const VORGABE_CLIENT = 'e17ab4dd7e2e47bb81c7dcf211055559';

export const clientId = () => (read(K_CLIENT, '') || VORGABE_CLIENT).trim();
export const setzeClientId = id => write(K_CLIENT, String(id || '').trim());

/**
 * Die Weiterleitungsadresse muss im Spotify-Dashboard zeichengenau
 * eingetragen sein. Deshalb wird sie aus der laufenden Seite abgeleitet
 * und nicht von Hand gepflegt — sonst weicht sie irgendwann ab.
 */
export function redirectUri() {
  const u = new URL(window.location.href);
  u.search = ''; u.hash = '';
  return u.href;
}

/**
 * Beide Adressen, unter denen die App erreichbar ist: der Ordner und
 * die Datei darin. Welche gilt, hängt davon ab, ob vom Startbildschirm
 * oder aus dem Browser geöffnet wurde — Spotify prüft zeichengenau,
 * also gehören beide ins Dashboard.
 *
 * Abgeleitet wird vom Ordner, nicht von der aktuellen Adresse: Sonst
 * entstand aus einem Aufruf mit /index.html die Adresse
 * …/index.html/index.html.
 */
export function redirectKandidaten() {
  const u = new URL(window.location.href);
  u.search = ''; u.hash = '';
  const ordner = u.href.replace(/[^/]*$/, '');
  return [ordner, ordner + 'index.html'];
}

/* ---------- PKCE ---------- */

const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function zufall(laenge = 64) {
  const bytes = crypto.getRandomValues(new Uint8Array(laenge));
  return b64url(bytes).slice(0, laenge);
}

const abdruck = async verifier =>
  b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));

/** Startet die Anmeldung: leitet zu Spotify weiter. */
export async function anmelden() {
  const id = clientId();
  if (!id) throw new Error('Erst die Client-ID aus dem Spotify-Dashboard eintragen.');

  const verifier = zufall();
  const state = zufall(16);
  write(K_PKCE, { verifier, state });

  const u = new URL(AUTH);
  u.searchParams.set('client_id', id);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', redirectUri());
  u.searchParams.set('scope', SCOPES);
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('code_challenge', await abdruck(verifier));
  u.searchParams.set('state', state);
  window.location.assign(u.href);
}

/**
 * Nach der Rückkehr von Spotify: Code gegen Token tauschen.
 * Gibt zurück, ob etwas zu tun war — damit der Aufrufer weiss, ob er
 * die Adresszeile aufräumen und neu zeichnen muss.
 */
export async function rueckkehrPruefen() {
  const p = new URLSearchParams(window.location.search);
  const code = p.get('code');
  const fehler = p.get('error');
  if (!code && !fehler) return null;

  const pkce = read(K_PKCE, null);
  remove(K_PKCE);
  adresseAufraeumen();

  if (fehler) return { ok: false, text: fehler === 'access_denied'
    ? 'Zugriff abgelehnt — ohne Freigabe kann die App Spotify nicht steuern.'
    : 'Spotify meldet: ' + fehler };

  // Der State schützt davor, dass eine fremde Seite eine Anmeldung
  // unterschiebt. Stimmt er nicht, wird der Code nicht eingelöst.
  if (!pkce || p.get('state') !== pkce.state) {
    return { ok: false, text: 'Die Anmeldung passt nicht zur Anfrage dieses Geräts. Bitte neu starten.' };
  }

  try {
    await tausche({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      code_verifier: pkce.verifier
    });
    return { ok: true, text: 'Mit Spotify verbunden.' };
  } catch (e) {
    return { ok: false, text: 'Anmeldung fehlgeschlagen: ' + e.message };
  }
}

async function tausche(felder) {
  const antwort = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(), ...felder })
  });
  const daten = await antwort.json().catch(() => ({}));
  if (!antwort.ok) throw new Error(daten.error_description || daten.error || 'HTTP ' + antwort.status);

  write(K_TOKEN, {
    access: daten.access_token,
    // Beim Auffrischen schickt Spotify nicht immer einen neuen
    // Auffrischungs-Token mit. Fehlt er, gilt der alte weiter.
    refresh: daten.refresh_token || read(K_TOKEN, {})?.refresh || null,
    laeuftAb: Date.now() + (daten.expires_in || 3600) * 1000
  });
}

function adresseAufraeumen() {
  const u = new URL(window.location.href);
  u.search = '';
  window.history.replaceState({}, '', u.href);
}

/* ---------- Token im Betrieb ---------- */

export const istVerbunden = () => Boolean(read(K_TOKEN, null)?.refresh);

/**
 * Gültiges Zugriffs-Token, bei Bedarf aufgefrischt.
 * Eine Minute Vorlauf, damit ein Aufruf nicht mitten im Ablauf landet.
 */
export async function token() {
  const t = read(K_TOKEN, null);
  if (!t) return null;
  if (t.access && Date.now() < t.laeuftAb - 60000) return t.access;
  if (!t.refresh) return null;

  try {
    await tausche({ grant_type: 'refresh_token', refresh_token: t.refresh });
  } catch (e) {
    // Der Auffrischungs-Token hat eine begrenzte Lebensdauer — Spotify
    // nennt sie in den App-Einstellungen, derzeit 180 Tage. Läuft er ab
    // oder wird der Zugriff im Konto entzogen, antwortet Spotify mit
    // invalid_grant. Dann ist die Verbindung endgültig hin: Die toten
    // Daten werden verworfen, damit die Einstellungen wieder den
    // Verbinden-Knopf zeigen, statt bei jedem Takt denselben Fehler zu
    // melden.
    if (/invalid_grant|revoked/i.test(e.message)) {
      abmelden();
      throw new Error('Die Verbindung zu Spotify ist abgelaufen. Unter Mehr neu verbinden.');
    }
    throw e;
  }
  return read(K_TOKEN, null)?.access || null;
}

export function abmelden() {
  remove(K_TOKEN);
  remove(K_PKCE);
}
