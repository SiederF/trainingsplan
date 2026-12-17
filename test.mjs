/**
 * test.mjs — Prüft die Logik ohne Browser.
 * Aufruf: node test.mjs
 */

import { WEEKS, DAYS } from './js/data/plan.js';
import { EXERCISES, getExercise } from './js/data/exercises.js';
import { scheduleWeek, boulderDaysWarning } from './js/core/schedule.js';
import { applyLevel, evaluate, decayFor, effectiveLevel, describeLevel,
         isOvershoot, OVERSHOOT, OVERSHOOT_STREAK, MAX_EXTRA_SETS } from './js/core/progression.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; }
  else { fail++; console.log('  FEHLER: ' + name + (extra ? ' — ' + extra : '')); }
};
const section = t => console.log('\n' + t);

/* ---------- 1. Plandaten ---------- */
section('1. Plandaten');
ok('14 Wochen vorhanden', WEEKS.length === 14);
WEEKS.forEach(w => {
  ok('Woche ' + w.n + ' hat 7 Einheiten', w.sessions.length === 7, w.sessions.length + ' gefunden');
  w.sessions.forEach(s => {
    s.items.forEach(it => {
      ok('Übung bekannt: ' + it.ex, !!getExercise(it.ex));
      if (it.type === 'reps') ok(it.ex + ' hat Sätze und Wdh', it.sets > 0 && it.reps > 0);
      if (it.type === 'hold') ok(it.ex + ' hat Sätze und Haltezeit', it.sets > 0 && it.hold > 0);
      if (it.type === 'interval') ok(it.ex + ' hat Intervalldaten', it.work > 0 && it.rounds > 0);
    });
    s.warmup.forEach(id => ok('Aufwärmübung bekannt: ' + id, !!getExercise(id)));
  });
});

/* ---------- 2. Muskelabdeckung je Woche ---------- */
section('2. Muskelabdeckung');
const GRUPPEN = ['pull', 'push', 'core', 'finger'];
WEEKS.forEach(w => {
  const groups = new Set();
  w.sessions.forEach(s => s.items.forEach(it => {
    const ex = getExercise(it.ex);
    if (ex) groups.add(ex.group);
  }));
  GRUPPEN.forEach(g => ok(`Woche ${w.n} deckt ${g} ab`, groups.has(g)));
});

/* ---------- 3. Wochenplanung ---------- */
section('3. Wochenplanung um die Fels-Tage');
const KOMBIS = [[0], [1], [2], [3], [4], [5], [6], [1, 5], [3, 5], [0, 4], [2, 6], [1, 4]];
KOMBIS.forEach(bd => {
  WEEKS.forEach(w => {
    const lay = scheduleWeek(w, bd);
    ok(`W${w.n} ${bd}: sieben Slots`, lay.length === 7);
    const climbs = lay.filter(s => s && s.kind === 'climb').length;
    ok(`W${w.n} ${bd}: ${bd.length} Felstage belegt`, climbs === bd.length, climbs + ' gefunden');
    const belegt = lay.filter(Boolean).length;
    ok(`W${w.n} ${bd}: keine Einheit verloren`, belegt === 5 + bd.length, belegt + ' belegt');
    // Finger-Einheiten nicht an aufeinanderfolgenden Tagen
    for (let i = 0; i < 7; i++) {
      const a = lay[i], b = lay[(i + 1) % 7];
      const fin = s => s && ['finger', 'climb', 'test'].includes(s.kind);
      if (fin(a) && fin(b) && Math.min(...[bd[1] - bd[0], 7 - (bd[1] - bd[0])].filter(Number.isFinite)) >= 2) {
        ok(`W${w.n} ${bd}: kein Fingerdoppel an ${DAYS[i]}`, false);
      }
    }
  });
});
ok('Warnung bei benachbarten Felstagen', boulderDaysWarning([6, 0]) !== null);
ok('Keine Warnung bei Abstand', boulderDaysWarning([1, 5]) === null);

/* ---------- 4. Progression ---------- */
section('4. Progressionslogik');
const alleSauber = [{ target: 3, done: 3, rating: 'ok' }, { target: 3, done: 3, rating: 'leicht' }];
ok('Alle Sätze sauber → schwerer', evaluate(alleSauber).delta === 1);
ok('Am Limit → gleich', evaluate([{ target: 3, done: 3, rating: 'schwer' }]).delta === 0);
ok('Ein Satz knapp → gleich', evaluate([{ target: 3, done: 3, rating: 'ok' }, { target: 3, done: 2, rating: 'ok' }]).delta === 0);
ok('Zwei Sätze knapp → leichter', evaluate([{ target: 3, done: 2, rating: 'ok' }, { target: 3, done: 1, rating: 'ok' }]).delta === -1);
ok('Abbruch → leichter', evaluate([{ target: 3, done: 3, rating: 'fail' }]).delta === -1);
ok('Keine Daten → gleich', evaluate([]).delta === 0);

ok('Pause 5 Tage ohne Abschlag', decayFor(5) === 0);
ok('Pause 15 Tage → 1 Stufe', decayFor(15) === 1);
ok('Pause 30 Tage → 2 Stufen', decayFor(30) === 2);
ok('Pause 90 Tage → 3 Stufen', decayFor(90) === 3);

const vorGestern = new Date(Date.now() - 30 * 86400000).toISOString();
ok('Wirksames Level fällt nach Pause', effectiveLevel({ level: 4, lastDone: vorGestern }) === 2);
ok('Level nie unter −3', effectiveLevel({ level: -5, lastDone: null }) === -3);

/* ---------- 4b. 2-für-2-Regel ---------- */
section('4b. 2-für-2-Regel (NSCA / ACSM)');
const ueber = [{ target: 3, done: 3, rating: 'ok' }, { target: 3, done: 5, rating: 'leicht' }];
const knapp = [{ target: 3, done: 3, rating: 'ok' }, { target: 3, done: 4, rating: 'ok' }];

ok('Zwei Wdh über Ziel erkannt', isOvershoot(ueber, 'reps') === true);
ok('Eine Wdh über Ziel reicht nicht', isOvershoot(knapp, 'reps') === false);
ok('Haltezeit 20 % über Ziel erkannt', isOvershoot([{ target: 10, done: 12, rating: 'ok' }], 'hold') === true);
ok('Haltezeit 10 % über Ziel reicht nicht', isOvershoot([{ target: 10, done: 11, rating: 'ok' }], 'hold') === false);

const e1 = evaluate(ueber, { type: 'reps', exerciseId: 'dips', streak: 0 });
ok('Erste Überschreitung → einfacher Schritt', e1.delta === 1, 'delta ' + e1.delta);
ok('Erste Überschreitung merkt sich Serie', e1.streak === 1, 'streak ' + e1.streak);

const e2 = evaluate(ueber, { type: 'reps', exerciseId: 'dips', streak: 1 });
ok('Zweite Überschreitung → doppelter Schritt', e2.delta === 2, 'delta ' + e2.delta);
ok('Serie wird danach zurückgesetzt', e2.streak === 0);

const e3 = evaluate(alleSauber, { type: 'reps', exerciseId: 'dips', streak: 1 });
ok('Ohne Überschreitung bricht die Serie', e3.streak === 0 && e3.delta === 1);

const eFinger = evaluate(ueber, { type: 'reps', exerciseId: 'repeaters_20', streak: 1 });
ok('Am Hangboard kein Doppelschritt', eFinger.delta === 1, 'delta ' + eFinger.delta);

const eFail = evaluate([{ target: 3, done: 1, rating: 'fail' }], { type: 'reps', exerciseId: 'dips', streak: 5 });
ok('Abbruch löscht die Serie', eFail.streak === 0 && eFail.delta === -1);

/* ---------- 5. Vorgaben anpassen ---------- */
section('5. Vorgabenanpassung');
const wdhUebung = { ex: 'pullup_vol', type: 'reps', sets: 6, reps: 3, rest: 120 };
ok('Wiederholungen steigen', applyLevel(wdhUebung, 2).reps === 5);
ok('Wiederholungen fallen', applyLevel(wdhUebung, -1).reps === 2);
ok('Untergrenze greift', applyLevel(wdhUebung, -10).reps === EXERCISES.pullup_vol.progress.min);

const lastUebung = { ex: 'maxhang_20', type: 'hold', sets: 5, hold: 10, rest: 180, load: 7.5 };
ok('Last steigt um 2,5 kg', applyLevel(lastUebung, 1).load === 10);
ok('Haltezeit bleibt bei Last-Modus', applyLevel(lastUebung, 1).hold === 10);
ok('Last nie negativ', applyLevel(lastUebung, -20).load === 0);

