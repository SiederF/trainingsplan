/**
 * app.js — Einstiegspunkt. Hält den Zustand zusammen und entscheidet,
 * welche Ansicht gezeichnet wird. Enthält bewusst keine Trainingslogik:
 * die liegt in core/, die Darstellung in ui/.
 */

import { WEEKS } from './data/plan.js';
import { scheduleWeek } from './core/schedule.js';
import { createWorkout } from './core/workout.js';
import * as store from './core/storage.js';
import * as secrets from './core/secrets.js';
import * as sync from './core/sync.js';
import { encrypt, decrypt, saltOf } from './core/crypto.js';
import * as wake from './core/wakelock.js';
import * as sound from './core/sound.js';
import { el, clear, $, DAY_LABEL } from './ui/dom.js';
import { renderPlan, renderWeekChips, renderDayStrip } from './ui/planView.js';
import { renderRunner, renderSummary } from './ui/runnerView.js';
import { renderProgress, renderSettings } from './ui/progressView.js';
import { renderHome } from './ui/homeView.js';
import { rueckkehrPruefen } from './core/spotifyAuth.js';
import { createTimerOverlay } from './ui/timerOverlay.js';
import { renderSync } from './ui/syncView.js';
import { renderReadiness } from './ui/readinessView.js';
import { renderClimbForm, renderClimbStats } from './ui/climbLogView.js';
import { neuerEintrag, bestenGrad, ZIELGRAD, gradIndex } from './core/climbing.js';
import { hatFinger, beschwerdeMuster } from './core/readiness.js';
import { aktuelleLast } from './core/metrics.js';
import * as rehab from './core/rehab.js';

/** Wird bei jeder Veröffentlichung hochgezählt, zusammen mit CACHE in sw.js. */
export const APP_VERSION = '3.2.1';

/* Icons als SVG statt als Schriftzeichen: Zeichen wie ▤ oder ⚙ werden je
   nach Gerät unterschiedlich oder gar nicht dargestellt. */
const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9.6V20h13V9.6"/><path d="M9.5 20v-5.5h5V20"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 13.5h4M7.5 17h7"/></svg>',
  progress: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5V13M9.33 19.5V8M14.67 19.5v-6M20 19.5V4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5v2M12 18.5v2M20.5 12h-2M5.5 12h-2M18 6l-1.4 1.4M7.4 16.6 6 18M18 18l-1.4-1.4M7.4 7.4 6 6"/></svg>'
};

const TABS = [
  { id: 'home',     label: 'Start' },
  { id: 'plan',     label: 'Plan' },
  { id: 'progress', label: 'Fortschritt' },
  { id: 'settings', label: 'Mehr' }
];

const app = {
  tab: 'home',
  fenster: 28,          // Zeitraum der Kennzahlen auf der Startseite
  dayIndex: new Date().getDay() === 0 ? 6 : new Date().getDay() - 1,
  settings: store.loadSettings(),
  workout: null,
  summary: null,
  pending: null,        // Einheit wartet auf die Tagesform-Abfrage
  resume: null,         // unterbrochene Einheit, die fortgesetzt werden kann
  climbForm: false,     // Eingabemaske für einen Boulder offen
  wakeText: '',
  syncStatus: null,
  updateReady: false
};

const week = () => WEEKS[Math.min(app.settings.currentWeek, WEEKS.length) - 1];
const layout = () => scheduleWeek(week(), app.settings.boulderDays);

/* ---------------- Timer ---------------- */
const overlay = createTimerOverlay({
  onOpen: () => wake.acquire(),
  onClose: () => { if (!app.workout) wake.release(); }
});

wake.onChange(state => {
  app.wakeText = wake.STATE_TEXT[state] || '';
  overlay.setWakeText(app.wakeText);
  // Auch die Trainingsansicht zeigt den Zustand an — ohne dieses Neuzeichnen
  // bliebe dort der alte Text stehen, weil der Wechsel asynchron eintrifft.
  if (app.workout) render();
});

/* ---------------- Speichern ---------------- */
function updateSettings(next) {
  app.settings = next;
  store.saveSettings(next);
  sound.setEnabled(next.sound);
  render();
}

/* ---------------- Trainingsmodus ---------------- */
/** Erst fragen, dann starten. */
function startWorkout(session) {
  app.pending = session;
  app.summary = null;
  render();
}

