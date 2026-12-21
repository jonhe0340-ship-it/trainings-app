import { addDays, isoWeekday } from './dates';
import type { DateKey, DayNote, Entry, Run, SkipReason, UnitKind, Workout } from './types';
import { findRecords, workoutDuration, workoutVolume } from './workouts';

/*
 * Befinden und Training: Zusammenhänge zwischen Schlaf, Stimmung, Energie und Training.
 * Reine Funktionen, alles wird aus den Daten berechnet. Wichtig für die Anzeige:
 * Ein Zusammenhang heißt nicht, dass das eine das andere verursacht.
 *
 * Kranktage (ganzer Tag krank/verletzt) zählen nicht als „ohne Training“ bzw. „Pause“,
 * sonst verfälschen sie die Vergleiche. Sie haben einen eigenen Vergleich.
 */

export type Metric = 'sleep' | 'mood' | 'energy';
export const METRICS: readonly Metric[] = ['sleep', 'mood', 'energy'];
export const METRIC_LABELS: Record<Metric, string> = { sleep: 'Schlaf', mood: 'Stimmung', energy: 'Energie' };

/** Mindestanzahl Tage, ab der ein Vergleich oder Zusammenhang angezeigt wird. */
export const MIN_N = 5;

/** Alles, was an einem Tag passiert ist. */
export interface DayRow {
  date: DateKey;
  /** 1 = Montag … 7 = Sonntag */
  weekday: number;
  sleep: number | null;
  mood: number | null;
  energy: number | null;
  /** Ganzer Tag krank oder verletzt (und nicht trainiert). */
  sick: boolean;
  trained: boolean;
  unitsDone: number;
  kraft: boolean;
  cardio: boolean;
  /** Volumen aller fertigen Krafttrainings (kg). */
  volume: number;
  /** Abgehakte Arbeitssätze. */
  sets: number;
  /** Trainingszeit Kraft in Minuten. */
  minutes: number;
  runKm: number;
  /** Durchschnittspace aller Läufe des Tages (s/km) oder `null`. */
  pace: number | null;
  /** Neue Übungsrekorde an diesem Tag. */
  records: number;
  skipReasons: SkipReason[];
}

export interface WellbeingInput {
  from: DateKey;
  to: DateKey;
  notes: readonly DayNote[];
  entries: readonly Entry[];
  workouts: readonly Workout[];
  runs: readonly Run[];
  kindOf: (unitTypeId: string) => UnitKind | undefined;
}

/** Ein Wert je Tag von `from` bis `to`. Fehlt die Tagesnotiz, gelten Schlaf/Energie aus einem Training des Tages. */
export function buildDays(input: WellbeingInput): DayRow[] {
  const notes = new Map(input.notes.map((n) => [n.date, n]));
  const rows = new Map<DateKey, DayRow>();
  for (let d = input.from; d <= input.to; d = addDays(d, 1)) {
    const n = notes.get(d);
    rows.set(d, {
      date: d,
      weekday: isoWeekday(d),
      sleep: n?.sleepHours ?? null,
      mood: n?.mood ?? null,
      energy: n?.energy ?? null,
      sick: n?.sick !== undefined,
      trained: false,
      unitsDone: 0,
      kraft: false,
      cardio: false,
      volume: 0,
      sets: 0,
      minutes: 0,
      runKm: 0,
      pace: null,
      records: 0,
      skipReasons: [],
    });
  }
  for (const e of input.entries) {
    const row = rows.get(e.date);
    if (!row) continue;
    if (e.status === 'done') {
      row.trained = true;
      row.unitsDone += 1;
      const kind = input.kindOf(e.unitTypeId);
      if (kind === 'kraft') row.kraft = true;
      if (kind === 'lauf') row.cardio = true;
    } else if (e.reason) {
      row.skipReasons.push(e.reason);
    }
  }
  for (const w of input.workouts) {
    const row = rows.get(w.date);
    if (!row || w.status !== 'done') continue;
    row.volume += workoutVolume(w);
    row.sets += w.exercises.reduce((sum, ex) => sum + ex.sets.filter((s) => s.done && !s.warmup).length, 0);
    row.minutes += Math.round(workoutDuration(w, w.endedAt ?? w.startedAt) / 60000);
    row.records += findRecords(w, input.workouts).length;
    // Ersatzwerte aus dem Training, wenn der Tag nicht bewertet wurde
    if (row.sleep === null && typeof w.sleepHours === 'number') row.sleep = w.sleepHours;
    if (row.energy === null && typeof w.energy === 'number') row.energy = w.energy;
  }
  const runTime = new Map<DateKey, number>();
  for (const r of input.runs) {
    const row = rows.get(r.date);
    if (!row) continue;
    row.runKm += r.distanceKm;
    runTime.set(r.date, (runTime.get(r.date) ?? 0) + r.durationSec);
  }
  for (const [date, sec] of runTime) {
    const row = rows.get(date)!;
    if (row.runKm > 0) row.pace = Math.round(sec / row.runKm);
  }
  // Wer trainiert hat, war nicht „krank zu Hause“.
  for (const row of rows.values()) if (row.trained) row.sick = false;
  return [...rows.values()];
}