const halteUebung = { ex: 'front_lever_tuck', type: 'hold', sets: 5, hold: 10, rest: 60 };
ok('Haltezeit steigt um 2 s', applyLevel(halteUebung, 1).hold === 12);

ok('Bouldern bleibt unverändert', applyLevel({ ex: 'boulder_rock', type: 'free' }, 3).adjusted === undefined);
ok('Beschreibung für Last', describeLevel('maxhang_20', 2) === '+5 kg gegenüber Plan');
ok('Beschreibung für Wdh', describeLevel('pullup_vol', -1) === '−1 Wdh gegenüber Plan');
ok('Keine Beschreibung ohne Anpassung', describeLevel('pullup_vol', 0) === null);

/* ---------- 6. Satzaufstockung an der Obergrenze ---------- */
section('6. Satzaufstockung');
const dipsMax = EXERCISES.dips.progress.max;      // 20
const dipsBasis = { ex: 'dips', type: 'reps', sets: 4, reps: 8, rest: 120 };
const anGrenze = applyLevel(dipsBasis, dipsMax - 8);
ok('An der Obergrenze noch keine Zusatzsätze', anGrenze.sets === 4 && anGrenze.reps === dipsMax);
const ueberGrenze = applyLevel(dipsBasis, dipsMax - 8 + 2);
ok('Zwei Wdh über Grenze → ein Satz mehr', ueberGrenze.sets === 5 && ueberGrenze.reps === dipsMax,
   'sets ' + ueberGrenze.sets + ' reps ' + ueberGrenze.reps);
const weitUeber = applyLevel(dipsBasis, dipsMax - 8 + 20);
ok('Satzaufstockung ist gedeckelt', weitUeber.sets === 4 + MAX_EXTRA_SETS, 'sets ' + weitUeber.sets);

/* ---------- 7. Lastsprung im empfohlenen Korridor ---------- */
section('7. Laststeigerung 2–10 % (ACSM)');
const koerper = 71;
const basisLast = { ex: 'maxhang_20', type: 'hold', sets: 5, hold: 10, rest: 180, load: 10 };
const gesamtVorher = koerper + basisLast.load;
const einfach = (applyLevel(basisLast, 1).load - basisLast.load) / gesamtVorher * 100;
const doppelt = (applyLevel(basisLast, 2).load - basisLast.load) / gesamtVorher * 100;
ok('Einfacher Schritt zwischen 2 und 10 %', einfach >= 2 && einfach <= 10, einfach.toFixed(1) + ' %');
ok('Doppelter Schritt zwischen 2 und 10 %', doppelt >= 2 && doppelt <= 10, doppelt.toFixed(1) + ' %');


/* ---------- 8. Tagesform und Fingerzustand ---------- */
import { anpassen, hatFinger, beschwerdeMuster, istFinger, SPERRE_EINHEITEN } from './js/core/readiness.js';
import { mitSperre } from './js/core/progression.js';

section('8. Tagesform und Fingerzustand');

const probe = [
  { ex: 'maxhang_20', type: 'hold', sets: 5, hold: 10, rest: 180, load: 15 },
  { ex: 'dips_weighted', type: 'reps', sets: 4, reps: 6, rest: 150, load: 10 },
  { ex: 'db_press', type: 'reps', sets: 3, reps: 12, rest: 60 }
];

const normal = anpassen(probe, { form: 'normal', finger: 'frei' });
ok('Normale Tagesform ändert nichts',
   normal.items[1].reps === 6 && normal.items[0].hold === 10 && normal.entfernt === 0);

const gut = anpassen(probe, { form: 'gut', finger: 'frei' });
ok('Gute Form: Wdh zehn Prozent hoch', gut.items[1].reps === 7, 'reps ' + gut.items[1].reps);
ok('Gute Form: Haltezeit hoch', gut.items[0].hold === 11, 'hold ' + gut.items[0].hold);
ok('Gute Form lässt die Last unverändert', gut.items[1].load === 10);

const muede = anpassen(probe, { form: 'schwach', finger: 'frei' });
ok('Müde: Wdh zehn Prozent runter', muede.items[1].reps === 5, 'reps ' + muede.items[1].reps);
ok('Müde lässt die Last unverändert', muede.items[0].load === 15);

const ziehen = anpassen(probe, { form: 'normal', finger: 'ziehen' });
ok('Ziehen senkt nur die Fingerlast', ziehen.items[0].load === 13.5, 'load ' + ziehen.items[0].load);
ok('Ziehen lässt Oberkörperlast unberührt', ziehen.items[1].load === 10);
ok('Ziehen sperrt die Steigerung', ziehen.items[0].keineSteigerung === true);
ok('Ziehen schaltet auf offenen Griff', ziehen.items[0].offenerGriff === true);

const schmerz = anpassen(probe, { form: 'normal', finger: 'schmerz' });
ok('Schmerz entfernt Fingerübungen', schmerz.entfernt === 1 && schmerz.items.length === 2);
ok('Schmerz lässt Push- und Pulltraining stehen',
   schmerz.items.every(i => !istFinger(i.ex)) && schmerz.items.length === 2);
ok('Schmerz erzeugt einen Hinweis', schmerz.hinweise.some(h => h.includes('Oberkörpertraining')));

ok('Hangboard löst die Fingerfrage aus',
   hatFinger({ items: [{ ex: 'maxhang_20' }], warmup: [] }) === true);
ok('Klettern löst die Fingerfrage aus',
   hatFinger({ items: [{ ex: 'boulder_rock' }], warmup: ['w_dyn'] }) === true);
ok('Reine Push-Einheit ohne Fingerfrage',
   hatFinger({ items: [{ ex: 'dips' }, { ex: 'db_press' }, { ex: 'wrist_curl' }], warmup: ['w_dyn'] }) === false);
ok('Handgelenk-Curls zählen nicht als Ringbandbelastung', istFinger('wrist_curl') === false);
ok('Klettern wird bei Schmerz nicht gestrichen',
   anpassen([{ ex: 'boulder_rock', type: 'free' }], { finger: 'schmerz' }).items.length === 1);
ok('Klettern bei Schmerz erzeugt eine Warnung',
   anpassen([{ ex: 'boulder_rock', type: 'free' }], { finger: 'schmerz' })
     .hinweise.some(h => h.includes('Ringbandrisse')));
// Jede Einheit mit Ringbandbelastung im echten Plan muss fragen
ok('Alle Board- und Klettertage fragen nach den Fingern',
   WEEKS.every(w => w.sessions.filter(s => s.kind === 'finger' || s.kind === 'climb').every(hatFinger)));

const heute = new Date().toISOString();
ok('Drei Meldungen ergeben ein Muster',
   beschwerdeMuster([1,2,3].map(() => ({ at: heute, readiness: { finger: 'ziehen' } }))) !== null);
ok('Zwei Meldungen noch nicht',
   beschwerdeMuster([1,2].map(() => ({ at: heute, readiness: { finger: 'ziehen' } }))) === null);

/* ---------- 9. Steigerungssperre ---------- */
section('9. Steigerungssperre nach Beschwerden');
const gutesErgebnis = { delta: 2, streak: 0, reason: 'x' };
const gesperrt = mitSperre(gutesErgebnis, SPERRE_EINHEITEN);
ok('Sperre verhindert den Sprung', gesperrt.delta === 0, 'delta ' + gesperrt.delta);
ok('Sperre zählt herunter', gesperrt.sperre === SPERRE_EINHEITEN - 1);
ok('Ohne Sperre bleibt der Sprung', mitSperre(gutesErgebnis, 0).delta === 2);
ok('Rückstufung bleibt trotz Sperre möglich',
   mitSperre({ delta: -1, streak: 0, reason: 'y' }, 2).delta === -1);

/* ---------- 10. Griffarten mit eigenem Fortschritt ---------- */
section('10. Griffarten getrennt');
['maxhang_20','maxhang_open','maxhang_sloper','maxhang_pocket','onearm_assist'].forEach(id =>
  ok('Eigener Eintrag: ' + id, !!EXERCISES[id] && EXERCISES[id].progress.mode === 'load'));
ok('Sloper darf mit Band entlastet werden', EXERCISES.maxhang_sloper.progress.min < 0);
ok('Einarmhang startet entlastet und endet bei null',
   EXERCISES.onearm_assist.progress.min === -40 && EXERCISES.onearm_assist.progress.max === 0);
const sloperLast = applyLevel({ ex: 'maxhang_sloper', type: 'hold', sets: 3, hold: 10, rest: 180, load: 0 }, 2);
ok('Sloperfortschritt rechnet eigenständig', sloperLast.load === 5, 'load ' + sloperLast.load);

