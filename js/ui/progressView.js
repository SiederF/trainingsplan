/**
 * progressView.js — Fortschritt und Einstellungen.
 */

import { el, clear, DAY_LABEL, num, statTile, abschnitt } from './dom.js';
import { icon } from './icons.js';
import { balken, latte } from './gauges.js';
import { maxKurzhantel } from '../core/plates.js';
import { einrichtung as spotifyEinrichtung } from './spotifyView.js';
import { getExercise, GROUPS } from '../data/exercises.js';
import { effectiveLevel, describeLevel, daysSince, weekAdvice } from '../core/progression.js';
import { isPersistent } from '../core/storage.js';
import { hangProzent, einordnung, kiloBis, zugDruck, naechsterZyklus, BENCHMARKS } from '../core/metrics.js';
import { STUFEN, EINHEITEN_PRO_STUFE, stufeVon } from '../core/rehab.js';
import { renderClimbStats } from './climbLogView.js';
import { bestenGrad, ZIELGRAD, gradIndex } from '../core/climbing.js';

export function renderProgress(root, ctx) {
  const { weeks, week, levels, log, completed, onRepeatWeek, onNextWeek } = ctx;
  clear(root);

  root.appendChild(el('div.pagehead', {},
    el('h2', { text: 'Fortschritt' }),
    el('p', { text: `Woche ${week.n} von ${weeks.length} · ${week.blockName.split(' — ')[0]}` })
  ));

  // ---- Kennzahlen ----
  const total = weeks.reduce((sum, w) => sum + w.sessions.length, 0);
  const doneAll = Object.keys(completed).length;
  const doneWeek = week.sessions.filter(s => completed[week.n + '.' + s.id]).length;
  const letzte = log.length ? daysSince(log[log.length - 1].at) : null;

  root.appendChild(el('div.stats', {},
    el('div.stat', {}, el('div.stat__val', { text: `${doneWeek}/${week.sessions.length}` }), el('div.stat__lab', { text: 'diese Woche' })),
    statTile(String(doneAll), 'Einheiten gesamt'),
    statTile(String(Math.round(doneAll / total * 100)) + '%', 'vom Zyklus'),
    statTile(letzte === null ? '—' : letzte === 0 ? 'heute' : letzte + 'd', 'letztes Training')
  ));

  // ---- Bouldern: das eigentliche Ziel zuerst ----
  renderClimbStats(root, {
    boulders: ctx.boulders || [],
    onNeu: ctx.onNeuerBoulder,
    onLoeschen: ctx.onBoulderLoeschen
  });

  // ---- Kraft-Gewichts-Verhältnis ----
  const kg = ctx.koerpergewicht;
  const last = ctx.hangLast;
  const pct = hangProzent(kg, last);
  const ein = einordnung(pct);

  if (pct == null) {
    root.appendChild(abschnitt('Kraft-Gewichts-Verhältnis', icon('hantel', 17),
      el('div.note', { text: 'Trag unter Mehr dein Körpergewicht ein, dann erscheint hier die entscheidende Kennzahl: die Hanglast in Prozent des Körpergewichts.' })));
  } else {
    const bis7c = kiloBis(kg, 158, last);
    root.appendChild(abschnitt('Kraft-Gewichts-Verhältnis', icon('hantel', 17),
      el('div.stats', {},
        statTile(pct.toLocaleString('de-DE') + ' %', 'Max Hang 20 mm'),
        statTile(kg.toLocaleString('de-DE') + ' kg', 'Körpergewicht'),
        statTile('+' + num(last) + ' kg', 'Zusatzlast'),
        statTile(ein.erreicht ? ein.erreicht.grad.split(' / ')[0] : 'unter 6c', 'entspricht etwa')),
      el('div', { style: 'margin-top:16px' },
        latte({ wert: pct, von: 110, bis: 165,
                marken: BENCHMARKS.map(b => ({ wert: b.pct, label: b.grad })) })),
      el('div.note', { style: 'margin-top:16px' },
        ein.naechste
          ? `Bis ${ein.naechste.grad} fehlen ${ein.luecke.toLocaleString('de-DE')} Prozentpunkte. Zur 7c-Marke von 158 Prozent sind es noch ${bis7c.toLocaleString('de-DE')} kg Zusatzlast.`
          : 'Du liegst über allen hinterlegten Marken.'),
      el('p.hint', { text: 'Die Prozentmarken sind aus öffentlichem Lattice-Videomaterial rekonstruiert, nicht peer-reviewed. Orientierung, kein Maßstab.' }),
      ctx.gewichtsWarnung
        ? el('div.note.note--warn', { style: 'margin-top:12px' },
            el('strong', { text: 'Achtung. ' }), ctx.gewichtsWarnung)
        : null));
  }

  // ---- Zug-Druck-Verhältnis ----
  const zd = zugDruck(log);
  if (zd) {
    root.appendChild(abschnitt('Zug und Druck, letzte vier Wochen', icon('stapel', 17),
      el('div.stats', {},
        statTile(String(zd.zug), 'Zugsätze'),
        statTile(String(zd.druck), 'Drucksätze')),
      el('div', { class: 'note' + (zd.bewertung === 'zugdominant' ? ' note--warn' : ''),
                  text: zd.text, style: 'margin-top:12px' })));
  }

  // ---- Wiedereinstieg ----
  if (ctx.rehab?.aktiv) {
    const st = stufeVon(ctx.rehab);
    root.appendChild(abschnitt('Wiedereinstieg nach Verletzung', icon('pause', 17),
      el('div.note.note--warn', {}, el('strong', { text: st.titel + '. ' }), st.text),
      el('div.stats', { style: 'margin-top:12px' },
        statTile(`${ctx.rehab.schmerzfrei}/${EINHEITEN_PRO_STUFE}`, 'schmerzfrei'),
        statTile(`${st.nr}/${STUFEN.length}`, 'Stufe'))));
  }

  // ---- Empfehlung für den nächsten Zyklus ----
  if (week.n >= 13) {
    const best = bestenGrad(ctx.boulders || [], 180);
    const emp = naechsterZyklus({
      hangPct: pct,
      gradErreicht: best ? gradIndex(best) >= gradIndex(ZIELGRAD) : false
    });
    root.appendChild(abschnitt('Nach diesem Zyklus', icon('kurve', 17),
      el('div.note', {}, el('strong', { text: emp.titel + '. ' }), emp.text)));
  }

  // ---- Wochenbalken ----
  // Das Balkenbild teilt sich jetzt die Zeichnung mit der Startseite,
  // statt eigenes Markup mit fest gerechneten Pixelhöhen zu führen.
  const rat = weekAdvice(doneWeek, week.sessions.length);
  root.appendChild(abschnitt('Einheiten je Woche', icon('kurve', 17),
    balken(weeks.map(w => ({
      wert: w.sessions.filter(s => completed[w.n + '.' + s.id]).length,
      label: w.n, aktiv: w.n === week.n
    })), { hoehe: 72 }),
    el('div.note', { text: rat.text, style: 'margin-top:16px' }),
    el('div.btnrow', {},
      el('button.btn', { type: 'button', text: 'Woche wiederholen', onclick: onRepeatWeek }),
      el('button.btn.btn--primary', { type: 'button', text: 'Nächste Woche', onclick: onNextWeek }))));

  if (letzte !== null && letzte > 10) {
    root.appendChild(el('div.note.note--warn', {},
      el('strong', { text: 'Pause erkannt. ' }),
      `Seit ${letzte} Tagen kein Training erfasst. Die Vorgaben wurden automatisch zurückgestuft, damit der Wiedereinstieg nicht zu hart wird.`));
  }

  // ---- Anpassungen je Übung ----
  const angepasst = Object.entries(levels)
    .map(([id, entry]) => ({ id, lvl: effectiveLevel(entry), entry }))
    .filter(x => x.lvl !== 0 && getExercise(x.id))
    .sort((a, b) => b.lvl - a.lvl);

  if (angepasst.length) {
    root.appendChild(abschnitt('Aktuelle Anpassungen', icon('rad', 17),
      el('table.table', {},
      el('thead', {}, el('tr', {}, el('th', { text: 'Übung' }), el('th', { text: 'Bereich' }), el('th', { text: 'Abweichung' }))),
      el('tbody', {}, angepasst.map(x => {
        const ex = getExercise(x.id);
        return el('tr', {},
          el('td', { text: ex.name }),
          el('td', { text: GROUPS[ex.group] || '' }),
          el('td', {}, el('span', {
            class: 'badge ' + (x.lvl > 0 ? 'badge--up' : 'badge--down'),
            text: describeLevel(x.id, x.lvl) || ''
          }))
        );
      }))
    )));
  } else {
    root.appendChild(abschnitt('Aktuelle Anpassungen', icon('rad', 17),
      el('div.note', { text: 'Noch keine Anpassungen — die App folgt aktuell exakt dem Plan. Nach den ersten erfassten Einheiten erscheinen hier die Abweichungen.' })));
  }
}