/* ---------- Statistik-Grundlagen ---------- */

export function mean(values: readonly number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Pearson-Korrelation; `null` bei weniger als 3 Paaren oder ohne Streuung. */
export function pearson(xs: readonly number[], ys: readonly number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;
  const mx = mean(xs.slice(0, n))!;
  const my = mean(ys.slice(0, n))!;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}

export type Strength = 'keiner' | 'schwach' | 'mittel' | 'stark';

export function strengthOf(r: number): Strength {
  const a = Math.abs(r);
  if (a < 0.1) return 'keiner';
  if (a < 0.3) return 'schwach';
  if (a < 0.5) return 'mittel';
  return 'stark';
}

const value = (row: DayRow, m: Metric): number | null => row[m];

/* ---------- Überblick ---------- */

export interface MetricSummary {
  metric: Metric;
  avg: number | null;
  /** Durchschnitt im gleich langen Zeitraum davor. */
  previousAvg: number | null;
  n: number;
}

/** Durchschnitt je Wert im Zeitraum und im Zeitraum davor (gleich lang). */
export function summarize(rows: readonly DayRow[], previous: readonly DayRow[]): MetricSummary[] {
  return METRICS.map((metric) => {
    const now = rows.flatMap((r) => value(r, metric) ?? []);
    const before = previous.flatMap((r) => value(r, metric) ?? []);
    return { metric, avg: mean(now), previousAvg: mean(before), n: now.length };
  });
}

/** Wie viele Tage bewertet wurden (mindestens ein Wert). */
export function ratedDays(rows: readonly DayRow[]): number {
  return rows.filter((r) => r.sleep !== null || r.mood !== null || r.energy !== null).length;
}

/* ---------- Gruppen vergleichen ---------- */

export interface GroupStat {
  label: string;
  avg: number | null;
  n: number;
}

export interface Comparison {
  metric: Metric;
  groups: GroupStat[];
}

function group(label: string, rows: readonly DayRow[], metric: Metric): GroupStat {
  const vals = rows.flatMap((r) => value(r, metric) ?? []);
  return { label, avg: mean(vals), n: vals.length };
}

/** Am selben Tag: Trainingstage gegen Tage ohne Training. */
export function trainingVsRest(rows: readonly DayRow[]): Comparison[] {
  return METRICS.map((metric) => ({
    metric,
    groups: [group('Mit Training', rows.filter((r) => r.trained), metric), group('Ohne Training', rows.filter((r) => !r.trained && !r.sick), metric)],
  }));
}

/** Am Tag danach: nach Training gegen nach einem Tag ohne Training (Schlaf = die Nacht danach). */
export function nextDay(rows: readonly DayRow[]): Comparison[] {
  const pairs = rows.slice(1).map((r, i) => ({ before: rows[i], after: r }));
  return METRICS.map((metric) => ({
    metric,
    groups: [
      group('Nach Training', pairs.filter((p) => p.before.trained).map((p) => p.after), metric),
      group('Nach Pause', pairs.filter((p) => !p.before.trained && !p.before.sick).map((p) => p.after), metric),
    ],
  }));
}

/** Am selben Tag nach Art: nur Kraft, nur Cardio, beides, kein Training. */
export function byKind(rows: readonly DayRow[]): Comparison[] {
  const kinds: Array<[string, (r: DayRow) => boolean]> = [
    ['Nur Kraft', (r) => r.kraft && !r.cardio],
    ['Nur Cardio', (r) => r.cardio && !r.kraft],
    ['Kraft + Cardio', (r) => r.kraft && r.cardio],
    ['Kein Training', (r) => !r.trained && !r.sick],
  ];
  return METRICS.map((metric) => ({ metric, groups: kinds.map(([label, f]) => group(label, rows.filter(f), metric)) }));
}

/** Am Tag nach Kraft, nach Cardio, nach Pause. */
export function nextDayByKind(rows: readonly DayRow[]): Comparison[] {
  const pairs = rows.slice(1).map((r, i) => ({ before: rows[i], after: r }));
  const kinds: Array<[string, (r: DayRow) => boolean]> = [
    ['Nach Kraft', (r) => r.kraft],
    ['Nach Cardio', (r) => r.cardio],
    ['Nach Pause', (r) => !r.trained && !r.sick],
  ];
  return METRICS.map((metric) => ({
    metric,
    groups: kinds.map(([label, f]) => group(label, pairs.filter((p) => f(p.before)).map((p) => p.after), metric)),
  }));
}

/** Kranktage gegen gesunde Tage. */
export function sickDaysComparison(rows: readonly DayRow[]): Comparison[] {
  return METRICS.map((metric) => ({
    metric,
    groups: [group('Krank/verletzt', rows.filter((r) => r.sick), metric), group('Gesund', rows.filter((r) => !r.sick), metric)],
  }));
}

/** Trainingstage mit neuem Rekord gegen andere Trainingstage. */
export function recordDays(rows: readonly DayRow[]): Comparison[] {
  const trained = rows.filter((r) => r.kraft);
  return METRICS.map((metric) => ({
    metric,
    groups: [group('Mit Rekord', trained.filter((r) => r.records > 0), metric), group('Ohne Rekord', trained.filter((r) => r.records === 0), metric)],
  }));
}

/* ---------- Stufen (Schlaf in Stunden, Stimmung/Energie 1–5) ---------- */

export interface LevelRow {
  label: string;
  n: number;
  /** Anteil der Tage mit Training (0–1). */
  trainingRate: number | null;
  /** Anteil der Tage mit übersprungener Einheit (ohne Krank/Verletzt). */
  skipRate: number | null;
  avgVolume: number | null;
  avgSets: number | null;
  avgPace: number | null;
  avgMood: number | null;
  avgEnergy: number | null;
  avgSleep: number | null;
  recordRate: number | null;
}

const EXCUSED: readonly SkipReason[] = ['krank', 'verletzt'];

function levelRow(label: string, rows: readonly DayRow[]): LevelRow {
  const n = rows.length;
  const kraft = rows.filter((r) => r.volume > 0);
  const runs = rows.filter((r) => r.pace !== null);
  const avgOf = (list: readonly DayRow[], f: (r: DayRow) => number | null) => mean(list.flatMap((r) => f(r) ?? []));
  return {
    label,
    n,
    trainingRate: n ? rows.filter((r) => r.trained).length / n : null,
    skipRate: n ? rows.filter((r) => r.skipReasons.some((s) => !EXCUSED.includes(s))).length / n : null,
    avgVolume: avgOf(kraft, (r) => r.volume),
    avgSets: avgOf(kraft, (r) => r.sets),
    avgPace: avgOf(runs, (r) => r.pace),
    avgMood: avgOf(rows, (r) => r.mood),
    avgEnergy: avgOf(rows, (r) => r.energy),
    avgSleep: avgOf(rows, (r) => r.sleep),
    recordRate: kraft.length ? kraft.filter((r) => r.records > 0).length / kraft.length : null,
  };
}

export const SLEEP_BUCKETS: ReadonlyArray<[string, (h: number) => boolean]> = [
  ['unter 6 h', (h) => h < 6],
  ['6–7 h', (h) => h >= 6 && h < 7],
  ['7–8 h', (h) => h >= 7 && h < 8],
  ['8 h und mehr', (h) => h >= 8],
];

/** Was passiert bei wie viel Schlaf? */
export function bySleep(rows: readonly DayRow[]): LevelRow[] {
  return SLEEP_BUCKETS.map(([label, f]) => levelRow(label, rows.filter((r) => !r.sick && r.sleep !== null && f(r.sleep))));
}

/** Was passiert bei Stimmung bzw. Energie 1–5? */
export function byRating(rows: readonly DayRow[], metric: 'mood' | 'energy'): LevelRow[] {
  return [1, 2, 3, 4, 5].map((v) => levelRow(String(v), rows.filter((r) => !r.sick && r[metric] === v)));
}

/* ---------- Wochentage und Gründe ---------- */

export const WEEKDAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function byWeekday(rows: readonly DayRow[]): LevelRow[] {
  return WEEKDAY_NAMES.map((label, i) => levelRow(label, rows.filter((r) => !r.sick && r.weekday === i + 1)));
}

/** Befinden an Tagen, an denen mit diesem Grund übersprungen wurde. */
export function bySkipReason(rows: readonly DayRow[]): Array<{ reason: SkipReason; row: LevelRow }> {
  const reasons = [...new Set(rows.flatMap((r) => r.skipReasons))];
  return reasons
    .map((reason) => ({ reason, row: levelRow(reason, rows.filter((r) => r.skipReasons.includes(reason))) }))
    .sort((a, b) => b.row.n - a.row.n);
}

/* ---------- Zusammenhänge ---------- */

export interface Correlation {
  id: string;
  /** Was mit was verglichen wird, z. B. „Schlaf ↔ Energie“. */
  title: string;
  /** Erklärung, welche Tage zählen. */
  basis: string;
  r: number | null;
  n: number;
  /** Satz zur Richtung, wenn r positiv bzw. negativ ist. */
  positive: string;
  negative: string;
}

type Pick = (rows: readonly DayRow[], i: number) => number | null;

const today = (f: (r: DayRow) => number | null): Pick => (rows, i) => f(rows[i]);
const yesterday = (f: (r: DayRow) => number | null): Pick => (rows, i) => (i > 0 ? f(rows[i - 1]) : null);
/** Summe der letzten `days` Tage vor heute (ohne heute). */
const lastDays = (days: number, f: (r: DayRow) => number | null): Pick => (rows, i) => {
  if (i < days) return null;
  let sum = 0;
  for (let k = i - days; k < i; k++) sum += f(rows[k]) ?? 0;
  return sum;
};

function correlate(rows: readonly DayRow[], x: Pick, y: Pick): { r: number | null; n: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  rows.forEach((_, i) => {
    const a = x(rows, i);
    const b = y(rows, i);
    if (a !== null && b !== null) {
      xs.push(a);
      ys.push(b);
    }
  });
  return { r: xs.length >= MIN_N ? pearson(xs, ys) : null, n: xs.length };
}

const vol = (r: DayRow) => (r.volume > 0 ? r.volume : null);
const pace = (r: DayRow) => r.pace;
/** 1 = trainiert, 0 = nicht trainiert; Kranktage zählen nicht (`null`). */
const trained = (r: DayRow) => (r.sick ? null : r.trained ? 1 : 0);

interface Spec {
  id: string;
  title: string;
  basis: string;
  x: Pick;
  y: Pick;
  positive: string;
  negative: string;
}

const SPECS: readonly Spec[] = [
  { id: 'sleep-energy', title: 'Schlaf ↔ Energie', basis: 'gleicher Tag', x: today((r) => r.sleep), y: today((r) => r.energy), positive: 'Mehr Schlaf geht mit mehr Energie einher.', negative: 'Mehr Schlaf geht mit weniger Energie einher.' },
  { id: 'sleep-mood', title: 'Schlaf ↔ Stimmung', basis: 'gleicher Tag', x: today((r) => r.sleep), y: today((r) => r.mood), positive: 'Mehr Schlaf geht mit besserer Stimmung einher.', negative: 'Mehr Schlaf geht mit schlechterer Stimmung einher.' },
  { id: 'energy-mood', title: 'Energie ↔ Stimmung', basis: 'gleicher Tag', x: today((r) => r.energy), y: today((r) => r.mood), positive: 'Mit mehr Energie ist auch die Stimmung besser.', negative: 'Mit mehr Energie ist die Stimmung schlechter.' },
  { id: 'sleep-trained', title: 'Schlaf ↔ trainiert', basis: 'alle Tage', x: today((r) => r.sleep), y: today(trained), positive: 'Nach mehr Schlaf trainierst du häufiger.', negative: 'Nach mehr Schlaf trainierst du seltener.' },
  { id: 'energy-trained', title: 'Energie ↔ trainiert', basis: 'alle Tage', x: today((r) => r.energy), y: today(trained), positive: 'Mit mehr Energie trainierst du häufiger.', negative: 'Mit mehr Energie trainierst du seltener.' },
  { id: 'mood-trained', title: 'Stimmung ↔ trainiert', basis: 'alle Tage', x: today((r) => r.mood), y: today(trained), positive: 'An Tagen mit Training ist deine Stimmung besser.', negative: 'An Tagen mit Training ist deine Stimmung schlechter.' },
  { id: 'sleep-volume', title: 'Schlaf ↔ Volumen', basis: 'Tage mit Krafttraining', x: today((r) => r.sleep), y: today(vol), positive: 'Nach mehr Schlaf bewegst du mehr Gewicht.', negative: 'Nach mehr Schlaf bewegst du weniger Gewicht.' },
  { id: 'energy-volume', title: 'Energie ↔ Volumen', basis: 'Tage mit Krafttraining', x: today((r) => r.energy), y: today(vol), positive: 'Mit mehr Energie bewegst du mehr Gewicht.', negative: 'Mit mehr Energie bewegst du weniger Gewicht.' },
  { id: 'mood-volume', title: 'Stimmung ↔ Volumen', basis: 'Tage mit Krafttraining', x: today((r) => r.mood), y: today(vol), positive: 'Mit besserer Stimmung bewegst du mehr Gewicht.', negative: 'Mit besserer Stimmung bewegst du weniger Gewicht.' },
  { id: 'energy-minutes', title: 'Energie ↔ Trainingsdauer', basis: 'Tage mit Krafttraining', x: today((r) => r.energy), y: today((r) => (r.minutes > 0 ? r.minutes : null)), positive: 'Mit mehr Energie trainierst du länger.', negative: 'Mit mehr Energie trainierst du kürzer.' },
  // Pace: kleiner = schneller. Negatives r heißt also „schneller“.
  { id: 'sleep-pace', title: 'Schlaf ↔ Pace', basis: 'Tage mit Lauf', x: today((r) => r.sleep), y: today(pace), positive: 'Nach mehr Schlaf läufst du langsamer.', negative: 'Nach mehr Schlaf läufst du schneller.' },
  { id: 'energy-pace', title: 'Energie ↔ Pace', basis: 'Tage mit Lauf', x: today((r) => r.energy), y: today(pace), positive: 'Mit mehr Energie läufst du langsamer.', negative: 'Mit mehr Energie läufst du schneller.' },
  { id: 'trained-energy-next', title: 'Training gestern ↔ Energie heute', basis: 'aufeinanderfolgende Tage', x: yesterday(trained), y: today((r) => r.energy), positive: 'Nach einem Trainingstag hast du mehr Energie.', negative: 'Nach einem Trainingstag hast du weniger Energie.' },
  { id: 'trained-mood-next', title: 'Training gestern ↔ Stimmung heute', basis: 'aufeinanderfolgende Tage', x: yesterday(trained), y: today((r) => r.mood), positive: 'Nach einem Trainingstag ist deine Stimmung besser.', negative: 'Nach einem Trainingstag ist deine Stimmung schlechter.' },
  { id: 'trained-sleep-next', title: 'Training ↔ Schlaf in der Nacht danach', basis: 'aufeinanderfolgende Tage', x: yesterday(trained), y: today((r) => r.sleep), positive: 'Nach einem Trainingstag schläfst du länger.', negative: 'Nach einem Trainingstag schläfst du kürzer.' },
  { id: 'volume-energy-next', title: 'Volumen gestern ↔ Energie heute', basis: 'Tage nach Krafttraining', x: yesterday(vol), y: today((r) => r.energy), positive: 'Nach viel Volumen hast du am nächsten Tag mehr Energie.', negative: 'Nach viel Volumen hast du am nächsten Tag weniger Energie.' },
  { id: 'load3-energy', title: 'Trainingstage der letzten 3 Tage ↔ Energie', basis: 'Belastung vor dem Tag', x: lastDays(3, trained), y: today((r) => r.energy), positive: 'Je mehr du in den 3 Tagen davor trainiert hast, desto mehr Energie hast du.', negative: 'Je mehr du in den 3 Tagen davor trainiert hast, desto weniger Energie hast du.' },
  { id: 'load7-mood', title: 'Trainingstage der letzten 7 Tage ↔ Stimmung', basis: 'Belastung vor dem Tag', x: lastDays(7, trained), y: today((r) => r.mood), positive: 'Je mehr du in der Woche davor trainiert hast, desto besser ist deine Stimmung.', negative: 'Je mehr du in der Woche davor trainiert hast, desto schlechter ist deine Stimmung.' },
  { id: 'sleep-energy-next', title: 'Schlaf ↔ Energie am Folgetag', basis: 'aufeinanderfolgende Tage', x: yesterday((r) => r.sleep), y: today((r) => r.energy), positive: 'Guter Schlaf wirkt bis in den nächsten Tag: mehr Energie.', negative: 'Nach mehr Schlaf ist die Energie am Folgetag geringer.' },
];

export function correlations(rows: readonly DayRow[]): Correlation[] {
  return SPECS.map((s) => {
    const { r, n } = correlate(rows, s.x, s.y);
    return { id: s.id, title: s.title, basis: s.basis, r, n, positive: s.positive, negative: s.negative };
  });
}

/* ---------- Erkenntnisse in Sätzen ---------- */

export interface Insight {
  text: string;
  /** Für die Reihenfolge: je größer, desto deutlicher. */
  weight: number;
  n: number;
}

const fmt1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** „0,42“ bzw. „−0,35“ */
export function formatR(r: number): string {
  return fmt2.format(r).replace('-', '−');
}

export const STRENGTH_ADJ: Record<Strength, string> = { keiner: 'kein', schwach: 'schwacher', mittel: 'mittlerer', stark: 'starker' };

function metricValue(metric: Metric, v: number): string {
  return metric === 'sleep' ? `${fmt1.format(v)} h` : fmt1.format(v);
}

/** Die deutlichsten Unterschiede und Zusammenhänge als Sätze, wichtigste zuerst. */
export function insights(rows: readonly DayRow[]): Insight[] {
  const out: Insight[] = [];
  const compare = (list: Comparison[], intro: string, aLabel: string, bLabel: string) => {
    for (const c of list) {
      const [a, b] = c.groups;
      if (a.avg === null || b.avg === null || a.n < MIN_N || b.n < MIN_N) continue;
      const diff = a.avg - b.avg;
      const scale = c.metric === 'sleep' ? 0.5 : 0.4; // ab hier ist ein Unterschied spürbar
      if (Math.abs(diff) < scale) continue;
      const word = diff > 0 ? 'höher' : 'niedriger';
      out.push({
        text: `${intro} ist dein Wert für ${METRIC_LABELS[c.metric]} im Schnitt ${metricValue(c.metric, Math.abs(diff))} ${word} (${metricValue(c.metric, a.avg)} ${aLabel} gegenüber ${metricValue(c.metric, b.avg)} ${bLabel}; ${a.n} und ${b.n} Tage).`,
        weight: Math.abs(diff) / scale,
        n: a.n + b.n,
      });
    }
  };
  compare(trainingVsRest(rows), 'An Trainingstagen', 'mit', 'ohne Training');
  compare(nextDay(rows), 'Am Tag nach einem Training', 'danach', 'nach Pausentagen');
  compare(recordDays(rows), 'An Tagen mit neuem Rekord', 'mit', 'ohne Rekord');
  compare(sickDaysComparison(rows), 'An Kranktagen', 'krank', 'gesund');

  for (const c of correlations(rows)) {
    if (c.r === null || Math.abs(c.r) < 0.3 || c.n < 7) continue;
    out.push({
      text: `${c.r > 0 ? c.positive : c.negative} (${STRENGTH_ADJ[strengthOf(c.r)]} Zusammenhang, r = ${formatR(c.r)}, ${c.n} Tage)`,
      weight: Math.abs(c.r) * 3,
      n: c.n,
    });
  }

  const sleep = bySleep(rows).filter((b) => b.n >= MIN_N && b.trainingRate !== null);
  if (sleep.length >= 2) {
    const best = sleep.reduce((a, b) => (b.trainingRate! > a.trainingRate! ? b : a));
    const worst = sleep.reduce((a, b) => (b.trainingRate! < a.trainingRate! ? b : a));
    const gap = best.trainingRate! - worst.trainingRate!;
    if (gap >= 0.2) {
      out.push({
        text: `Mit ${best.label} Schlaf trainierst du an ${Math.round(best.trainingRate! * 100)} % der Tage, mit ${worst.label} nur an ${Math.round(worst.trainingRate! * 100)} %.`,
        weight: gap * 4,
        n: best.n + worst.n,
      });
    }
  }
  return out.sort((a, b) => b.weight - a.weight);
}