function wirklichStarten(readiness) {
  const session = app.pending;
  app.pending = null;
  app.workout = createWorkout(week(), session, readiness);
  sound.unlock();
  wake.acquire();
  render();
}

function finishWorkout() {
  if (!app.workout) return;
  app.summary = app.workout.finish();
  app.workout = null;
  wake.release();
  render();
}

function abortWorkout() {
  const saetze = app.workout ? app.workout.erfassteSaetze() : 0;
  if (saetze && !confirm(
      `${saetze} erfasste ${saetze === 1 ? 'Satz geht' : 'Sätze gehen'} verloren. ` +
      'Willst du stattdessen speichern? Dann brich hier ab und nutze "Training speichern".')) {
    return;
  }
  if (app.workout) app.workout.verwerfen();
  app.workout = null;
  wake.release();
  render();
}

/* ---------------- Zeichnen ---------------- */
const main = () => $('#view');

function render() {
  // Kopfzeile
  $('#week-label').textContent = 'Woche ' + week().n;
  $('#block-label').textContent = week().blockName;

  const chips = $('#weekchips');
  const strip = $('#daystrip');
  const inWorkout = Boolean(app.workout || app.summary || app.pending || app.climbForm);

  const showPlanNav = app.tab === 'plan' && !inWorkout;

  // Auf der Startseite trägt das Begrüssungsband Woche und Block; die
  // Kopfzeile würde dasselbe ein zweites Mal sagen.
  $('.topbar').hidden = app.tab === 'home' && !inWorkout;

  chips.hidden = !showPlanNav;
  strip.hidden = !showPlanNav;

  if (showPlanNav) {
    const completed = store.loadCompleted();
    renderWeekChips(chips, {
      weeks: WEEKS, current: week().n, completed,
      onSelect: n => updateSettings({ ...app.settings, currentWeek: n })
    });
    renderDayStrip(strip, {
      layout: layout(), week: week(), dayIndex: app.dayIndex, completed,
      onSelect: i => { app.dayIndex = i; render(); }
    });
  }

  // Navigationszustand. Während einer laufenden Einheit ist die Navigation
  // gesperrt, damit kein Fehltipp den erfassten Fortschritt verwirft —
  // der Ausstieg läuft über "Training abbrechen" im Trainingsmodus.
  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === app.tab && !inWorkout));
    btn.disabled = Boolean(app.workout);
    btn.title = app.workout ? 'Während einer laufenden Einheit gesperrt' : '';
  });

  const root = main();

  if (app.resume && !app.workout) {
    const z = app.resume;
    const saetze = (z.results || []).reduce((n, r) => n + r.length, 0);
    root.appendChild(el('div.note.note--warn', { style: 'margin-bottom:16px' },
      el('strong', { text: 'Unterbrochene Einheit. ' }),
      `Woche ${z.week}, ${saetze} ${saetze === 1 ? 'Satz' : 'Sätze'} erfasst. Fortsetzen oder verwerfen?`,
      el('div.btnrow', {},
        el('button.btn.btn--primary.btn--sm', { type: 'button', text: 'Fortsetzen', onclick: wiederaufnehmen }),
        el('button.btn.btn--sm.btn--ghost', {
          type: 'button', text: 'Verwerfen',
          onclick: () => { store.clearActive(); app.resume = null; render(); }
        })
      )
    ));
  }

  if (app.updateReady) {
    root.appendChild(el('div.note', { style: 'margin-bottom:16px' },
      el('strong', { text: 'Neue Version bereit. ' }),
      'Beim Neuladen wird sie übernommen.',
      el('div.btnrow', {},
        el('button.btn.btn--primary.btn--sm', {
          type: 'button', text: 'Jetzt neu laden',
          onclick: () => location.reload()
        }),
        el('button.btn.btn--sm.btn--ghost', {
          type: 'button', text: 'Später',
          onclick: () => { app.updateReady = false; render(); }
        })
      )
    ));
  }

  if (app.climbForm) {
    renderClimbForm(root, {
      vorgabeOrt: store.loadBoulders().slice(-1)[0]?.ort || '',
      onSave: daten => {
        try {
          store.addBoulder(neuerEintrag(daten));
          app.climbForm = false;
          app.tab = 'progress';
          render();
        } catch (err) { alert(err.message); }
      },
      onAbbruch: () => { app.climbForm = false; render(); }
    });
    return;
  }

  if (app.pending) {
    renderReadiness(root, {
      session: app.pending,
      fingerRelevant: hatFinger(app.pending),
      muster: beschwerdeMuster(store.loadLog()),
      onStart: wirklichStarten,
      onAbbruch: () => { app.pending = null; render(); }
    });
    return;
  }

  if (app.summary) {
    renderSummary(root, { anpassungen: app.summary, onBack: () => { app.summary = null; render(); } });
    return;
  }

  if (app.workout) {
    (app.workout.state.hinweise || []).forEach(h =>
      root.appendChild(el('div.note', { text: h, style: 'margin-bottom:12px' })));

    renderRunner(root, {
      workout: app.workout,
      stangengewicht: app.settings.stangengewicht,
      kurzhantelgewicht: app.settings.kurzhantelgewicht,
      wakeText: app.wakeText,
      onTimer: cfg => overlay.open(cfg),
      onRecord: (wert, bewertung) => {
        app.workout.recordSet(wert, bewertung);
        if (app.workout.exerciseComplete() && !app.workout.isLastExercise()) app.workout.nextExercise();
        render();
      },
      onUndo: () => { app.workout.undoSet(); render(); },
      onNext: () => { app.workout.nextExercise(); render(); },
      onPrev: () => { app.workout.prevExercise(); render(); },
      onFinish: finishWorkout,
      onAbort: abortWorkout
    });
    return;
  }

  // Referenzvorgabe für den Max Hang: der Satz aus Woche 9, auf den sich
  // die Prozentmarken beziehen.
  const HANG_REFERENZ = { ex: 'maxhang_20', type: 'hold', sets: 5, hold: 10, rest: 180, load: 15 };

  if (app.tab === 'home') {
    renderHome(root, {
      week: week(), wochenGesamt: WEEKS.length, layout: layout(), dayIndex: app.dayIndex,
      log: store.loadLog(), boulders: store.loadBoulders(),
      completed: store.loadCompleted(), settings: app.settings,
      hangLast: aktuelleLast(HANG_REFERENZ, store.loadLevels()),
      fenster: app.fenster,
      onFenster: f => { app.fenster = f; render(); },
      onStart: startWorkout,
      onTab: t => { app.tab = t; render(); }
    });
  } else if (app.tab === 'plan') {
    renderPlan(root, {
      week: week(), layout: layout(), dayIndex: app.dayIndex,
      levels: store.loadLevels(), settings: app.settings,
      completed: store.loadCompleted(), onStart: startWorkout
    });
  } else if (app.tab === 'progress') {
    const levels = store.loadLevels();
    renderProgress(root, {
      weeks: WEEKS, week: week(), levels,
      log: store.loadLog(), completed: store.loadCompleted(),
      koerpergewicht: app.settings.koerpergewicht,
      hangLast: aktuelleLast(HANG_REFERENZ, levels),
      rehab: store.loadRehab(),
      gewichtsWarnung: gewichtsWarnung(),
      boulders: store.loadBoulders(),
      onNeuerBoulder: () => { app.climbForm = true; render(); },
      onBoulderLoeschen: at => { store.removeBoulder(at); render(); },
      onRepeatWeek: () => render(),
      onNextWeek: () => updateSettings({
        ...app.settings, currentWeek: Math.min(app.settings.currentWeek + 1, WEEKS.length)
      })
    });
  } else {
    renderSettings(root, {
      settings: app.settings,
      rehab: store.loadRehab(),
      onChange: updateSettings,
      onGewicht: setzeGewicht,
      onRehabStart: () => { store.saveRehab(rehab.starten()); render(); },
      onRehabEnde: () => {
        if (confirm('Wiedereinstieg beenden? Die Fingerlast wird danach nicht mehr gedeckelt.')) {
          store.saveRehab(rehab.beenden()); render();
        }
      },
      onMeldung: meldung,
      onExport: exportData,
      onImport: importData,
      onReset: resetData
    });
    const vslot = document.getElementById('version-slot');
    if (vslot) {
      vslot.appendChild(el('p.ex__meta', { text: 'Version ' + APP_VERSION }));
      vslot.appendChild(el('div.btnrow', {},
        el('button.btn.btn--sm', { type: 'button', text: 'Nach Update suchen', onclick: nachUpdateSuchen }),
        el('button.btn.btn--sm.btn--ghost', { type: 'button', text: 'Neu laden erzwingen', onclick: hartNeuladen })
      ));
      vslot.appendChild(el('p.hint', {
        text: 'Erzwingen wirft den Zwischenspeicher weg und holt alles neu. Deine Trainingsdaten bleiben; sie liegen getrennt davon.'
      }));
    }

    const slot = document.getElementById('sync-slot');
    if (slot) renderSync(slot, {
      eingerichtet: secrets.istEingerichtet(),
      entsperrt: secrets.istEntsperrt(),
      konfig: secrets.konfig(),
      status: app.syncStatus,
      onEinrichten: syncEinrichten,
      onEntsperren: syncEntsperren,
      onHoch: () => syncHochladen(),
      onRunter: () => syncHerunterladen(),
      onAuto: wert => { secrets.konfigSetzen({ auto: wert }); render(); },
      onAbschalten: syncAbschalten
    });
  }
}

