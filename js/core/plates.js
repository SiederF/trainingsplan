/**
 * plates.js — rechnet aus einer Zielllast die Scheiben pro Seite aus.
 *
 * Grund: Die App nennt Gesamtlasten inklusive Stange. Wer die Stange
 * belädt, muss sonst bei jeder Übung im Kopf rechnen, was pro Seite
 * draufgehört — und das morgens vor dem ersten Satz.
 *
 * Der Scheibensatz ist ein gemeinsamer Vorrat: Was auf der Langhantel
 * steckt, fehlt auf den Kurzhanteln. Deshalb prüft die Rechnung auch,
 * ob der Vorrat überhaupt reicht.
 */

/** Scheibensatz: Gewicht in kg -> Anzahl insgesamt (nicht pro Seite). */
export const VORRAT = [
  { kg: 5,    anzahl: 4 },
  { kg: 2.5,  anzahl: 6 },
  { kg: 1.25, anzahl: 4 },
  { kg: 0.5,  anzahl: 4 }
];

export const SCHEIBEN_GESAMT = VORRAT.reduce((s, p) => s + p.kg * p.anzahl, 0);

/**
 * Welche Gesamtlasten sind überhaupt erreichbar?
 * @param {number} stange Eigengewicht der Stange in kg
 */
export function erreichbar(stange) {
  const mengen = VORRAT.map(p => ({ kg: p.kg, paare: Math.floor(p.anzahl / 2) }));
  const summen = new Set([0]);
  mengen.forEach(({ kg, paare }) => {
    const bisher = [...summen];
    for (let n = 1; n <= paare; n++) bisher.forEach(s => summen.add(s + n * kg * 2));
  });
  return [...summen].map(s => Math.round((s + stange) * 100) / 100).sort((a, b) => a - b);
}

/**
 * Scheiben pro Seite für eine Zielllast. Trifft die Last nicht genau,
 * wird die nächstniedrigere erreichbare genommen — lieber ein Kilo zu
 * leicht als eine unsaubere Wiederholung.
 *
 * @returns {{erreicht:number, abweichung:number, proSeite:Array, text:string}|null}
 */
export function belegung(ziel, stange = 8) {
  if (!ziel || ziel < stange) return null;

  const jeSeite = (ziel - stange) / 2;
  const rest = { gewaehlt: [], uebrig: jeSeite };

  VORRAT.forEach(p => {
    const maxPaare = Math.floor(p.anzahl / 2);
    const n = Math.min(maxPaare, Math.floor((rest.uebrig + 1e-9) / p.kg));
    if (n > 0) {
      rest.gewaehlt.push({ kg: p.kg, anzahl: n });
      rest.uebrig = Math.round((rest.uebrig - n * p.kg) * 100) / 100;
    }
  });

  const seite = rest.gewaehlt.reduce((s, g) => s + g.kg * g.anzahl, 0);
  const erreicht = Math.round((stange + seite * 2) * 100) / 100;
  const verbraucht = rest.gewaehlt.reduce((s, g) => s + g.kg * g.anzahl * 2, 0);

  return {
    erreicht,
    abweichung: Math.round((erreicht - ziel) * 100) / 100,
    proSeite: rest.gewaehlt,
    verbraucht,
    text: rest.gewaehlt.length
      ? rest.gewaehlt.map(g => `${g.anzahl}×${String(g.kg).replace('.', ',')}`).join(' + ') + ' je Seite'
      : 'nur die Stange'
  };
}

/** Kurzer Hinweis für die Oberfläche, oder null wenn nichts zu sagen ist. */
export function hinweis(ziel, stange = 8) {
  const b = belegung(ziel, stange);
  if (!b) return null;
  const abw = b.abweichung !== 0
    ? ` — ergibt ${String(b.erreicht).replace('.', ',')} kg statt ${String(ziel).replace('.', ',')}`
    : '';
  return b.text + abw;
}