export function renderSettings(root, ctx) {
  const { settings, onChange, onExport, onImport, onReset } = ctx;
  clear(root);

  root.appendChild(el('div.pagehead', {},
    el('h2', { text: 'Einstellungen' }),
    el('p', { text: 'Fels-Tage, Ausrüstung, Ton und Daten' })
  ));

  /* ---- Fels-Tage ---- */
  const tagRow = el('div.chiprow.chiprow--frei');
  DAY_LABEL.forEach((d, i) => {
    tagRow.appendChild(el('button.chip.chip--sm', {
      type: 'button', 'aria-pressed': String(settings.boulderDays.includes(i)), text: d,
      onclick: () => {
        // Auch null Tage sind erlaubt: im Winter trainiert er nur zu Hause.
        let days = [...settings.boulderDays];
        if (days.includes(i)) days = days.filter(x => x !== i);
        else days = days.length >= 2 ? [days[1], i] : days.concat(i);
        onChange({ ...settings, boulderDays: days.sort((a, b) => a - b) });
      }
    }));
  });
  root.appendChild(abschnitt('Fels-Tage', icon('fels', 17),
    el('div.note', { text: 'Wähle null, einen oder zwei Tage. Die übrigen Einheiten ordnen sich automatisch so an, dass zwischen Finger-Belastungen ein Tag Abstand bleibt. Ohne Fels-Tag — etwa im Winter — fallen die Kletter-Einheiten weg und die Woche wird deutlich ruhiger.' }),
    tagRow));

  /* ---- Körpergewicht ---- */
  const gewFeld = el('input.input', {
    type: 'number', step: '0.1', min: '30', max: '200',
    inputmode: 'decimal', value: String(settings.koerpergewicht ?? '')
  });
  root.appendChild(abschnitt('Körpergewicht', icon('rad', 17),
    el('div.note', { text: 'Grundlage für das Kraft-Gewichts-Verhältnis. Morgens nüchtern wiegen, einmal pro Woche reicht.' }),
    gewFeld,
    el('div.btnrow', {}, el('button.btn', {
      type: 'button', text: 'Gewicht speichern',
      onclick: () => ctx.onGewicht(Number(gewFeld.value))
    }))));

  /* ---- Stangengewicht ---- */
  const stangeFeld = el('input.input', {
    type: 'number', step: '0.5', min: '2', max: '20',
    inputmode: 'decimal', value: String(settings.stangengewicht ?? 8)
  });
  root.appendChild(abschnitt('SZ-Stange', icon('hantel', 17),
    el('div.note', { text: 'Eigengewicht deiner Stange. Alle Lastangaben verstehen sich inklusive Stange, und daraus rechnet die App die Scheiben pro Seite aus. Üblich sind 7 bis 10 kg — einmal nachwiegen lohnt sich.' }),
    stangeFeld,
    el('div.btnrow', {}, el('button.btn', {
      type: 'button', text: 'Stangengewicht speichern',
      onclick: () => onChange({ ...settings, stangengewicht: Number(stangeFeld.value) || 8 })
    }))));

  /* ---- Kurzhanteln ---- */
  const griffFeld = el('input.input', {
    type: 'number', step: '0.1', min: '0.5', max: '10',
    inputmode: 'decimal', value: String(settings.kurzhantelgewicht ?? 2)
  });
  root.appendChild(abschnitt('Kurzhanteln', icon('hantel', 17),
    el('div.note', { text: `Eigengewicht einer Kurzhantelstange ohne Scheiben. Daraus rechnet die App die Scheiben je Ende aus. Weil dieselben Scheiben auch auf die SZ-Stange passen, teilen sich beide den Vorrat: Als Paar sind ${num(maxKurzhantel(settings.kurzhantelgewicht ?? 2, true))} kg je Hantel möglich, eine einzelne Hantel geht bis ${num(maxKurzhantel(settings.kurzhantelgewicht ?? 2, false))} kg.` }),
    el('p.hint', { text: 'Der Unterschied kommt daher, dass ein Paar vier Enden hat und jede Scheibengrösse deshalb in Vierergruppen gebraucht wird — bei sechs Zweieinhalbern bleiben zwei liegen.' }),
    griffFeld,
    el('div.btnrow', {}, el('button.btn', {
      type: 'button', text: 'Griffgewicht speichern',
      onclick: () => onChange({ ...settings, kurzhantelgewicht: Number(griffFeld.value) || 2 })
    }))));

  /* ---- Wiedereinstieg ---- */
  const rehabAktiv = Boolean(ctx.rehab?.aktiv);
  const st = rehabAktiv ? stufeVon(ctx.rehab) : null;
  root.appendChild(abschnitt('Wiedereinstieg nach Fingerverletzung', icon('pause', 17),
    rehabAktiv
      ? el('div.note.note--warn', {}, el('strong', { text: st.titel + '. ' }), st.text)
      : el('div.note', { text: 'Schaltet ein abgestuftes Protokoll ein: Die Fingerlast startet bei dreißig Prozent und steigt erst nach drei schmerzfreien Einheiten je Stufe. Oberkörpertraining läuft unverändert weiter. Ersetzt keine Diagnose — bei Knacken, Schwellung oder Bogensehnenbildung gehört das abgeklärt.' }),
    el('div.btnrow', {}, el('button.btn', {
      type: 'button',
      text: rehabAktiv ? 'Wiedereinstieg beenden' : 'Wiedereinstieg starten',
      onclick: rehabAktiv ? ctx.onRehabEnde : ctx.onRehabStart
    }))));

  /* ---- Ton ---- */
  root.appendChild(abschnitt('Ton', icon('flamme', 17),
    el('div.note', { text: 'Kurze Signaltöne am Ende jedes Intervalls und jeder Pause. Lautlos bleibt die App, wenn das Telefon stumm geschaltet ist.' }),
    el('div.btnrow', {}, el('button.btn' + (settings.sound ? '.btn--primary' : ''), {
      type: 'button', text: settings.sound ? 'Signaltöne an' : 'Signaltöne aus',
      onclick: () => onChange({ ...settings, sound: !settings.sound })
    }))));

  /* ---- Spotify ---- */
  root.appendChild(abschnitt('Spotify', icon('play', 17),
    spotifyEinrichtung({ onChange: () => onChange({ ...settings }), onMeldung: ctx.onMeldung })));

  /* ---- Daten ---- */
  const fileInput = el('input', { type: 'file', accept: 'application/json', hidden: true });
  fileInput.addEventListener('change', e => {
    const f = e.target.files?.[0];
    if (f) onImport(f);
    fileInput.value = '';
  });

  root.appendChild(abschnitt('Daten', icon('stapel', 17),
    isPersistent() ? null : el('div.note.note--warn', {},
      el('strong', { text: 'Kein dauerhafter Speicher. ' }),
      'Dieser Browser erlaubt keinen lokalen Speicher, etwa im privaten Fenster oder in einer eingebetteten Vorschau. Die App funktioniert, merkt sich aber nichts über den Neustart hinaus. Auf einer installierten Version oder normal geöffneten Seite ist das nicht der Fall.'),
    el('div.note', { text: 'Alle Daten liegen ausschließlich auf diesem Gerät. Nichts wird übertragen. Die Sicherung ist eine JSON-Datei, die du auch auf ein anderes Gerät laden kannst.' }),
    el('div.btnrow', {},
      el('button.btn', { type: 'button', text: 'Sicherung speichern', onclick: onExport }),
      el('button.btn', { type: 'button', text: 'Sicherung laden', onclick: () => fileInput.click() }),
      el('button.btn.btn--ghost', { type: 'button', text: 'Alles zurücksetzen', onclick: onReset }),
      fileInput)));

  // Der Abgleich wird von app.js in diesen Platzhalter gezeichnet.
  root.appendChild(el('div', { id: 'sync-slot' }));

  root.appendChild(abschnitt('Über', icon('kalender', 17),
    el('div.note', { text: 'Trainingsplan für den Weg von Font 7a Richtung 7c. 14 Wochen in vier Blöcken, ausgelegt auf Beastmaker 2000, SZ-Stange und Kurzhanteln mit einem gemeinsamen Satz von 42 kg Scheiben, Parallelbarren, 20-kg-Weste und Türbänder. Alle Lastangaben verstehen sich inklusive Stange beziehungsweise Griff.' }),
    el('div', { id: 'version-slot', style: 'margin-top:12px' })));
}