/* ---------------- Daten ---------------- */
function exportData() {
  const blob = new Blob([JSON.stringify(store.exportAll(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: `trainingsplan-sicherung-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

async function importData(file) {
  try {
    store.importAll(JSON.parse(await file.text()));
    app.settings = store.loadSettings();
    render();
  } catch (err) {
    alert('Sicherung konnte nicht gelesen werden: ' + err.message);
  }
}

function resetData() {
  if (!confirm('Wirklich alle Fortschritte und Einstellungen löschen? Das lässt sich nicht rückgängig machen.')) return;
  store.resetAll();
  app.settings = store.loadSettings();
  app.tab = 'plan';
  render();
}

/* ---------------- Verschlüsselter Abgleich ---------------- */
function meldung(text, fehler = false) { app.syncStatus = { text, fehler }; render(); }

async function syncEinrichten({ passphrase, wiederholung, token, gistId }) {
  try {
    if (passphrase !== wiederholung) throw new Error('Die beiden Passphrasen stimmen nicht überein.');
    if (!token) throw new Error('Ohne Token kann nicht hochgeladen werden.');
    meldung('Schlüssel wird abgeleitet, das dauert einen Moment …');
    await secrets.einrichten(passphrase, token);
    await sync.tokenPruefen(token);
    if (gistId) secrets.konfigSetzen({ gistId });
    meldung('Eingerichtet. Lade jetzt den ersten Stand hoch.');
    await syncHochladen();
  } catch (err) {
    secrets.sperren();
    meldung(err.message, true);
  }
}

async function syncEntsperren(passphrase) {
  try {
    meldung('Entsperren …');
    await secrets.entsperren(passphrase);
    meldung('Entsperrt.');
    if (secrets.konfig().auto) await syncHerunterladen(true);
  } catch (err) { meldung(err.message, true); }
}

async function syncHochladen() {
  try {
    const token = await secrets.tokenHolen();
    const daten = store.exportAll();
    daten.syncedAt = new Date().toISOString();
    const key = secrets.schluesselHolen();
    const umschlag = await encrypt(daten, key, saltOf({ salt: secrets.konfig().salt }));
    umschlag.syncedAt = daten.syncedAt;

    let gistId = secrets.konfig().gistId;
    if (!gistId) {
      gistId = await sync.gistAnlegen(token, umschlag);
      secrets.konfigSetzen({ gistId });
    } else {
      await sync.hochladen(token, gistId, umschlag);
    }
    secrets.konfigSetzen({ lastSync: daten.syncedAt });
    meldung('Hochgeladen. Gist-ID: ' + gistId);
  } catch (err) { meldung(err.message, true); }
}

async function syncHerunterladen(still = false) {
  try {
    const token = await secrets.tokenHolen();
    const gistId = secrets.konfig().gistId;
    if (!gistId) throw new Error('Keine Gist-ID hinterlegt.');

    const umschlag = await sync.herunterladen(token, gistId);
    if (!umschlag) { meldung('Im Gist liegt noch kein Stand.', true); return; }

    const entfernt = umschlag.syncedAt || null;
    const richtung = sync.vergleiche(secrets.konfig().lastSync, entfernt);
    if (richtung === 'lokal' && !still) {
      meldung('Dein Gerät hat den neueren Stand. Lade lieber hoch, statt herunterzuladen.', true);
      return;
    }
    if (richtung === 'gleich' && still) { app.syncStatus = null; render(); return; }

    const daten = await decrypt(umschlag, secrets.schluesselHolen());
    store.importAll(daten);
    app.settings = store.loadSettings();
    secrets.konfigSetzen({ lastSync: entfernt });
    meldung('Stand übernommen' + (entfernt ? ' vom ' + new Date(entfernt).toLocaleString('de-DE') : '') + '.');
  } catch (err) { meldung(err.message, true); }
}

function syncAbschalten() {
  if (!confirm('Abgleich entfernen? Token und Gist-Verknüpfung werden gelöscht. Deine Trainingsdaten auf diesem Gerät bleiben erhalten.')) return;
  secrets.abschalten();
  meldung('Abgleich entfernt.');
}

/* ---------------- Körpergewicht ---------------- */
function setzeGewicht(kg) {
  if (!kg || kg < 30 || kg > 200) { alert('Bitte ein Gewicht zwischen 30 und 200 kg eintragen.'); return; }
  store.addWeight(kg);
  updateSettings({ ...app.settings, koerpergewicht: kg });
}

/**
 * Warnt, wenn das Körpergewicht schneller steigt als die Hanglast. Genau
 * dieser Fall macht dich am Fels schwächer, obwohl die Zahlen im
 * Krafttraining besser aussehen.
 */
function gewichtsWarnung() {
  const w = store.loadWeights();
  if (w.length < 2) return null;
  const erst = w[0], letzt = w[w.length - 1];
  const zunahme = letzt.kg - erst.kg;
  const wochen = Math.max(1, (new Date(letzt.at) - new Date(erst.at)) / (7 * 86400000));
  const proWoche = zunahme / wochen;
  if (proWoche > 0.35)
    return `Dein Gewicht steigt um rund ${proWoche.toFixed(2).replace('.', ',')} kg pro Woche. Das ist mehr als die angepeilten 0,2 kg — bei dem Tempo ist ein größerer Teil davon Fett, und das Kraft-Gewichts-Verhältnis leidet. Kalorienüberschuss etwas zurücknehmen.`;
  if (zunahme < -0.5 && wochen > 2)
    return `Du hast seit Beginn ${Math.abs(zunahme).toFixed(1).replace('.', ',')} kg abgenommen, obwohl Aufbau das Ziel ist. Prüf, ob die Kalorien zum Radpendeln passen.`;
  return null;
}

/* ---------------- Aktualisierung ---------------- */
let swRegistration = null;
let updateGemeldet = false;

/** Sucht von Hand nach einer neuen Fassung. */
async function nachUpdateSuchen() {
  if (!swRegistration) { meldung('Diese Fassung läuft ohne Service Worker.', true); return; }
  try {
    await swRegistration.update();

    // update() ist fertig, sobald die Prüfung durch ist — nicht, sobald
    // eine gefundene Fassung installiert wurde. Vorher meldete die App
    // deshalb "du hast die aktuelle Fassung", während im Hintergrund
    // noch die neue geladen wurde. Jetzt zählt, ob eine zweite Fassung
    // in der Registrierung steht.
    if (swRegistration.installing || swRegistration.waiting) {
      meldung('Neue Version gefunden, wird geladen …');
      return;
    }
    meldung(app.updateReady
      ? 'Neue Version bereit — lade die App neu.'
      : 'Kein Update gefunden — du hast die aktuelle Fassung.');
  } catch {
    meldung('Suche fehlgeschlagen. Bist du online?', true);
  }
}

/**
 * Notausgang, wenn ein Service Worker hängenbleibt.
 *
 * Ein alter Service Worker kann eine Fassung endlos weiterliefern: Er
 * beantwortet jede Anfrage aus seinem Zwischenspeicher, und schlägt das
 * Nachladen der neuen Fassung einmal fehl, versucht er es von sich aus
 * nicht beliebig oft. Dann hilft nur, ihn abzumelden und die
 * Zwischenspeicher zu leeren.
 *
 * Die Trainingsdaten sind davon nicht betroffen — die liegen im lokalen
 * Speicher, nicht im Cache des Service Workers.
 */
async function hartNeuladen() {
  meldung('Zwischenspeicher wird geleert …');
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
    if (window.caches) {
      const namen = await caches.keys();
      await Promise.all(namen.map(n => caches.delete(n)));
    }
  } catch { /* auch halb geglückt ist besser als gar nicht */ }
  // Mit Zeitstempel, damit auch der Browser-Cache umgangen wird.
  const u = new URL(window.location.href);
  u.search = '?neu=' + Date.now();
  window.location.replace(u.href);
}

/* ---------------- Aufbau ---------------- */
function buildNav() {
  const tabbar = $('#tabbar');
  const sidebar = $('#sidebar');
  TABS.forEach(t => {
    tabbar.appendChild(el('button.tab', {
      type: 'button', role: 'tab', 'data-tab': t.id, 'aria-selected': 'false',
      'aria-label': t.label,
      onclick: () => { app.tab = t.id; render(); }
    }, el('span.tab__icon', { html: ICONS[t.id] }), el('span', { text: t.label })));

    sidebar.appendChild(el('button.navitem', {
      type: 'button', role: 'tab', 'data-tab': t.id, 'aria-selected': 'false',
      onclick: () => { app.tab = t.id; render(); }
    }, el('span.tab__icon', { html: ICONS[t.id] }), el('span', { text: t.label })));
  });
}

/**
 * Eine unterbrochene Einheit anbieten. Das Betriebssystem schließt Apps
 * im Hintergrund ohne Vorwarnung — ohne dieses Angebot wäre die Arbeit weg.
 */
function wiederaufnahmePruefen() {
  const z = store.loadActive();
  if (!z || !z.items) return;
  const stunden = (Date.now() - new Date(z.startedAt).getTime()) / 3600000;
  if (stunden > 12) { store.clearActive(); return; }   // zu alt, um sinnvoll zu sein
  app.resume = z;
}

function wiederaufnehmen() {
  const z = app.resume;
  app.resume = null;
  const wk = WEEKS[Math.min(z.week, WEEKS.length) - 1];
  const session = wk.sessions.find(s2 => s2.id === z.sessionId);
  if (!session) { store.clearActive(); render(); return; }
  app.workout = createWorkout(wk, session, z.readiness, z);
  sound.unlock();
  wake.acquire();
  render();
}

function init() {
  if (!app.settings.startedAt) {
    app.settings.startedAt = new Date().toISOString();
    store.saveSettings(app.settings);
  }
  sound.setEnabled(app.settings.sound);
  wiederaufnahmePruefen();

  // Dauerhaften Speicher anfordern. Ohne das räumt Safari Daten von Seiten
  // weg, die sieben Tage nicht geöffnet wurden, und Android bei knappem
  // Speicher. Bei installierten Apps wird es meist ohne Rückfrage gewährt.
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

  document.body.appendChild(overlay.root);
  buildNav();
  render();

  // Kommt die App von der Spotify-Anmeldung zurück, steht der Code in
  // der Adresszeile. Einlösen, Adresse aufräumen, neu zeichnen.
  rueckkehrPruefen().then(e => {
    if (!e) return;
    meldung(e.text, !e.ok);
    render();
  }).catch(() => {});

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        swRegistration = await navigator.serviceWorker.register('./sw.js');

        // Bei jedem Start selbst nachsehen. Ohne das prüft der Browser
        // eine installierte App kaum noch, und eine neue Fassung kam
        // schlicht nie an.
        swRegistration.update().catch(() => {});

        // Und jedes Mal, wenn die App wieder in den Vordergrund kommt.
        // Nicht öfter als alle zehn Minuten: Die Prüfung ist zwar
        // billig, aber im Keller ohne Netz auch sinnlos.
        let zuletztGeprueft = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible') return;
          if (Date.now() - zuletztGeprueft < 600000) return;
          zuletztGeprueft = Date.now();
          swRegistration?.update().catch(() => {});
        });

        // Übernimmt ein neuer Service Worker, ist die neue Fassung im Cache.
        // Bewusst kein automatisches Neuladen: Das würde mitten in einer
        // Einheit die erfassten Sätze verwerfen.
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (updateGemeldet) return;
          updateGemeldet = true;
          app.updateReady = true;
          render();
        });
      } catch { /* ohne Service Worker läuft die App trotzdem */ }
    });
  }
}

init();