/* ---------- 11. Neue Planinhalte ---------- */
section('11. Neue Planinhalte');
const alleIds = new Set();
WEEKS.forEach(w => w.sessions.forEach(s => s.items.forEach(i => alleIds.add(i.ex))));
ok('Sloper kommt im Plan vor', alleIds.has('maxhang_sloper'));
ok('Pocket kommt im Plan vor', alleIds.has('maxhang_pocket'));
ok('Einarmhang kommt im Plan vor', alleIds.has('onearm_assist'));
ok('Hüfttest kommt im Plan vor', alleIds.has('t_hip'));
// In Deload-Wochen gehört explosive Arbeit bewusst NICHT hinein.
const trainingsWochen = WEEKS.filter(w => !w.deload);
ok('Jeder Boulder-Tag im Training enthält explosive Züge',
   trainingsWochen.every(w =>
     w.sessions.filter(s => s.kind === 'climb').every(s => s.items.some(i => i.ex === 'explosive'))));
ok('Deload-Wochen bleiben ohne explosive Züge',
   WEEKS.filter(w => w.deload).every(w =>
     w.sessions.filter(s => s.kind === 'climb').every(s => !s.items.some(i => i.ex === 'explosive'))));


/* ---------- 12. Kraft-Gewichts-Verhältnis ---------- */
import { hangProzent, einordnung, kiloBis, zugDruck, naechsterZyklus } from './js/core/metrics.js';
import * as reha from './js/core/rehab.js';

section('12. Kraft-Gewichts-Verhältnis');
ok('71 kg plus 15 kg ergibt 121,1 %', hangProzent(71, 15) === 121.1, String(hangProzent(71, 15)));
ok('Ohne Zusatzlast sind es 100 %', hangProzent(71, 0) === 100);
ok('Ohne Körpergewicht kein Wert', hangProzent(0, 15) === null);

const e140 = einordnung(140);
ok('140 % trifft die 7a-Marke', e140.erreicht.pct === 140);
ok('Nächste Marke ist 7a+', e140.naechste.pct === 146);
ok('Unter allen Marken kein erreichter Grad', einordnung(120).erreicht === null);
ok('Über 158 % keine nächste Marke mehr', einordnung(160).naechste === null);

ok('Von +15 kg fehlen bis 158 % noch 26,2 kg',
   kiloBis(71, 158, 15) === 26.2, String(kiloBis(71, 158, 15)));
ok('Schwereres Körpergewicht verlangt mehr Zusatzlast',
   kiloBis(75, 158, 15) > kiloBis(71, 158, 15));

/* ---------- 13. Zug-Druck-Verhältnis ---------- */
section('13. Zug-Druck-Verhältnis');
const jetzt = new Date().toISOString();
const satz = (ex, n) => ({ ex, sets: Array.from({ length: n }, () => ({ target: 5, done: 5, rating: 'ok' })) });
ok('Ohne Daten keine Kennzahl', zugDruck([]) === null);
const ausgewogen = zugDruck([{ at: jetzt, items: [satz('pullup_vol', 6), satz('dips', 4)] }]);
ok('1,5 zu 1 gilt als ausgewogen', ausgewogen.bewertung === 'ausgewogen', String(ausgewogen.quote));
const schief = zugDruck([{ at: jetzt, items: [satz('pullup_vol', 9), satz('dips', 2)] }]);
ok('4,5 zu 1 wird als zugdominant erkannt', schief.bewertung === 'zugdominant', String(schief.quote));
ok('Warnung nennt die Schulter', schief.text.includes('Schulter'));
const alt = zugDruck([{ at: '2020-01-01T00:00:00Z', items: [satz('pullup_vol', 9)] }]);
ok('Alte Einträge fallen aus dem Fenster', alt === null);

/* ---------- 14. Empfehlung für Zyklus 2 ---------- */
section('14. Empfehlung für Zyklus 2');
ok('Unter 140 % → Fingerkraft', naechsterZyklus({ hangPct: 121 }).fokus === 'finger');
ok('Dazwischen → gemischt', naechsterZyklus({ hangPct: 148 }).fokus === 'gemischt');
ok('Ab 158 % → Technik', naechsterZyklus({ hangPct: 159 }).fokus === 'technik');
ok('Ohne Messwert wird nichts behauptet', naechsterZyklus({ hangPct: null }).fokus === 'messen');

/* ---------- 15. Wiedereinstieg nach Verletzung ---------- */
section('15. Wiedereinstieg nach Verletzung');
let r = reha.starten();
ok('Start auf Stufe 1', r.aktiv && r.stufe === 1 && r.schmerzfrei === 0);

const fingerFn = id => ['maxhang_20', 'repeaters_20', 'nohang'].includes(id);
const proben = [
  { ex: 'maxhang_20', type: 'hold', sets: 5, hold: 10, rest: 180, load: 15 },
  { ex: 'dips', type: 'reps', sets: 4, reps: 8, rest: 120 }
];
const begrenzt = reha.begrenzen(proben, r, fingerFn);
ok('Stufe 1 deckelt auf 30 % der Last', begrenzt.items[0].load === 4.5, String(begrenzt.items[0].load));
ok('Stufe 1 kürzt die Haltezeit', begrenzt.items[0].hold === 8, String(begrenzt.items[0].hold));
ok('Stufe 1 sperrt die Steigerung', begrenzt.items[0].keineSteigerung === true);
ok('Stufe 1 verlangt offenen Griff', begrenzt.items[0].rehabGriff === 'offen');
ok('Oberkörper bleibt unberührt', begrenzt.items[1].reps === 8 && !begrenzt.items[1].keineSteigerung);

for (let i = 0; i < reha.EINHEITEN_PRO_STUFE; i++) r = reha.nachEinheit(r, 'frei').zustand;
ok('Nach drei schmerzfreien Einheiten Stufe 2', r.stufe === 2, 'Stufe ' + r.stufe);

const nachZiehen = reha.nachEinheit({ ...r, schmerzfrei: 2 }, 'ziehen');
ok('Ziehen setzt den Zähler zurück', nachZiehen.zustand.schmerzfrei === 0 && nachZiehen.zustand.stufe === 2);

const nachSchmerz = reha.nachEinheit(r, 'schmerz');
ok('Schmerz führt eine Stufe zurück', nachSchmerz.zustand.stufe === 1);
ok('Rückstufung wird erklärt', nachSchmerz.meldung.includes('kein Rückschritt'));

let ende = { aktiv: true, stufe: reha.STUFEN.length, schmerzfrei: reha.EINHEITEN_PRO_STUFE - 1, seit: jetzt };
const fertig = reha.nachEinheit(ende, 'frei');
ok('Letzte Stufe beendet das Protokoll', fertig.fertig === true && fertig.zustand.aktiv === false);
ok('Ohne aktives Protokoll passiert nichts',
   reha.begrenzen(proben, reha.LEER, fingerFn).items[0].load === 15);



/* ---------- 16. Boulder-Protokoll ---------- */
import { GRADE, ERGEBNIS, istBesser, bestenGrad, verteilung, entwicklung,
         abstandZumZiel, felstage, neuerEintrag, ZIELGRAD } from './js/core/climbing.js';

section('16. Boulder-Protokoll');
const tagVor = n => new Date(Date.now() - n * 86400000).toISOString();
const b = (grad, ergebnis, vorTagen) => ({ at: tagVor(vorTagen), grad, ergebnis, versuche: 1, ort: '', notiz: '' });

ok('Skala ist aufsteigend sortiert', istBesser('7c', '7a') && istBesser('7a', '6c') && !istBesser('6a', '7a'));
ok('Zielgrad ist 7c', ZIELGRAD === '7c');

const eintraege = [
  b('7a', 'send', 5), b('6c+', 'flash', 10), b('7a+', 'send', 20),
  b('7b', 'projekt', 15),            // zählt nicht
  b('7c', 'versuch', 3),             // zählt nicht
  b('6c', 'send', 200)               // außerhalb des Fensters
];

ok('Bester gezählter Grad in 90 Tagen ist 7a+', bestenGrad(eintraege, 90) === '7a+', String(bestenGrad(eintraege, 90)));
ok('Projekte zählen nicht als Begehung', bestenGrad([b('8a', 'projekt', 1)], 90) === null);
ok('Versuche zählen nicht als Begehung', bestenGrad([b('8a', 'versuch', 1)], 90) === null);
ok('Flash zählt als Begehung', bestenGrad([b('7b', 'flash', 1)], 90) === '7b');
ok('Alte Begehungen fallen aus dem Fenster', bestenGrad([b('8a', 'send', 200)], 90) === null);

const v = verteilung(eintraege, 90);
ok('Verteilung enthält nur gezählte Grade', v.length === 3, JSON.stringify(v.map(x => x.grad)));
ok('Verteilung ist nach Schwierigkeit sortiert',
   v.map(x => GRADE.indexOf(x.grad)).every((n, i, a) => i === 0 || a[i - 1] < n));

