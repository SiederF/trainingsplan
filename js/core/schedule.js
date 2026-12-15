/**
 * schedule.js — verteilt die Einheiten einer Woche auf die Wochentage.
 *
 * Die Boulder-Einheiten liegen auf den Tagen, die der Nutzer gewählt hat.
 * Alle übrigen Einheiten werden so verteilt, dass
 *   – zwischen zwei Finger-Belastungen (Board, Fels) ein Tag Pause liegt,
 *   – kein Zugtraining direkt vor einem Felstag liegt,
 *   – nicht drei harte Tage aufeinanderfolgen.
 *
 * Die Bewertung läuft über die Woche hinweg im Kreis, weil Sonntag und
 * Montag im Training direkt aufeinanderfolgen.
 */

const PULL_HEAVY = new Set(['pull']);
const FINGER = new Set(['finger', 'climb', 'test']);

const isClimb  = s => s && s.kind === 'climb';
const isHard   = s => s && (s.kind === 'strength' || s.kind === 'finger' || s.kind === 'climb' || s.kind === 'test');
const isFinger = s => s && FINGER.has(s.kind);
const isPull   = s => s && s.kind === 'strength' && PULL_HEAVY.has(s.id);
const isPush   = s => s && s.kind === 'strength' && s.id === 'push';

/**
 * Bewertet eine Wochenanordnung. Höher ist besser.
 *
 * Wichtig zur Einordnung: Bei einem Felstag hat die Woche vier harte
 * Tage (Pull, Push, Board, Fels) und nur drei leichte. In einem Zyklus
 * von sieben Tagen — Sonntag grenzt wieder an Montag — lassen sich vier
 * harte Tage nicht alle trennen. Mindestens ein benachbartes Paar ist
 * unvermeidbar. Die Gewichte entscheiden deshalb, WELCHES Paar es wird:
 * zwei Fingertage hintereinander sind das Schlimmste, Pull und Push das
 * Harmloseste, weil es Gegenspieler sind.
 */
function score(slots) {
  let sc = 0;
  for (let i = 0; i < 7; i++) {
    const a = slots[i], b = slots[(i + 1) % 7], c = slots[(i + 2) % 7];

    // Finger brauchen 48 Stunden — das wiegt am schwersten.
    if (isFinger(a) && isFinger(b)) sc -= 8;

    // Vor dem Fels gehört ein leichter Tag: müde Arme kosten Grade.
    if (isHard(a) && isClimb(b)) sc -= 4;
    if (isPull(a) && isClimb(b)) sc -= 2;   // Zugtraining besonders

    // Zugtraining belastet Finger und Unterarme mit. Neben einem
    // Board- oder Fels-Tag ist es deshalb die schlechtere Nachbarschaft.
    if (isPull(a) && isFinger(b)) sc -= 3;
    if (isFinger(a) && isPull(b)) sc -= 3;

    // Zwei harte Tage nebeneinander. Der Abzug muss größer bleiben als
    // der Bonus unten, sonst heben sie sich auf und der Planer legt Tage
    // zusammen, obwohl Platz zum Trennen wäre — genau das passierte in
    // einer Woche ohne Fels-Tag.
    if (isHard(a) && isHard(b)) sc -= 2;
    // Pull und Push sind Gegenspieler. Wenn ein Paar unvermeidbar ist,
    // soll es dieses werden — aber Trennen bleibt besser als Zusammenlegen.
    if (isPull(a) && isPush(b)) sc += 1.5;
    if (isPush(a) && isPull(b)) sc += 1.5;

    // Drei harte Tage am Stück sind deutlich schlechter als zwei.
    if (isHard(a) && isHard(b) && isHard(c)) sc -= 4;

    // Nach dem Fels ein ruhiger Tag.
    if (isClimb(a) && !isHard(b)) sc += 1;
  }
  return sc;
}

/**
 * Welche zwei harten Tage liegen nebeneinander? Für den Hinweis in der
 * Oberfläche, damit die Anordnung nachvollziehbar ist statt willkürlich.
 */
export function hartePaare(layout) {
  const paare = [];
  for (let i = 0; i < 7; i++) {
    const a = layout[i], b = layout[(i + 1) % 7];
    if (isHard(a) && isHard(b)) paare.push({ tag: i, a: a.id, b: b.id });
  }
  return paare;
}

const cache = new Map();

/**
 * @param {object} week   Wochenobjekt aus plan.js
 * @param {number[]} boulderDays  Indizes 0 = Mo … 6 = So, ein bis zwei Tage
 * @returns {Array<object|null>}  sieben Einträge, null = Ruhetag
 */
export function scheduleWeek(week, boulderDays) {
  const days = [...boulderDays].slice(0, 2).sort((a, b) => a - b);
  const key = week.n + '|' + days.join(',');
  if (cache.has(key)) return cache.get(key);

  const climbs = week.sessions.filter(isClimb);
  const pool   = week.sessions.filter(s => !isClimb(s));

  const slots = new Array(7).fill(null);
  days.forEach((d, i) => { slots[d] = climbs[i] || climbs[climbs.length - 1] || null; });
  const free = [0, 1, 2, 3, 4, 5, 6].filter(i => !days.includes(i));

  let best = null, bestScore = -Infinity;
  const used = new Set();

  (function place(idx) {
    if (idx === pool.length) {
      const s = score(slots);
      if (s > bestScore) { bestScore = s; best = slots.slice(); }
      return;
    }
    for (const f of free) {
      if (used.has(f)) continue;
      slots[f] = pool[idx]; used.add(f);
      place(idx + 1);
      used.delete(f); slots[f] = null;
    }
  })(0);

  const result = best || slots;
  cache.set(key, result);
  return result;
}

/**
 * Erklärt, warum zwei harte Tage nebeneinander liegen. Gibt null zurück,
 * wenn die Woche ohne solches Paar auskommt.
 */
export function anordnungsHinweis(layout, boulderDays) {
  const paare = hartePaare(layout);
  if (!paare.length) return null;

  const harte = layout.filter(isHard).length;
  const p = paare[0];
  const istPullPush = (p.a === 'pull' && p.b === 'push') || (p.a === 'push' && p.b === 'pull');

  if (paare.length === 1 && istPullPush && harte >= 4) {
    return 'Pull und Push liegen hintereinander. Bei ' + harte + ' harten Tagen in sieben lässt sich ein solches Paar nicht vermeiden — und diese beiden stören sich am wenigsten, weil sie Gegenspieler sind. Wenn du einen zweiten Fels-Tag einträgst, verteilt sich die Woche anders.';
  }
  if (paare.length === 1) {
    return 'Zwei Trainingstage liegen hintereinander. Bei ' + harte + ' harten Tagen in einer Woche ist das rechnerisch nicht vermeidbar.';
  }
  return paare.length + ' Trainingstage liegen jeweils hintereinander. Das ist viel — überleg, ob eine Einheit in dieser Woche entfallen kann.';
}

/** Warnt, wenn die gewählten Felstage direkt aufeinanderfolgen. */
export function boulderDaysWarning(boulderDays) {
  if (boulderDays.length < 2) return null;
  const [a, b] = [...boulderDays].sort((x, y) => x - y);
  const abstand = Math.min(b - a, 7 - (b - a));
  if (abstand >= 2) return null;
  return 'Deine Fels-Tage liegen direkt hintereinander. Die Finger brauchen 48 Stunden zwischen harten Belastungen. Wenn es nicht anders geht, mach den zweiten Tag bewusst kürzer und leichter.';
}
