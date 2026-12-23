import type { DayRow } from './wellbeing';

/*
 * Muster im Befinden: Was wirkt auf Schlaf, Training, Energie, Stimmung und den Befindens-Wert?
 *
 * Jedes Muster vergleicht zwei Gruppen von Tagen (z. B. „Tag nach Beine“ und „Tag nach Pause“).
 * Ein Muster zählt erst, wenn
 *   - jede Gruppe genug Tage hat (MIN_GROUP),
 *   - der Unterschied spürbar ist (Mindestgröße je Art, siehe MIN_EFFECT),
 *   - und er nicht nur Zufall sein dürfte (Welch-t bzw. z-Wert ≥ Z_MIN, grob 95 %).
 * Angezeigt werden nur die deutlichsten (topPatterns). Ein Zusammenhang ist keine Ursache.
 *
 * Wichtig: `sleep` eines Tages ist der Schlaf der Nacht DAVOR. Wirkung eines Tages auf den
 * Schlaf heißt also: Schlaf des Folgetags.
 */

export const MIN_GROUP = 5;
export const Z_MIN = 2;

/*
 * Frühphase: In den ersten Wochen (weniger als EARLY_DAYS bewertete Tage) gibt es schon erste
 * Eindrücke – mit kleinen Gruppen und lockerer Zufallsgrenze. Sie sind ausdrücklich ungenau
 * und als „Erster Eindruck“ markiert; mit jeder Woche werden die Muster strenger geprüft.
 */
export const EARLY_DAYS = 21;
export const EARLY_MIN_GROUP = 2;
export const EARLY_Z_MIN = 1;

/** Tage mit mindestens einer Bewertung (Schlaf, Stimmung oder Energie). */
export function ratedCount(rows: readonly DayRow[]): number {
  return rows.filter((r) => r.sleep !== null || r.mood !== null || r.energy !== null).length;
}

/** Noch in der Frühphase? */
export function isEarly(rows: readonly DayRow[]): boolean {
  return ratedCount(rows) < EARLY_DAYS;
}

export type PatternTopic = 'schlaf' | 'training' | 'befinden';

/** Art des Unterschieds – bestimmt Einheit, Mindestgröße und Satzbau. */
export type EffectKind = 'sleep' | 'score' | 'energy' | 'mood' | 'rate' | 'volume' | 'pace';

/** Ab dieser Größe ist ein Unterschied spürbar. */
export const MIN_EFFECT: Record<EffectKind, number> = {
  sleep: 0.25, // Stunden (15 min)
  score: 4, // Befindens-Punkte
  energy: 0.3,
  mood: 0.3,
  rate: 0.12, // Anteil (12 Prozentpunkte)
  volume: 0.08, // relativ (8 %)
  pace: 8, // s/km
};

export type Confidence = 'eindruck' | 'hinweis' | 'wahrscheinlich' | 'deutlich';
export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  eindruck: 'Erster Eindruck',
  hinweis: 'Erster Hinweis',
  wahrscheinlich: 'Wahrscheinlich',
  deutlich: 'Deutlich',
};

export interface Effect {
  id: string;
  /** Muster derselben Familie sagen fast dasselbe – angezeigt wird höchstens eines. */
  family: string;
  topic: PatternTopic;
  kind: EffectKind;
  /** Kurzer Name für Diagramme, z. B. „Abendtraining“. */
  label: string;
  /** Unterschied Gruppe A minus Gruppe B (bei `volume` relativ, bei `rate` Anteil). */
  effect: number;
  /** Mittelwerte bzw. Anteile der Gruppen. */
  a: number;
  b: number;
  nA: number;
  nB: number;
  /** Teststatistik (Betrag). */
  z: number;
  /** Fertiger Satz. */
  text: string;
  /** Einheitstyp, um den es geht (falls einer). */
  unit?: string;
  /** Aus der Frühphase: wenige Tage, lockere Grenzen. */
  early?: true;
}

export interface Pattern extends Effect {
  confidence: Confidence;
}

/* ---------- Statistik ---------- */

function meanVar(xs: readonly number[]): { mean: number; variance: number } {
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  const variance = xs.length > 1 ? xs.reduce((s, x) => s + (x - mean) ** 2, 0) / (xs.length - 1) : 0;
  return { mean, variance };
}

/** Welch-t für zwei Mittelwerte. Ohne Streuung: groß, wenn sich die Mittel unterscheiden. */
export function welch(a: readonly number[], b: readonly number[]): { diff: number; ma: number; mb: number; t: number } {
  const A = meanVar(a);
  const B = meanVar(b);
  const diff = A.mean - B.mean;
  const se = Math.sqrt(A.variance / a.length + B.variance / b.length);
  const t = se > 0 ? Math.abs(diff) / se : diff === 0 ? 0 : 10;
  return { diff, ma: A.mean, mb: B.mean, t };
}