const abst = abstandZumZiel(eintraege);
ok('Abstand zum Ziel wird berechnet', abst.best === '7a+' && abst.diff === GRADE.indexOf('7c') - GRADE.indexOf('7a+'),
   JSON.stringify(abst));

ok('Felstage zählen Kalendertage, nicht Einträge',
   felstage([b('7a', 'send', 1), b('6c', 'send', 1), b('7a', 'send', 3)], 28) === 2);

const hoch = entwicklung([b('7a', 'send', 10), b('6b', 'send', 100)]);
ok('Steigerung wird erkannt', hoch.richtung === 'hoch', hoch.richtung);
const gleich = entwicklung([b('7a', 'send', 10), b('7a', 'send', 100)]);
ok('Stagnation wird erkannt', gleich.richtung === 'gleich');
ok('Stagnation verweist auf Technik', gleich.text.includes('Technik'));
ok('Ohne Vorquartal kein Vergleich', entwicklung([b('7a', 'send', 10)]).richtung === 'neu');
ok('Ohne Daten keine Aussage', entwicklung([]).richtung === 'keine');

const e = neuerEintrag({ grad: '7a', ergebnis: 'flash', versuche: 0, ort: ' Gais ', notiz: 'x' });
ok('Neuer Eintrag bekommt Zeitstempel', typeof e.at === 'string' && e.at.includes('T'));
ok('Versuche mindestens eins', e.versuche === 1);
ok('Ort wird getrimmt', e.ort === 'Gais');
let warf = false;
try { neuerEintrag({ grad: '9z', ergebnis: 'send' }); } catch { warf = true; }
ok('Unbekannter Grad wird abgelehnt', warf);
warf = false;
try { neuerEintrag({ grad: '7a', ergebnis: 'quatsch' }); } catch { warf = true; }
ok('Unbekanntes Ergebnis wird abgelehnt', warf);


/* ---------- 17. SZ-Langhantel ---------- */
section('17. SZ-Langhantel');
const SZ = ['sz_curl', 'sz_skull', 'sz_press', 'sz_row', 'sz_reverse_curl'];
SZ.forEach(id => {
  ok('Übung vorhanden: ' + id, !!EXERCISES[id]);
  ok(id + ' steigert über Last', EXERCISES[id].progress.mode === 'load');
  ok(id + ' nennt Stangengewicht im Text oder hat sinnvolle Untergrenze',
     EXERCISES[id].progress.min >= 10);
});

// Verfügbar sind rund 50 kg: SZ-Stange (bis 30 kg) plus 20 kg Kurzhantelscheiben.
const VERFUEGBAR = 50;
const szImPlan = [];
WEEKS.forEach(w => w.sessions.forEach(s2 => s2.items.forEach(i => {
  if (SZ.includes(i.ex)) szImPlan.push({ w: w.n, ex: i.ex, load: i.load });
})));
ok('SZ-Übungen kommen im Plan vor', szImPlan.length > 0, szImPlan.length + ' Einträge');
ok('Keine Planvorgabe über dem verfügbaren Gewicht',
   szImPlan.every(x => x.load <= VERFUEGBAR),
   JSON.stringify(szImPlan.filter(x => x.load > VERFUEGBAR)));
ok('Jede SZ-Vorgabe hat eine Last', szImPlan.every(x => typeof x.load === 'number' && x.load > 0));

// Obergrenzen dürfen das Gerät nicht überschreiten
SZ.forEach(id => ok(id + ' Obergrenze passt zum Equipment',
  EXERCISES[id].progress.max <= 60));

// Schulterdrücken muss über die vier Wochen von Block 2 steigen
const pressLasten = [6, 7, 8, 9].map(n =>
  WEEKS[n - 1].sessions.find(s2 => s2.id === 'push').items.find(i => i.ex === 'sz_press')?.load);
ok('Schulterdrücken steigt über Block 2',
   pressLasten.every((v, i) => i === 0 || v >= pressLasten[i - 1]) &&
   pressLasten[3] > pressLasten[0], JSON.stringify(pressLasten));

// Die alten Kurzhantel-Platzhalter dürfen nicht mehr im Plan stehen
const ALT = ['db_press', 'hammer_curl', 'db_curl', 'tri_ext', 'wrist_curl', 'row_db'];
const resteAlt = [];
WEEKS.forEach(w => w.sessions.forEach(s2 => s2.items.forEach(i => {
  if (ALT.includes(i.ex)) resteAlt.push('W' + w.n + ' ' + i.ex);
})));
ok('Keine Kurzhantel-Platzhalter mehr im Plan', resteAlt.length === 0, resteAlt.join(', '));

// Keine Übung darf zweimal in derselben Einheit stehen
const doppeltSz = [];
WEEKS.forEach(w => w.sessions.forEach(s2 => {
  const z = {};
  s2.items.forEach(i => { z[i.ex] = (z[i.ex] || 0) + 1; });
  Object.entries(z).filter(([, n]) => n > 1).forEach(([k]) => doppeltSz.push(`W${w.n} ${s2.id} ${k}`));
}));
ok('Keine Übung doppelt in einer Einheit', doppeltSz.length === 0, doppeltSz.join(', '));

// Muskelabdeckung muss trotz Austausch erhalten bleiben
['pull', 'push', 'prehab'].forEach(g => {
  const gedeckt = WEEKS.every(w => {
    const gr = new Set();
    w.sessions.forEach(s2 => s2.items.forEach(i => {
      const ex = getExercise(i.ex); if (ex) gr.add(ex.group);
    }));
    return gr.has(g);
  });
  ok('Jede Woche deckt ' + g + ' weiterhin ab', gedeckt);
});


/* ---------- 18. Scheibensatz und Belegung ---------- */
import { VORRAT, SCHEIBEN_GESAMT, erreichbar, belegung, hinweis } from './js/core/plates.js';

section('18. Scheibensatz und Belegung');
ok('Vorrat ergibt 42 kg', SCHEIBEN_GESAMT === 42, String(SCHEIBEN_GESAMT));
ok('Alle Scheibenzahlen sind gerade, also paarweise beladbar',
   VORRAT.every(p2 => p2.anzahl % 2 === 0));

const stufen = erreichbar(8);
ok('Kleinste Stufe über der Stange ist 1 kg', stufen[1] - stufen[0] === 1, String(stufen[1] - stufen[0]));
ok('Maximal rund 50 kg erreichbar', Math.max(...stufen) === 50, String(Math.max(...stufen)));

const b30 = belegung(30, 8);
ok('30 kg exakt treffbar', b30.abweichung === 0 && b30.erreicht === 30, JSON.stringify(b30));
ok('30 kg braucht 2×5 und 2×0,5 je Seite', b30.text === '2×5 + 2×0,5 je Seite', b30.text);
ok('Belegung verbraucht nie mehr als vorhanden',
   [15, 20, 25, 30, 40, 50].every(z => belegung(z, 8).verbraucht <= SCHEIBEN_GESAMT));
ok('Zu leichte Ziele unter Stangengewicht geben nichts zurück', belegung(5, 8) === null);
ok('Nicht treffbare Last wird nach unten gerundet, nie nach oben',
   [11.3, 17.7, 23.1, 44.9].every(z => belegung(z, 8).abweichung <= 0));
ok('Hinweistext nennt die Abweichung',
   (hinweis(23.1, 8) || '').includes('statt'), hinweis(23.1, 8));

// Andere Stangengewichte verschieben die Stufen mit
ok('Leichtere Stange verschiebt die Stufen', erreichbar(7)[0] === 7);
ok('Schwerere Stange ebenso', Math.max(...erreichbar(10)) === 52);

// Jede Langhantel-Vorgabe im Plan muss ladbar sein
const nichtLadbar = [];
WEEKS.forEach(w => w.sessions.forEach(s2 => s2.items.forEach(i => {
  if (!i.ex.startsWith('sz_') || !i.load) return;
  const bel = belegung(i.load, 8);
  if (!bel || bel.abweichung !== 0) nichtLadbar.push(`W${w.n} ${i.ex} ${i.load}`);
})));
ok('Jede Langhantel-Vorgabe ist exakt ladbar', nichtLadbar.length === 0, nichtLadbar.join(', '));

// Schrittweiten passen zur Muskelgröße
ok('Kleine Muskelgruppen steigern in 1-kg-Schritten',
   ['sz_curl', 'sz_skull', 'sz_reverse_curl'].every(id => EXERCISES[id].progress.step === 1));
ok('Große Muskelgruppen in 2,5-kg-Schritten',
   ['sz_press', 'sz_row'].every(id => EXERCISES[id].progress.step === 2.5));
ok('Keine Obergrenze über dem Machbaren',
   ['sz_curl', 'sz_skull', 'sz_press', 'sz_row', 'sz_reverse_curl']
     .every(id => EXERCISES[id].progress.max <= 50));

// Ein Schritt muss im ACSM-Korridor von 2 bis 10 Prozent liegen
const korridor = [];
[['sz_curl', 20], ['sz_skull', 15], ['sz_reverse_curl', 12.5], ['sz_press', 25], ['sz_row', 27.5]]
  .forEach(([id, start]) => {
    const pct = EXERCISES[id].progress.step / start * 100;
    if (pct < 2 || pct > 10) korridor.push(`${id}: ${pct.toFixed(1)} %`);
  });
ok('Jeder Steigerungsschritt liegt zwischen 2 und 10 Prozent', korridor.length === 0, korridor.join(', '));


/* ---------- 19. Liegestütz-Progression ---------- */
section('19. Liegestütz-Progression');
ok('Liegestütz mit Weste existiert und steigert über Last',
   !!EXERCISES.pushup_weighted && EXERCISES.pushup_weighted.progress.mode === 'load');
ok('Westenlast bleibt innerhalb der 20-kg-Weste', EXERCISES.pushup_weighted.progress.max <= 20);

const pushVariante = w => {
  const s2 = WEEKS[w - 1].sessions.find(x => x.id === 'push');
  return s2 ? s2.items.filter(i => ['archer_pushup', 'pushup_weighted'].includes(i.ex)) : [];
};

// Block 1 darf keinen Archer mehr enthalten
ok('Block 1 ohne Archer',
   [1, 2, 3, 4].every(w => pushVariante(w).every(i => i.ex === 'pushup_weighted')));
ok('Block 1 steigert über die Weste',
   [1, 2, 3].map(w => pushVariante(w)[0].load).every((v, i, a) => i === 0 || v > a[i - 1]),
   JSON.stringify([1, 2, 3].map(w => pushVariante(w)[0].load)));

// Archer erst ab Block 2 und mit moderater Wiederholungszahl
ok('Archer erscheint erst in Block 2',
   [6, 7, 8, 9].some(w => pushVariante(w).some(i => i.ex === 'archer_pushup')));
const archerWdh = [6, 7, 8, 9].flatMap(w => pushVariante(w).filter(i => i.ex === 'archer_pushup').map(i => i.reps));
ok('Archer nie über 8 Wiederholungen je Seite', archerWdh.every(r => r <= 8), JSON.stringify(archerWdh));
ok('Archer startet bei höchstens 6', Math.min(...archerWdh) <= 6);
ok('Archer steigt innerhalb von Block 2',
   archerWdh[archerWdh.length - 1] > archerWdh[0], JSON.stringify(archerWdh));

// Druckvolumen bleibt in jeder Trainingswoche erhalten
ok('Jede Trainingswoche hat Liegestützarbeit',
   [1,2,3,4,6,7,8,9,11,12,13].every(w => pushVariante(w).length > 0));


/* ---------- 20. Zwischenspeicherung der laufenden Einheit ---------- */
import { createWorkout } from './js/core/workout.js';
import { loadActive, clearActive, resetAll, exportAll } from './js/core/storage.js';

section('20. Zwischenspeicherung der laufenden Einheit');
resetAll();

const testWoche = WEEKS[0];
const testSession = testWoche.sessions.find(s2 => s2.id === 'pull');
let wo = createWorkout(testWoche, testSession, { form: 'normal', finger: 'frei' });

ok('Einheit wird sofort gesichert', loadActive() !== null);
ok('Gesicherter Zustand kennt Woche und Einheit',
   loadActive().week === 1 && loadActive().sessionId === 'pull');

wo.recordSet(3, 'ok');
ok('Nach dem ersten Satz ist er gesichert',
   loadActive().results[0].length === 1, JSON.stringify(loadActive().results[0]));

wo.recordSet(3, 'ok');
ok('Weitere Sätze werden mitgesichert', loadActive().results[0].length === 2);
ok('Satzzähler stimmt', wo.erfassteSaetze() === 2, String(wo.erfassteSaetze()));
ok('Daten vorhanden wird erkannt', wo.hatDaten() === true);

wo.undoSet();
ok('Zurücknehmen wird gesichert', loadActive().results[0].length === 1);

wo.nextExercise();
ok('Übungswechsel wird gesichert', loadActive().index === 1);

// Wiederaufnahme aus dem gesicherten Zustand
const zustand = loadActive();
const wieder = createWorkout(testWoche, testSession, zustand.readiness, zustand);
ok('Wiederaufnahme setzt an derselben Übung an', wieder.state.index === 1);
ok('Wiederaufnahme behält die erfassten Sätze', wieder.erfassteSaetze() === 1);
ok('Wiederaufnahme behält die Vorgaben',
   wieder.state.items.length === zustand.items.length);

// Speichern räumt auf
wieder.recordSet(3, 'ok');
wieder.finish();
ok('Nach dem Speichern ist nichts mehr offen', loadActive() === null);

// Verwerfen räumt ebenfalls auf
const wo2 = createWorkout(testWoche, testSession, { form: 'normal', finger: 'frei' });
wo2.recordSet(3, 'ok');
ok('Neue Einheit ist wieder gesichert', loadActive() !== null);
wo2.verwerfen();
ok('Verwerfen räumt den Zwischenstand ab', loadActive() === null);

// Eine leere Einheit meldet keine Daten
const wo3 = createWorkout(testWoche, testSession, { form: 'normal', finger: 'frei' });
ok('Ohne erfasste Sätze keine Daten', wo3.hatDaten() === false && wo3.erfassteSaetze() === 0);
clearActive();
resetAll();


/* ---------- 21. Wochenaufteilung bei wenigen Fels-Tagen ---------- */
import { hartePaare, anordnungsHinweis } from './js/core/schedule.js';

section('21. Wochenaufteilung');

const hartTage = lay => lay.filter(s2 => s2 && ['strength', 'finger', 'climb', 'test'].includes(s2.kind)).length;

// Ein Fels-Tag: vier harte Tage in sieben. Mindestens ein Paar ist
// rechnerisch unvermeidbar, aber genau eines muss reichen.
[0, 1, 2, 3, 4, 5, 6].forEach(tag => {
  const lay = scheduleWeek(WEEKS[0], [tag]);
  const paare = hartePaare(lay);
  ok('Ein Fels-Tag (' + DAYS[tag] + '): genau ein hartes Paar',
     paare.length === 1, JSON.stringify(paare.map(p => p.a + '+' + p.b)));
  const istPullPush = paare.every(p =>
    (p.a === 'pull' && p.b === 'push') || (p.a === 'push' && p.b === 'pull'));
  ok('Ein Fels-Tag (' + DAYS[tag] + '): das Paar ist Pull und Push', istPullPush,
     JSON.stringify(paare.map(p => p.a + '+' + p.b)));
});

// Nie zwei Fingertage hintereinander, egal wie die Fels-Tage liegen
const fingerDoppel = [];
[[0], [1], [2], [3], [4], [5], [6], [1, 5], [3, 6], [0, 4], [2, 6], [1, 4]].forEach(bd => {
  WEEKS.forEach(w => {
    const lay = scheduleWeek(w, bd);
    for (let i = 0; i < 7; i++) {
      const a = lay[i], b = lay[(i + 1) % 7];
      const fin = x => x && ['finger', 'climb', 'test'].includes(x.kind);
      if (fin(a) && fin(b)) fingerDoppel.push(`W${w.n} ${bd} ${DAYS[i]}`);
    }
  });
});
ok('Nie zwei Fingertage hintereinander', fingerDoppel.length === 0, fingerDoppel.slice(0, 3).join(', '));

// Zugtraining nicht direkt neben Board- oder Fels-Tagen
const zugNebenFinger = [];
[[0], [2], [5], [1, 5]].forEach(bd => {
  WEEKS.filter(w => !w.deload).forEach(w => {
    const lay = scheduleWeek(w, bd);
    for (let i = 0; i < 7; i++) {
      const a = lay[i], b = lay[(i + 1) % 7];
      const pull = x => x && x.kind === 'strength' && x.id === 'pull';
      const fing = x => x && x.kind === 'finger';
      if ((pull(a) && fing(b)) || (fing(a) && pull(b))) zugNebenFinger.push(`W${w.n} ${bd} ${DAYS[i]}`);
    }
  });
});
ok('Zugtraining liegt nie direkt neben dem Hangboard', zugNebenFinger.length === 0,
   zugNebenFinger.slice(0, 3).join(', '));