/** z-Wert für zwei Anteile (0/1-Werte). */
export function twoProportions(a: readonly number[], b: readonly number[]): { diff: number; pa: number; pb: number; z: number } {
  const pa = a.reduce((s, x) => s + x, 0) / a.length;
  const pb = b.reduce((s, x) => s + x, 0) / b.length;
  const p = (pa * a.length + pb * b.length) / (a.length + b.length);
  const se = Math.sqrt(p * (1 - p) * (1 / a.length + 1 / b.length));
  const diff = pa - pb;
  const z = se > 0 ? Math.abs(diff) / se : 0;
  return { diff, pa, pb, z };
}

/* ---------- Texte ---------- */

const fmt1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** „35 min“, „1 h 10 min“ */
export function formatMinutes(hours: number): string {
  const min = Math.round(Math.abs(hours) * 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Wert eines Effekts kurz, mit Vorzeichen – für Diagramme. */
export function formatEffect(kind: EffectKind, v: number): string {
  const sign = v > 0 ? '+' : v < 0 ? '−' : '±';
  const a = Math.abs(v);
  switch (kind) {
    case 'sleep':
      return `${sign}${formatMinutes(a)}`;
    case 'score':
      return `${sign}${Math.round(a)} P.`;
    case 'energy':
    case 'mood':
      return `${sign}${fmt1.format(a)}`;
    case 'rate':
    case 'volume':
      return `${sign}${Math.round(a * 100)} %`;
    case 'pace':
      return `${sign}${Math.round(a)} s/km`;
  }
}

/** Satzteil zur Wirkung, z. B. „schläfst du 35 min länger“. */
function phrase(kind: EffectKind, diff: number, a: number, b: number): string {
  const up = diff > 0;
  switch (kind) {
    case 'sleep':
      return `schläfst du ${formatMinutes(diff)} ${up ? 'länger' : 'kürzer'}`;
    case 'score':
      return `liegt dein Befinden ${Math.round(Math.abs(diff))} Punkte ${up ? 'höher' : 'tiefer'}`;
    case 'energy':
      return `ist deine Energie ${fmt1.format(Math.abs(diff))} ${up ? 'höher' : 'niedriger'}`;
    case 'mood':
      return `ist deine Stimmung ${fmt1.format(Math.abs(diff))} ${up ? 'besser' : 'schlechter'}`;
    case 'rate':
      return `trainierst du an ${Math.round(a * 100)} % der Tage (sonst ${Math.round(b * 100)} %)`;
    case 'volume':
      return `bewegst du ${Math.round(Math.abs(diff) * 100)} % ${up ? 'mehr' : 'weniger'} Gewicht`;
    case 'pace':
      // kleinere Pace = schneller
      return `läufst du ${Math.round(Math.abs(diff))} s/km ${up ? 'langsamer' : 'schneller'}`;
  }
}

/* ---------- Bausteine je Tag ---------- */

type Cond = (rows: readonly DayRow[], i: number) => boolean;

/** Kranktage zählen weder als Training noch als Pause. */
const healthy = (r: DayRow | undefined) => !!r && !r.sick;
const isTrain = (r: DayRow | undefined) => healthy(r) && r!.trained;
const isRest = (r: DayRow | undefined) => healthy(r) && !r!.trained;

const SLEEP = (r: DayRow) => r.sleep;
const SCORE = (r: DayRow) => r.score;
const ENERGY = (r: DayRow) => r.energy;
const MOOD = (r: DayRow) => r.mood;
/**
 * Training gemacht? Nur Tage, an denen Training anstand (gemacht oder mit Grund übersprungen) –
 * freie Tage laut Plan zählen nicht als „nicht trainiert“.
 */
const TRAINED = (r: DayRow) => {
  if (r.sick) return null;
  if (r.trained) return 1;
  return r.skipReasons.some((x) => x !== 'andererTag') ? 0 : null;
};
const VOLUME = (r: DayRow) => (r.volume > 0 ? r.volume : null);
const PACE = (r: DayRow) => r.pace;
const RECORD = (r: DayRow) => (r.volume > 0 ? (r.records > 0 ? 1 : 0) : null);

const OUT: Record<EffectKind, (r: DayRow) => number | null> = {
  sleep: SLEEP,
  score: SCORE,
  energy: ENERGY,
  mood: MOOD,
  rate: TRAINED,
  volume: VOLUME,
  pace: PACE,
};

interface Spec {
  id: string;
  family: string;
  topic: PatternTopic;
  kind: EffectKind;
  label: string;
  /** Satzanfang, z. B. „Nach Abendtraining“. Der Rest kommt aus `phrase`. */
  intro: string;
  /** Vergleichsgruppe für den Satzschluss, z. B. „als nach Training früher am Tag“. */
  versus: string;
  a: Cond;
  b: Cond;
  /** 1 = Ergebnis am Folgetag (z. B. Schlaf der Nacht danach); Standard: am selben Tag. */
  shift?: 1;
  /** Eigene Ergebnisgröße statt der zur Art passenden (z. B. Rekord ja/nein). */
  metric?: (r: DayRow) => number | null;
  /** Ja/Nein-Wert (z. B. Rekord) statt `kind`-Größe; Satz kommt dann aus `custom`. */
  custom?: (diff: number, a: number, b: number) => string;
  /** Ohne Trennung nach Wochenende rechnen (für Muster, die selbst vom Wochentag handeln). */
  raw?: true;
  /** Einheitstyp, um den es geht – für Einheiten, die fast immer zusammen vorkommen. */
  unit?: string;
}

function lastN(rows: readonly DayRow[], i: number, n: number, ok: (r: DayRow | undefined) => boolean): boolean {
  if (i - n + 1 < 0) return false;
  for (let k = i - n + 1; k <= i; k++) if (!ok(rows[k])) return false;
  return true;
}

function avgSleep(rows: readonly DayRow[], i: number, n: number): number | null {
  let sum = 0;
  for (let k = i - n + 1; k <= i; k++) {
    const s = rows[k]?.sleep;
    if (s === null || s === undefined) return null;
    sum += s;
  }
  return sum / n;
}

function tertiles(values: number[]): [number, number] | null {
  if (values.length < MIN_GROUP * 2) return null;
  const s = [...values].sort((a, b) => a - b);
  return [s[Math.floor(s.length / 3)], s[Math.floor((s.length * 2) / 3)]];
}

/* ---------- Katalog ---------- */

export interface PatternContext {
  /** Name je Einheitstyp, z. B. push → „Push“. */
  unitName: (id: string) => string;
  /** Einheitstypen, für die ein „Tag danach“ gesucht wird. */
  unitIds: readonly string[];
  /** Frühphase? Standard: aus den übergebenen Tagen. Besser: aus allen je bewerteten Tagen (nicht nur dem Zeitraum). */
  early?: boolean;
}

const WEEKDAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const WEEKDAY_PLURAL = ['montags', 'dienstags', 'mittwochs', 'donnerstags', 'freitags', 'samstags', 'sonntags'];

/** IDs aller Sauna-Vergleiche beginnen so. */
const SAUNA_PREFIX = 'sauna-';

/** Nur die Sauna-Vergleiche, in fester Reihenfolge (Schlaf, Befinden, Training). */
export function saunaEffects(effects: readonly Effect[]): Effect[] {
  return effects.filter((e) => e.id.startsWith(SAUNA_PREFIX));
}

function specs(rows: readonly DayRow[], ctx: PatternContext): Spec[] {
  const list: Spec[] = [];
  const add = (s: Spec) => list.push(s);

  /* --- Schlaf (Nacht nach dem Tag = Schlaf des Folgetags) --- */
  add({ id: 'schlaf-nach-training', family: 'schlaf-training', topic: 'schlaf', kind: 'sleep', label: 'Training am Tag', intro: 'Nach Trainingstagen', versus: 'als nach Pausentagen', a: (r, i) => isTrain(r[i]), b: (r, i) => isRest(r[i]), shift: 1 });
  add({ id: 'schlaf-abendtraining', family: 'schlaf-abend', topic: 'schlaf', kind: 'sleep', label: 'Abendtraining (ab 18 Uhr)', intro: 'Nach Abendtraining (ab 18 Uhr)', versus: 'als nach Training früher am Tag', a: (r, i) => (r[i]?.trainHour ?? -1) >= 18, b: (r, i) => r[i]?.trainHour !== null && r[i]?.trainHour !== undefined && r[i]!.trainHour! < 18, shift: 1 });
  add({ id: 'schlaf-wochenende', family: 'schlaf-wochenende', topic: 'schlaf', kind: 'sleep', label: 'Wochenende', intro: 'Am Wochenende', versus: 'als unter der Woche', a: (r, i) => (r[i]?.weekday ?? 0) >= 6, b: (r, i) => (r[i]?.weekday ?? 9) <= 5, raw: true });
  add({ id: 'schlaf-stimmung', family: 'schlaf-stimmung', topic: 'schlaf', kind: 'sleep', label: 'Schlechte Stimmung am Tag', intro: 'Nach Tagen mit schlechter Stimmung (1–2)', versus: 'als nach besseren Tagen', a: (r, i) => (r[i]?.mood ?? 9) <= 2, b: (r, i) => (r[i]?.mood ?? 0) >= 3, shift: 1 });
  add({ id: 'schlaf-energie', family: 'schlaf-energie', topic: 'schlaf', kind: 'sleep', label: 'Wenig Energie am Tag', intro: 'Nach Tagen mit wenig Energie (1–2)', versus: 'als nach energiereichen Tagen', a: (r, i) => (r[i]?.energy ?? 9) <= 2, b: (r, i) => (r[i]?.energy ?? 0) >= 4, shift: 1 });
  add({ id: 'schlaf-serie', family: 'schlaf-serie', topic: 'schlaf', kind: 'sleep', label: '2+ Trainingstage am Stück', intro: 'Nach dem zweiten Trainingstag in Folge', versus: 'als nach einem einzelnen Trainingstag', a: (r, i) => lastN(r, i, 2, isTrain), b: (r, i) => isTrain(r[i]) && isRest(r[i - 1]), shift: 1 });
  const vols = rows.filter((r) => r.volume > 0).map((r) => r.volume);
  const vt = tertiles(vols);
  if (vt) {
    add({ id: 'schlaf-volumen', family: 'schlaf-volumen', topic: 'schlaf', kind: 'sleep', label: 'Schweres Krafttraining', intro: 'Nach schweren Krafttrainings (oberes Drittel Volumen)', versus: 'als nach leichten', a: (r, i) => (r[i]?.volume ?? 0) >= vt[1], b: (r, i) => (r[i]?.volume ?? 0) > 0 && r[i]!.volume <= vt[0], shift: 1 });
  }
  for (const id of ctx.unitIds) {
    const name = ctx.unitName(id);
    add({ id: `schlaf-einheit-${id}`, family: `schlaf-einheit-${id}`, topic: 'schlaf', kind: 'sleep', label: `${name}-Tag`, intro: `Nach ${name}-Tagen`, versus: 'als nach Pausentagen', a: (r, i) => isTrain(r[i]) && r[i]!.units.includes(id), b: (r, i) => isRest(r[i]), shift: 1, unit: id });
  }

  /* --- Training: wie oft, wie viel, wie schnell --- */
  for (const [cut, lo] of [
    [8, 7],
    [7, 6],
  ] as const) {
    add({ id: `training-schlaf-${cut}`, family: 'training-schlaf', topic: 'training', kind: 'rate', label: `Ab ${cut} h Schlaf`, intro: `Nach mindestens ${cut} h Schlaf`, versus: `als nach weniger als ${lo} h`, a: (r, i) => (r[i]?.sleep ?? -1) >= cut, b: (r, i) => r[i]?.sleep !== null && r[i]?.sleep !== undefined && r[i]!.sleep! < lo });
  }
  add({ id: 'training-energie', family: 'training-energie', topic: 'training', kind: 'rate', label: 'Energie 4–5', intro: 'Mit viel Energie (4–5)', versus: 'als mit wenig (1–2)', a: (r, i) => (r[i]?.energy ?? 0) >= 4, b: (r, i) => (r[i]?.energy ?? 9) <= 2 });
  add({ id: 'training-stimmung', family: 'training-stimmung', topic: 'training', kind: 'rate', label: 'Stimmung 4–5', intro: 'Mit guter Stimmung (4–5)', versus: 'als mit schlechter (1–2)', a: (r, i) => (r[i]?.mood ?? 0) >= 4, b: (r, i) => (r[i]?.mood ?? 9) <= 2 });
  add({ id: 'training-pause-davor', family: 'training-pause', topic: 'training', kind: 'rate', label: 'Pausentag davor', intro: 'Nach einem Pausentag', versus: 'als nach einem Trainingstag', a: (r, i) => isRest(r[i - 1]), b: (r, i) => isTrain(r[i - 1]) });
  add({ id: 'training-wochenende', family: 'training-wochenende', topic: 'training', kind: 'rate', label: 'Wochenende', intro: 'Am Wochenende', versus: 'als unter der Woche', a: (r, i) => (r[i]?.weekday ?? 0) >= 6, b: (r, i) => (r[i]?.weekday ?? 9) <= 5, raw: true });
  add({ id: 'volumen-schlaf', family: 'volumen-schlaf', topic: 'training', kind: 'volume', label: 'Ab 8 h Schlaf', intro: 'Nach mindestens 8 h Schlaf', versus: 'als nach weniger als 7 h', a: (r, i) => (r[i]?.sleep ?? -1) >= 8, b: (r, i) => r[i]?.sleep !== null && r[i]?.sleep !== undefined && r[i]!.sleep! < 7 });
  add({ id: 'volumen-energie', family: 'volumen-energie', topic: 'training', kind: 'volume', label: 'Energie 4–5', intro: 'Mit viel Energie (4–5)', versus: 'als mit wenig (1–3)', a: (r, i) => (r[i]?.energy ?? 0) >= 4, b: (r, i) => (r[i]?.energy ?? 9) <= 3 });
  add({ id: 'volumen-pause', family: 'volumen-pause', topic: 'training', kind: 'volume', label: 'Pausentag davor', intro: 'Nach einem Pausentag', versus: 'als direkt nach einem Trainingstag', a: (r, i) => isRest(r[i - 1]), b: (r, i) => isTrain(r[i - 1]) });
  add({ id: 'pace-schlaf', family: 'pace-schlaf', topic: 'training', kind: 'pace', label: 'Ab 8 h Schlaf', intro: 'Nach mindestens 8 h Schlaf', versus: 'als nach weniger', a: (r, i) => (r[i]?.sleep ?? -1) >= 8, b: (r, i) => r[i]?.sleep !== null && r[i]?.sleep !== undefined && r[i]!.sleep! < 8 });
  add({
    id: 'rekord-schlaf', family: 'rekord-schlaf', topic: 'training', kind: 'rate', label: 'Rekord nach 8 h Schlaf', intro: '', versus: '',
    a: (r, i) => (r[i]?.sleep ?? -1) >= 8, b: (r, i) => r[i]?.sleep !== null && r[i]?.sleep !== undefined && r[i]!.sleep! < 8, metric: RECORD,
    custom: (_d, a, b) => `Nach mindestens 8 h Schlaf stellst du bei ${Math.round(a * 100)} % deiner Krafttrainings einen Rekord auf, sonst bei ${Math.round(b * 100)} %.`,
  });

  /* --- Befinden: Tag danach, Belastung, Schlafschulden --- */
  for (const kind of ['score', 'energy', 'mood'] as const) {
    add({ id: `${kind}-nach-training`, family: 'befinden-nach-training', topic: 'befinden', kind, label: 'Training am Vortag', intro: 'Am Tag nach einem Training', versus: 'als nach einem Pausentag', a: (r, i) => isTrain(r[i - 1]), b: (r, i) => isRest(r[i - 1]) });
    add({ id: `${kind}-am-trainingstag`, family: 'befinden-trainingstag', topic: 'befinden', kind, label: 'Trainingstag', intro: 'An Trainingstagen', versus: 'als an Pausentagen', a: (r, i) => isTrain(r[i]), b: (r, i) => isRest(r[i]) });
  }
  for (const id of ctx.unitIds) {
    const name = ctx.unitName(id);
    for (const kind of ['score', 'energy'] as const) {
      add({ id: `${kind}-nach-${id}`, family: `befinden-nach-${id}`, topic: 'befinden', kind, label: `Nach ${name}`, intro: `Am Tag nach ${name}`, versus: 'als nach einem Pausentag', a: (r, i) => isTrain(r[i - 1]) && r[i - 1]!.units.includes(id), b: (r, i) => isRest(r[i - 1]), unit: id });
    }
  }
  add({ id: 'energie-serie3', family: 'befinden-serie', topic: 'befinden', kind: 'energy', label: '3 Trainingstage am Stück', intro: 'Nach 3 Trainingstagen am Stück', versus: 'als nach höchstens einem', a: (r, i) => lastN(r, i - 1, 3, isTrain), b: (r, i) => !lastN(r, i - 1, 2, isTrain) && healthy(r[i - 1]) });
  add({ id: 'stimmung-pausen2', family: 'befinden-pausen', topic: 'befinden', kind: 'mood', label: '2+ Pausentage davor', intro: 'Nach 2 oder mehr Pausentagen', versus: 'als nach Training am Vortag', a: (r, i) => lastN(r, i - 1, 2, isRest), b: (r, i) => isTrain(r[i - 1]) });
  add({ id: 'energie-schlafschuld', family: 'befinden-schlafschuld', topic: 'befinden', kind: 'energy', label: 'Schlafschulden (3 Nächte < 7 h)', intro: 'Nach 3 Nächten mit im Schnitt unter 7 h Schlaf', versus: 'als nach 3 Nächten mit 8 h oder mehr', a: (r, i) => (avgSleep(r, i, 3) ?? 99) < 7, b: (r, i) => (avgSleep(r, i, 3) ?? -1) >= 8 });
  for (const [cut, label] of [
    [7, 'unter 7 h'],
    [8, 'unter 8 h'],
  ] as const) {
    add({ id: `score-schlaf-${cut}`, family: 'befinden-schlaf', topic: 'befinden', kind: 'score', label: `Schlaf ${label}`, intro: `Mit ${label} Schlaf`, versus: `als mit ${cut} h oder mehr`, a: (r, i) => r[i]?.sleep !== null && r[i]?.sleep !== undefined && r[i]!.sleep! < cut, b: (r, i) => (r[i]?.sleep ?? -1) >= cut });
  }
  add({ id: 'stimmung-energie', family: 'stimmung-energie', topic: 'befinden', kind: 'mood', label: 'Energie 4–5', intro: 'Mit viel Energie (4–5)', versus: 'als mit wenig (1–2)', a: (r, i) => (r[i]?.energy ?? 0) >= 4, b: (r, i) => (r[i]?.energy ?? 9) <= 2 });
  add({ id: 'stimmung-rekord', family: 'stimmung-rekord', topic: 'befinden', kind: 'mood', label: 'Rekord am Vortag', intro: 'Am Tag nach einem neuen Rekord', versus: 'als nach anderen Trainingstagen', a: (r, i) => (r[i - 1]?.records ?? 0) > 0, b: (r, i) => isTrain(r[i - 1]) && r[i - 1]!.records === 0 });
  if (rows.filter((r) => r.runKm > 0).length >= MIN_GROUP * 2) {
    const km = tertiles(rows.filter((r) => r.runKm > 0).map((r) => r.runKm));
    if (km) {
      add({ id: 'energie-langer-lauf', family: 'befinden-lauf', topic: 'befinden', kind: 'energy', label: 'Langer Lauf am Vortag', intro: 'Am Tag nach einem langen Lauf', versus: 'als nach kurzen Läufen', a: (r, i) => (r[i - 1]?.runKm ?? 0) >= km[1], b: (r, i) => (r[i - 1]?.runKm ?? 0) > 0 && r[i - 1]!.runKm <= km[0] });
    }
  }
  /* --- Sauna: Nacht danach und nächster Tag --- */
  const sauna = { intro: 'Nach Saunatagen', versus: 'als nach Tagen ohne Sauna', label: 'Sauna am Vortag', shift: 1 as const };
  const withSauna: Cond = (r, i) => healthy(r[i]) && r[i].sauna === true;
  const withoutSauna: Cond = (r, i) => healthy(r[i]) && r[i].sauna === false;
  const addSauna = (kind: EffectKind, topic: PatternTopic, family: string) =>
    add({ ...sauna, id: `${SAUNA_PREFIX}${kind}`, family, topic, kind, a: withSauna, b: withoutSauna });
  addSauna('sleep', 'schlaf', 'schlaf-sauna');
  addSauna('score', 'befinden', 'befinden-sauna');
  addSauna('energy', 'befinden', 'befinden-sauna');
  addSauna('mood', 'befinden', 'befinden-sauna');
  addSauna('rate', 'training', 'training-sauna');
  addSauna('volume', 'training', 'volumen-sauna');
  addSauna('pace', 'training', 'pace-sauna');
  for (let wd = 1; wd <= 7; wd++) {
    add({ id: `score-wochentag-${wd}`, family: 'befinden-wochentag', topic: 'befinden', kind: 'score', label: WEEKDAY_LONG[wd - 1], intro: `${WEEKDAY_PLURAL[wd - 1][0].toUpperCase()}${WEEKDAY_PLURAL[wd - 1].slice(1)}`, versus: 'als an anderen Tagen', a: (r, i) => r[i]?.weekday === wd, b: (r, i) => r[i]?.weekday !== wd, raw: true });
  }
  return list;
}

/* ---------- Auswertung ---------- */

interface Group {
  a: number[];
  b: number[];
}

/** Unterschied in einer Schicht (Mittelwerte bzw. Anteile) mit Standardfehler. */
function stratum(g: Group, rate: boolean): { diff: number; se: number; w: number } {
  const na = g.a.length;
  const nb = g.b.length;
  const A = meanVar(g.a);
  const B = meanVar(g.b);
  let va = rate ? A.mean * (1 - A.mean) : A.variance;
  let vb = rate ? B.mean * (1 - B.mean) : B.variance;
  // Kleine Gruppen haben oft zufällig keine Streuung (z. B. 10 von 10 Tagen trainiert) – dann sähe
  // alles „sicher“ aus. Vorsichtiger: mindestens die Streuung aller Tage beider Gruppen zusammen.
  const all = meanVar([...g.a, ...g.b]);
  const v = rate ? all.mean * (1 - all.mean) : all.variance;
  va = Math.max(va, v);
  vb = Math.max(vb, v);
  return { diff: A.mean - B.mean, se: Math.sqrt(va / na + vb / nb), w: 1 / (1 / na + 1 / nb) };
}

/**
 * Vergleich zweier Gruppen. Standardmäßig getrennt nach „Ergebnistag ist Wochenende oder nicht“
 * und dann gewichtet zusammengefasst – sonst sehen z. B. Pausentage (oft Samstag, danach
 * Sonntag mit langem Schlaf) besser aus, als sie sind.
 */
function evaluate(rows: readonly DayRow[], s: Spec, early: boolean): Effect | null {
  const metric = s.metric ?? OUT[s.kind];
  const shift = s.shift ?? 0;
  const strata: [Group, Group] = [
    { a: [], b: [] },
    { a: [], b: [] },
  ];
  rows.forEach((_, i) => {
    const inA = s.a(rows, i);
    const inB = !inA && s.b(rows, i);
    if (!inA && !inB) return;
    const out = rows[i + shift];
    if (!out) return;
    const v = metric(out);
    if (v === null) return;
    // Frühphase: zu wenige Tage, um Wochenende und Woche getrennt zu rechnen
    const g = strata[!early && !s.raw && out.weekday >= 6 ? 1 : 0];
    (inA ? g.a : g.b).push(v);
  });
  const rate = s.kind === 'rate';
  const minGroup = early ? EARLY_MIN_GROUP : MIN_GROUP;
  const used = strata.filter((g) => g.a.length >= (early ? 1 : 2) && g.b.length >= (early ? 1 : 2));
  const nA = used.reduce((n, g) => n + g.a.length, 0);
  const nB = used.reduce((n, g) => n + g.b.length, 0);
  if (nA < minGroup || nB < minGroup) return null;

  const parts = used.map((g) => stratum(g, rate));
  const wSum = parts.reduce((x, p) => x + p.w, 0);
  const diff = parts.reduce((x, p) => x + p.w * p.diff, 0) / wSum;
  const se = Math.sqrt(parts.reduce((x, p) => x + p.w * p.w * p.se * p.se, 0)) / wSum;
  const z = se > 0 ? Math.abs(diff) / se : diff === 0 ? 0 : 10;
  const a = meanVar(used.flatMap((g) => g.a)).mean;
  // Vergleichswert passend zum bereinigten Unterschied
  const b = a - diff;
  const effect = s.kind === 'volume' ? (b > 0 ? diff / b : 0) : diff;
  // Anteile im Satz: die tatsächlich gezählten Werte beider Gruppen (immer 0–100 %)
  const pct = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100);
  const bRaw = meanVar(used.flatMap((g) => g.b)).mean;
  const text = s.custom
    ? s.custom(effect, a, bRaw)
    : rate
      ? `${s.intro} ziehst du dein Training an ${pct(a)} % der Tage durch, ${s.versus.replace(/^als /, '')} an ${pct(bRaw)} %.`
      : `${s.intro} ${phrase(s.kind, effect, a, b)} ${s.versus}.`;
  return { id: s.id, family: s.family, topic: s.topic, kind: s.kind, label: s.label, effect, a, b, nA, nB, z, text, unit: s.unit, ...(early ? { early: true as const } : {}) };
}

/**
 * Einheiten, die fast immer am selben Tag vorkommen (z. B. Beine und Bauch), lassen sich nicht trennen:
 * Bei gleicher Frage bleibt nur die mit dem größeren Unterschied.
 */
function dropShadowed(effects: Effect[], rows: readonly DayRow[], unitName: (id: string) => string): Effect[] {
  const days = new Map<string, Set<string>>();
  for (const r of rows) for (const u of r.units) (days.get(u) ?? days.set(u, new Set()).get(u)!).add(r.date);
  const together = (u: string, v: string) => {
    const du = days.get(u);
    const dv = days.get(v);
    if (!du || !dv) return false;
    let both = 0;
    for (const d of du) if (dv.has(d)) both++;
    return both / Math.min(du.size, dv.size) >= 0.7;
  };
  const question = (e: Effect) => (e.unit ? e.id.replace(e.unit, '') : e.id);
  const partners = (e: Effect) =>
    effects.filter((o) => o !== e && o.unit && e.unit && o.unit !== e.unit && question(o) === question(e) && together(e.unit, o.unit));
  return effects.flatMap((e) => {
    if (!e.unit) return [e];
    const others = partners(e);
    if (others.some((o) => Math.abs(o.effect) > Math.abs(e.effect))) return [];
    if (others.length === 0) return [e];
    const names = others.map((o) => unitName(o.unit!)).join(' und ');
    return [{ ...e, label: `${e.label} (+ ${names})`, text: e.text.replace(/\.$/, ` (oft zusammen mit ${names}).`) }];
  });
}

/** Alle berechenbaren Unterschiede (auch unsichere) – Grundlage für Diagramme. */
export function allEffects(rows: readonly DayRow[], ctx: PatternContext): Effect[] {
  return dropShadowed(
    specs(rows, ctx).flatMap((s) => evaluate(rows, s, ctx.early ?? isEarly(rows)) ?? []),
    rows,
    ctx.unitName,
  );
}

/** Spürbar und vermutlich kein Zufall? */
export function isReliable(e: Effect): boolean {
  return e.z >= (e.early ? EARLY_Z_MIN : Z_MIN) && Math.abs(e.effect) >= MIN_EFFECT[e.kind];
}

export function confidenceOf(e: Effect): Confidence {
  const n = Math.min(e.nA, e.nB);
  if (e.early) return 'eindruck';
  if (e.z >= 3 && n >= 15) return 'deutlich';
  if (n < 10) return 'hinweis';
  return 'wahrscheinlich';
}

/** Rangfolge: Sicherheit mal Größe (Größe gedeckelt, damit Ausreißer nicht alles dominieren). */
function rank(e: Effect): number {
  return Math.min(e.z, 6) * Math.min(Math.abs(e.effect) / MIN_EFFECT[e.kind], 3);
}

/**
 * Die wichtigsten Muster: verlässlich, je Familie höchstens eines,
 * je Thema höchstens `perTopic`, insgesamt höchstens `limit`.
 */
export function topPatterns(effects: readonly Effect[], limit = 5, perTopic = 2): Pattern[] {
  const reliable = effects.filter(isReliable).sort((x, y) => rank(y) - rank(x));
  const families = new Set<string>();
  const topics = new Map<PatternTopic, number>();
  const out: Pattern[] = [];
  const take = (e: Effect) => {
    families.add(e.family);
    topics.set(e.topic, (topics.get(e.topic) ?? 0) + 1);
    out.push({ ...e, confidence: confidenceOf(e) });
  };
  for (const e of reliable) {
    if (out.length >= limit) break;
    if (families.has(e.family) || (topics.get(e.topic) ?? 0) >= perTopic) continue;
    take(e);
  }
  // Noch Platz (z. B. ein Thema ohne Muster): Themen-Grenze lockern, Familien bleiben einzeln.
  for (const e of reliable) {
    if (out.length >= limit) break;
    if (!families.has(e.family)) take(e);
  }
  return out;
}

/** Anzahl verlässlicher Muster (je Familie eines) – „aus N gefundenen“. */
export function reliableCount(effects: readonly Effect[]): number {
  return new Set(effects.filter(isReliable).map((e) => e.family)).size;
}

/** Wirkungen auf eine Größe für ein Diagramm: größte zuerst, höchstens `limit`. */
export function effectsFor(effects: readonly Effect[], pick: (e: Effect) => boolean, limit = 7): Effect[] {
  return effects
    .filter(pick)
    .sort((x, y) => Math.abs(y.effect) / MIN_EFFECT[y.kind] - Math.abs(x.effect) / MIN_EFFECT[x.kind])
    .slice(0, limit);
}

/* ---------- Diagramm-Daten ---------- */

export const SCORE_SLEEP_BUCKETS: ReadonlyArray<[string, (h: number) => boolean]> = [
  ['< 6 h', (h) => h < 6],
  ['6–7 h', (h) => h >= 6 && h < 7],
  ['7–8 h', (h) => h >= 7 && h < 8],
  ['8–9 h', (h) => h >= 8 && h < 9],
  ['9–10 h', (h) => h >= 9 && h <= 10],
  ['> 10 h', (h) => h > 10],
];

/** Durchschnittlicher Befindens-Wert je Schlafdauer. */
export function scoreBySleep(rows: readonly DayRow[]): Array<{ label: string; avg: number | null; n: number }> {
  return SCORE_SLEEP_BUCKETS.map(([label, test]) => {
    const xs = rows.filter((r) => r.sleep !== null && r.score !== null && test(r.sleep)).map((r) => r.score!);
    return { label, avg: xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null, n: xs.length };
  });
}

/** Gleitender 7-Tage-Schnitt des Befindens-Werts (nur Tage mit Wert; mindestens 3 im Fenster). */
export function scoreTrend(rows: readonly DayRow[]): Array<{ date: string; score: number; avg7: number | null }> {
  return rows.flatMap((r, i) => {
    if (r.score === null) return [];
    const win = rows.slice(Math.max(0, i - 6), i + 1).flatMap((x) => (x.score === null ? [] : [x.score]));
    return [{ date: r.date, score: r.score, avg7: win.length >= 3 ? win.reduce((s, x) => s + x, 0) / win.length : null }];
  });
}

/** Vergleich der letzten 30 Tage mit den 30 davor (nur Tage mit Wert). */
export function scoreChange(rows: readonly DayRow[]): { recent: number; before: number; diff: number } | null {
  const n = rows.length;
  if (n < 60) return null;
  const avg = (list: readonly DayRow[]) => {
    const xs = list.flatMap((r) => (r.score === null ? [] : [r.score]));
    return xs.length >= 10 ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
  };
  const recent = avg(rows.slice(n - 30));
  const before = avg(rows.slice(n - 60, n - 30));
  if (recent === null || before === null) return null;
  return { recent, before, diff: recent - before };
}