// Der Hinweis erklärt die Lage, statt sie nur zu behaupten
const laySa = scheduleWeek(WEEKS[0], [5]);
const hinw = anordnungsHinweis(laySa, [5]);
ok('Hinweis erscheint bei einem Fels-Tag', !!hinw);
ok('Hinweis nennt Pull und Push', (hinw || '').includes('Pull und Push'));
ok('Hinweis erklärt die Unvermeidbarkeit', (hinw || '').includes('nicht vermeiden'));
ok('Hinweis nennt die Zahl der harten Tage',
   (hinw || '').includes(String(hartTage(laySa))), hinw);

ok('Ohne hartes Paar kein Hinweis',
   anordnungsHinweis([null, null, null, null, null, null, null], [5]) === null);


/* ---------- 22. Woche ohne Fels-Tag (Winter) ---------- */
section('22. Woche ohne Fels-Tag');

WEEKS.forEach(w => {
  const lay = scheduleWeek(w, []);
  const paare = hartePaare(lay);
  const belegt = lay.filter(Boolean).length;
  const klettern = lay.filter(s2 => s2 && s2.kind === 'climb').length;

  ok('W' + w.n + ': keine Kletter-Einheit eingeplant', klettern === 0);
  ok('W' + w.n + ': fünf Einheiten, zwei Ruhetage', belegt === 5, String(belegt));
  ok('W' + w.n + ': keine zwei harten Tage hintereinander',
     paare.length === 0, JSON.stringify(paare.map(p => p.a + '+' + p.b)));
});

// Keine Einheit darf dabei verloren gehen ausser den Kletter-Tagen
const ohneFels = scheduleWeek(WEEKS[0], []);
const ids = ohneFels.filter(Boolean).map(s2 => s2.id).sort();
ok('Pull, Push, Board und beide Mobility sind enthalten',
   JSON.stringify(ids) === JSON.stringify(['board', 'mob1', 'mob2', 'pull', 'push']),
   JSON.stringify(ids));

// Das Gegenstueck: mit Fels-Tag bleibt genau ein Paar, und zwar Pull+Push
const mitFels = scheduleWeek(WEEKS[0], [5]);
ok('Mit einem Fels-Tag genau ein Paar', hartePaare(mitFels).length === 1);

// Die Gewichtung muss Trennen ueber Zusammenlegen stellen
ok('Ohne Fels wird getrennt, obwohl Pull+Push der beste Nachbar waere',
   hartePaare(scheduleWeek(WEEKS[0], [])).length === 0);

// Auch in Deload-Wochen
ok('Deload-Woche ohne Fels bleibt getrennt',
   hartePaare(scheduleWeek(WEEKS[4], [])).length === 0);


/* ---------- 23. Beispielvideos ---------- */
import { kennungAus, merken, fuer, entfernen, anzahl, bildUrl, playerUrl } from './js/core/videos.js';

section('23. Beispielvideos');
resetAll();

ok('watch?v= wird erkannt',
   kennungAus('https://www.youtube.com/watch?v=dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
ok('Zusatzparameter stören nicht',
   kennungAus('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s') === 'dQw4w9WgXcQ');
ok('youtu.be wird erkannt',
   kennungAus('https://youtu.be/dQw4w9WgXcQ?si=abc') === 'dQw4w9WgXcQ');
ok('Shorts werden erkannt',
   kennungAus('https://www.youtube.com/shorts/dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
ok('Einbettungsadresse wird erkannt',
   kennungAus('https://www.youtube.com/embed/dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
ok('Blanke Kennung wird übernommen', kennungAus('dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
ok('Leere Eingabe ergibt nichts', kennungAus('') === null && kennungAus(null) === null);
ok('Fremde Adresse ergibt nichts', kennungAus('https://vimeo.com/12345') === null);
ok('Zu kurze Kennung wird abgelehnt', kennungAus('abc') === null);

ok('Noch kein Video hinterlegt', fuer('dips') === null && anzahl() === 0);
merken('dips', 'https://youtu.be/dQw4w9WgXcQ');
ok('Video wird hinterlegt', fuer('dips') === 'dQw4w9WgXcQ');
ok('Zähler stimmt', anzahl() === 1);
ok('Andere Übungen bleiben leer', fuer('pullup_vol') === null);

let warfFehler = false;
try { merken('pullup_vol', 'kein link'); } catch { warfFehler = true; }
ok('Unbrauchbare Eingabe wird abgelehnt', warfFehler);
ok('Nach dem Fehler ist nichts hinterlegt', fuer('pullup_vol') === null);

entfernen('dips');
ok('Entfernen wirkt', fuer('dips') === null && anzahl() === 0);

ok('Vorschaubild zeigt auf YouTube-Bildserver',
   bildUrl('dQw4w9WgXcQ') === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
ok('Player läuft ohne Cookies', playerUrl('dQw4w9WgXcQ').includes('youtube-nocookie.com'));
ok('Player spielt im Element, nicht im Vollbild',
   playerUrl('dQw4w9WgXcQ').includes('playsinline=1'));
ok('Keine Fremdvorschläge am Ende', playerUrl('dQw4w9WgXcQ').includes('rel=0'));

// Hinterlegte Videos müssen mitgesichert und mitsynchronisiert werden
merken('dips', 'dQw4w9WgXcQ');
const sicherung = JSON.parse(JSON.stringify(exportAll ? exportAll() : {}));
ok('Videos sind in der Sicherung enthalten',
   !!(sicherung.videos && sicherung.videos.dips), JSON.stringify(Object.keys(sicherung)));
resetAll();
ok('Zurücksetzen räumt auch die Videos ab', anzahl() === 0);


/* ---------- 24. Startseiten-Kennzahlen ---------- */
import { uebersicht, serie, proWoche, wochenfortschritt, tageSeitLetzter, FENSTER } from './js/core/stats.js';

section('24. Startseiten-Kennzahlen');

const TAG = 86400000;
const vorTagen = n => new Date(Date.now() - n * TAG).toISOString();
const logProbe = [
  { at: vorTagen(0),  week: 1, items: [{ ex: 'maxhang_20', sets: [{}, {}, {}] },
                                       { ex: 'pullup_vol', sets: [{}, {}] }] },
  { at: vorTagen(3),  week: 1, items: [{ ex: 'dips', sets: [{}, {}] }] },
  { at: vorTagen(20), week: 2, items: [{ ex: 'hollow', sets: [{}] }] }
];

{
  const u7 = uebersicht(logProbe, [], 7);
  ok('7-Tage-Fenster zählt nur die jüngsten Einheiten', u7.einheiten === 2, u7.einheiten);
  ok('Sätze werden über alle Übungen summiert', u7.saetze === 7, u7.saetze);

  const u28 = uebersicht(logProbe, [], 28);
  ok('28-Tage-Fenster nimmt die ältere Einheit mit', u28.einheiten === 3, u28.einheiten);

  const alles = uebersicht(logProbe, [], 0);
  ok('Fenster 0 bedeutet alles', alles.einheiten === 3, alles.einheiten);

  ok('Fingerarbeit landet in der Fingergruppe', u7.gruppen.finger === 3, u7.gruppen.finger);
  ok('Zugarbeit landet in der Zuggruppe', u7.gruppen.pull === 2, u7.gruppen.pull);
  ok('Druckarbeit landet in der Druckgruppe', u7.gruppen.push === 2, u7.gruppen.push);

  const leer = uebersicht([], [], 28);
  ok('Leeres Log ergibt Nullen, keinen Absturz',
     leer.einheiten === 0 && leer.saetze === 0 && leer.aktiveTage === 0);
  ok('Leeres Log hat keine letzte Aktivität', leer.letzte === null);

  // Zwei Einheiten am selben Tag sind ein Trainingstag
  const doppelterTag = [{ at: vorTagen(1), week: 1, items: [{ ex: 'dips', sets: [{}] }] },
                        { at: vorTagen(1), week: 1, items: [{ ex: 'dips', sets: [{}] }] }];
  ok('Zwei Einheiten an einem Tag zählen als ein Trainingstag',
     uebersicht(doppelterTag, [], 7).aktiveTage === 1);

  // Fels fliesst in aktive Tage ein, aber nicht in die Satzzahl
  const fels = [{ at: vorTagen(2), grad: '7a', ergebnis: 'send' }];
  const uf = uebersicht(doppelterTag, fels, 7);
  ok('Felstage zählen als aktive Tage', uf.aktiveTage === 2, uf.aktiveTage);
  ok('Felstage erhöhen die Satzzahl nicht', uf.saetze === 2, uf.saetze);
  ok('Felstage werden eigens gezählt', uf.felstage === 1, uf.felstage);
}

{
  ok('Pause seit der letzten Einheit in ganzen Tagen',
     tageSeitLetzter(logProbe, []) === 0, tageSeitLetzter(logProbe, []));
  ok('Ohne Daten gibt es keine Pausenangabe', tageSeitLetzter([], []) === null);

  // Serie: heute, gestern, vorgestern
  const kette = [0, 1, 2].map(n => ({ at: vorTagen(n), week: 1, items: [{ ex: 'dips', sets: [{}] }] }));
  ok('Drei Tage in Folge ergeben Serie 3', serie(kette, []) === 3, serie(kette, []));

  // Lücke bricht die Serie
  const lueckig = [0, 1, 4].map(n => ({ at: vorTagen(n), week: 1, items: [{ ex: 'dips', sets: [{}] }] }));
  ok('Eine Lücke beendet die Serie', serie(lueckig, []) === 2, serie(lueckig, []));

  // Ohne Training heute beginnt die Kette bei gestern
  const abGestern = [1, 2].map(n => ({ at: vorTagen(n), week: 1, items: [{ ex: 'dips', sets: [{}] }] }));
  ok('Ohne Training heute zählt die Kette ab gestern',
     serie(abGestern, []) === 2, serie(abGestern, []));
  ok('Ohne jede Aktivität ist die Serie null', serie([], []) === 0);
}

{
  const w = proWoche(logProbe, 8);
  ok('Wochen kommen aufsteigend', w[0].woche <= w[w.length - 1].woche);
  ok('Sätze je Woche werden summiert', w.find(x => x.woche === 1).saetze === 7);
  ok('Leeres Log ergibt keine Balken', proWoche([], 8).length === 0);
  ok('Nur die letzten n Wochen', proWoche(
    Array.from({ length: 20 }, (_, i) => ({ at: vorTagen(i), week: i + 1,
      items: [{ ex: 'dips', sets: [{}] }] })), 8).length === 8);
}

{
  const plan = [{ id: 'a' }, null, { id: 'b' }, { id: 'c' }, null, null, null];
  ok('Keine Einheit erledigt ergibt null',
     wochenfortschritt(plan, 1, {}).anteil === 0);
  const halb = wochenfortschritt(plan, 1, { '1.a': true, '1.b': true });
  ok('Zwei von drei erledigt', halb.erledigt === 2 && halb.geplant === 3);
  ok('Anteil stimmt', Math.abs(halb.anteil - 2 / 3) < 1e-9, halb.anteil);
  ok('Nur Ruhetage ergeben keinen Anteil statt einer Division durch null',
     wochenfortschritt([null, null], 1, {}).anteil === 0);
  ok('Erledigte Einheiten anderer Wochen zählen nicht',
     wochenfortschritt(plan, 2, { '1.a': true }).erledigt === 0);
}

ok('Drei Zeitfenster stehen zur Wahl', FENSTER.length === 3);
ok('Gesamt ist als 0 kodiert', FENSTER.some(f => f.id === 0));


/* ---------- 25. Spotify-Quelle ---------- */
import { quelleAus, merken as musikMerken, gespeichert, entfernen as musikWeg,
         playerUrl as musikUrl, hoehe } from './js/core/musik.js';

section('25. Spotify-Quelle');
resetAll();

const PID = '37i9dQZF1DXcBWIGoYBM5M';

ok('Playlist-Adresse wird erkannt', (() => {
  const q = quelleAus(`https://open.spotify.com/playlist/${PID}`);
  return q && q.typ === 'playlist' && q.id === PID;
})());
ok('Ländercode in der Adresse stört nicht', (() => {
  const q = quelleAus(`https://open.spotify.com/intl-de/album/${PID}?si=abc`);
  return q && q.typ === 'album' && q.id === PID;
})());
ok('Teilen-Parameter stören nicht',
   quelleAus(`https://open.spotify.com/track/${PID}?si=xy&utm_source=copy`)?.typ === 'track');
ok('URI-Form wird erkannt', quelleAus(`spotify:playlist:${PID}`)?.id === PID);
ok('Podcast wird erkannt', quelleAus(`spotify:show:${PID}`)?.typ === 'show');

ok('Leere Eingabe ergibt nichts', quelleAus('') === null && quelleAus(null) === null);
ok('Fremde Adresse ergibt nichts', quelleAus('https://music.apple.com/playlist/123') === null);
ok('Nicht einbettbare Seiten werden abgelehnt',
   quelleAus(`https://open.spotify.com/user/${PID}`) === null);
ok('Zu kurze Kennung wird abgelehnt', quelleAus('https://open.spotify.com/playlist/abc') === null);

ok('Noch nichts hinterlegt', gespeichert() === null);
musikMerken(`https://open.spotify.com/playlist/${PID}`);
ok('Quelle wird hinterlegt', gespeichert()?.id === PID);

let musikFehler = false;
try { musikMerken('irgendwas'); } catch { musikFehler = true; }
ok('Unbrauchbare Eingabe wird abgelehnt', musikFehler);
ok('Nach dem Fehler steht die alte Quelle noch', gespeichert()?.id === PID);

ok('Player zeigt auf die Einbettung',
   musikUrl({ typ: 'playlist', id: PID }) ===
   `https://open.spotify.com/embed/playlist/${PID}?utm_source=generator&theme=0`);
ok('Einzeltitel brauchen weniger Höhe als Listen',
   hoehe({ typ: 'track' }) < hoehe({ typ: 'playlist' }));

{
  const sicherung = exportAll();
  ok('Musik ist in der Sicherung enthalten', sicherung.musik?.id === PID);
}

musikWeg();
ok('Entfernen wirkt', gespeichert() === null);
resetAll();


/* ---------- 26. Geräteangaben ---------- */
section('26. Geräteangaben');

{
  const alle = Object.entries(EXERCISES).filter(([, e]) => e && e.name);
  const ohne = alle.filter(([, e]) => !e.geraet).map(([id]) => id);
  ok('Jede Übung nennt ihr Gerät', ohne.length === 0, ohne.join(', '));

  const leer = alle.filter(([, e]) => !String(e.geraet || '').trim()).map(([id]) => id);
  ok('Keine leere Geräteangabe', leer.length === 0, leer.join(', '));

  // Die Langhantelübungen müssen die Stange nennen, sonst steht in der
  // Pause die Scheibenbelegung ohne das Gerät dazu.
  const sz = alle.filter(([id]) => id.startsWith('sz_'));
  ok('SZ-Übungen nennen die Stange',
     sz.length > 0 && sz.every(([, e]) => e.geraet.includes('SZ')), sz.length);

  // Fingerübungen gehören ans Board, und die Leistengrösse gehört dazu.
  const board = ['repeaters_20', 'maxhang_20', 'maxhang_open'];
  ok('Leistenübungen nennen Board und Leiste',
     board.every(id => EXERCISES[id].geraet.includes('Beastmaker')
                    && /mm/.test(EXERCISES[id].geraet)));

  ok('Dips nennen den Barren', EXERCISES.dips.geraet.includes('Parallelbarren'));
  ok('Zusatzlast-Varianten nennen die Weste',
     EXERCISES.dips_weighted.geraet.includes('Weste')
     && EXERCISES.pullup_weighted.geraet.includes('Weste'));
  ok('Bandübungen nennen das Band', EXERCISES.band_row.geraet.includes('Türband'));
  ok('Felsklettern nennt den Fels', EXERCISES.boulder_rock.geraet.includes('Fels'));

  // Keine Angabe soll so lang werden, dass sie die Pausenanzeige sprengt.
  const lang = alle.filter(([, e]) => e.geraet.length > 32).map(([id]) => id);
  ok('Geräteangaben bleiben kurz', lang.length === 0, lang.join(', '));
}


/* ---------- 27. Spotify-Anmeldung ---------- */
import * as spAuth from './js/core/spotifyAuth.js';

section('27. Spotify-Anmeldung');
resetAll();

// Browser-Umgebung, die spotifyAuth braucht
globalThis.window = globalThis.window || { location: { href: 'https://beispiel.test/trainingsplan/?x=1#y' }, history: { replaceState() {} } };

ok('Ohne Verbindung meldet die App das auch', spAuth.istVerbunden() === false);
ok('Eine Client-ID ist ab Werk hinterlegt',
   /^[0-9a-f]{32}$/.test(spAuth.clientId()), spAuth.clientId());
const WERK = spAuth.clientId();

spAuth.setzeClientId('  abc123  ');
ok('Eigene Client-ID überschreibt die Vorgabe', spAuth.clientId() === 'abc123');
spAuth.setzeClientId('');
ok('Leeres Feld fällt auf die Vorgabe zurück', spAuth.clientId() === WERK);
spAuth.setzeClientId('abc123');

ok('Weiterleitungsadresse ohne Abfrage und Anker',
   spAuth.redirectUri() === 'https://beispiel.test/trainingsplan/',
   spAuth.redirectUri());

{
  const k = spAuth.redirectKandidaten();
  ok('Zwei Weiterleitungsadressen: Ordner und Datei', k.length === 2, k.join(' '));
  ok('Die erste endet auf einen Schrägstrich', k[0].endsWith('/'), k[0]);
  ok('Die zweite nennt index.html genau einmal',
     k[1].endsWith('/index.html') && k[1].split('index.html').length === 2, k[1]);
}

// Auch beim Aufruf mit Dateinamen darf nichts doppelt angehängt werden
{
  const vorher = globalThis.window.location.href;
  globalThis.window.location.href = 'https://beispiel.test/trainingsplan/index.html';
  const k = spAuth.redirectKandidaten();
  ok('Aufruf mit Dateinamen ergibt dieselben zwei Adressen',
     k[0] === 'https://beispiel.test/trainingsplan/'
     && k[1] === 'https://beispiel.test/trainingsplan/index.html', k.join(' '));
  globalThis.window.location.href = vorher;
}

ok('Nur die drei nötigen Rechte werden verlangt',
   spAuth.SCOPES.split(' ').length === 3, spAuth.SCOPES);
ok('Leserecht für den Wiedergabezustand ist dabei',
   spAuth.SCOPES.includes('user-read-playback-state'));
ok('Steuerrecht ist dabei', spAuth.SCOPES.includes('user-modify-playback-state'));
// Alles, was weiter ginge als Steuern, bleibt draussen — die App soll
// keine Playlists ändern und keine Bibliothek lesen duerfen.
ok('Keine Schreibrechte auf Playlists', !spAuth.SCOPES.includes('playlist-modify'));
ok('Kein Zugriff auf die Bibliothek', !spAuth.SCOPES.includes('user-library'));
ok('Keine persönlichen Daten', !spAuth.SCOPES.includes('user-read-email')
                             && !spAuth.SCOPES.includes('user-read-private'));

// Zugangsdaten duerfen nicht in Sicherung und Geraeteabgleich wandern
{
  const sicherung = exportAll();
  const schluessel = Object.keys(sicherung).join(' ');
  ok('Client-ID ist nicht in der Sicherung', !schluessel.includes('spotifyClient'), schluessel);
  ok('Token ist nicht in der Sicherung', !schluessel.includes('spotifyToken'), schluessel);
  ok('Die Sicherung enthält keinen Spotify-Eintrag',
     !JSON.stringify(sicherung).includes('abc123'));
}

// Abgelaufener Auffrischungs-Token: Spotify begrenzt dessen Lebensdauer
// (laut App-Einstellungen 180 Tage). Danach muss die App die toten Daten
// wegwerfen statt endlos denselben Fehler zu melden.
{
  const echtesFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false, status: 400,
    json: async () => ({ error: 'invalid_grant', error_description: 'Refresh token revoked' })
  });
  // Abgelaufenes Zugriffs-Token erzwingt das Auffrischen
  const { write } = await import('./js/core/storage.js');
  write('spotifyToken', { access: 'alt', refresh: 'tot', laeuftAb: Date.now() - 1000 });
  ok('Vor dem Versuch gilt die Verbindung als bestehend', spAuth.istVerbunden() === true);

  let meldung = '';
  try { await spAuth.token(); } catch (e) { meldung = e.message; }
  ok('Abgelaufene Verbindung meldet sich in Klartext',
     /abgelaufen/i.test(meldung), meldung);
  ok('Tote Zugangsdaten werden verworfen', spAuth.istVerbunden() === false);
  globalThis.fetch = echtesFetch;
}

spAuth.abmelden();
ok('Abmelden hinterlässt keine Verbindung', spAuth.istVerbunden() === false);
ok('Die Client-ID überlebt das Abmelden', spAuth.clientId() === 'abc123');

resetAll();
ok('Zurücksetzen stellt die Werks-Client-ID wieder her', spAuth.clientId() === WERK);


/* ---------- 28. Kurzhanteln am gemeinsamen Scheibensatz ---------- */
import { belegungKurzhantel, maxKurzhantel, hinweisKurzhantel,
         SCHEIBEN_GESAMT as GESAMT } from './js/core/plates.js';

section('28. Kurzhanteln am gemeinsamen Scheibensatz');

{
  const GRIFF = 2;

  // Ein Paar hat vier Enden, eine einzelne Hantel zwei. Jede Groesse
  // muss sich auf alle Enden gleich verteilen lassen.
  const paar = maxKurzhantel(GRIFF, true);
  const einzeln = maxKurzhantel(GRIFF, false);
  ok('Einzeln geht mehr als im Paar', einzeln > paar, `${einzeln} vs ${paar}`);
  ok('Einzelne Hantel schöpft den Vorrat aus',
     einzeln === Math.round((GRIFF + GESAMT) * 100) / 100, einzeln);
  ok('Als Paar bleiben Scheiben liegen', paar < GRIFF + GESAMT / 2 + 1, paar);

  // Keine Belegung darf mehr Scheiben verlangen, als es gibt
  for (const ziel of [5, 8, 12, 16, 20, 20.5, 30, 44]) {
    for (const istPaar of [true, false]) {
      const b = belegungKurzhantel(ziel, GRIFF, istPaar);
      if (!b) continue;
      ok(`${ziel} kg ${istPaar ? 'Paar' : 'einzeln'}: Vorrat reicht`,
         b.verbraucht <= GESAMT + 1e-9, `${b.verbraucht} von ${GESAMT}`);
      ok(`${ziel} kg ${istPaar ? 'Paar' : 'einzeln'}: wird nie überschritten`,
         b.erreicht <= ziel + 1e-9, `${b.erreicht} > ${ziel}`);
    }
  }

  // Jede Groesse nur so oft, wie sie sich auf die Enden verteilen laesst
  {
    const b = belegungKurzhantel(44, GRIFF, false);
    const zuviel = b.proEnde.filter(g => {
      const vorhanden = VORRAT.find(v => v.kg === g.kg).anzahl;
      return g.anzahl * 2 > vorhanden;
    });
    ok('Einzelhantel nutzt keine Scheibe doppelt', zuviel.length === 0);

    const p4 = belegungKurzhantel(20.5, GRIFF, true);
    const zuviel4 = p4.proEnde.filter(g => {
      const vorhanden = VORRAT.find(v => v.kg === g.kg).anzahl;
      return g.anzahl * 4 > vorhanden;
    });
    ok('Paar nutzt keine Scheibe doppelt', zuviel4.length === 0);
  }

  ok('Unter dem Griffgewicht gibt es keine Belegung',
     belegungKurzhantel(1, GRIFF, true) === null);
  ok('Der Hinweis nennt die Enden, nicht die Seiten',
     hinweisKurzhantel(12, GRIFF, true).includes('je Ende'));
  ok('Der Hinweis sagt beim Paar, dass beide gleich sind',
     hinweisKurzhantel(12, GRIFF, true).includes('beide'));
  ok('Einzeln steht dieser Zusatz nicht',
     !hinweisKurzhantel(12, GRIFF, false).includes('beide'));

  // Schwereres Griffgewicht verschiebt alles mit
  ok('Schwererer Griff hebt die Höchstlast',
     maxKurzhantel(3, true) === maxKurzhantel(2, true) + 1);
}

// Jede Kurzhantelübung muss sagen, ob sie paarweise gebraucht wird,
// sonst kann die App die Scheiben nicht richtig aufteilen.
{
  const kurz = Object.entries(EXERCISES)
    .filter(([, e]) => e && e.geraet && /Kurzhantel/.test(e.geraet));
  ok('Es gibt Kurzhantelübungen', kurz.length > 0, kurz.length);
  const ohne = kurz.filter(([, e]) => typeof e.paar !== 'boolean').map(([id]) => id);
  ok('Jede nennt, ob Paar oder einzeln', ohne.length === 0, ohne.join(', '));

  const mehrzahl = kurz.filter(([, e]) => e.geraet.endsWith('Kurzhanteln'));
  ok('Die Mehrzahl im Gerätenamen bedeutet auch ein Paar',
     mehrzahl.every(([, e]) => e.paar === true),
     mehrzahl.filter(([, e]) => !e.paar).map(([id]) => id).join(', '));

  // Lastgrenzen duerfen nicht ueber dem liegen, was der Vorrat hergibt
  const zuHoch = kurz.filter(([, e]) =>
    e.progress?.mode === 'load' && e.progress.max > maxKurzhantel(2, e.paar));
  ok('Keine Vorgabe über dem, was die Scheiben hergeben',
     zuHoch.length === 0, zuHoch.map(([id]) => id).join(', '));
}

console.log(`\n${pass} Prüfungen bestanden, ${fail} fehlgeschlagen.`);
process.exit(fail ? 1 : 0);
