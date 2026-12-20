import { addDays, diffDays, formatDayMonth, keyToUtc } from '../../domain/dates';
import type { DateKey, DayNote, Entry, Run, Workout } from '../../domain/types';
import type { Correlation, DayRow, Metric } from '../../domain/wellbeing';

/*
 * Kleine, reine Hilfen für die Seite „Befinden“: Zeitraum, Zahlenformat, Sortierung.
 * Die eigentliche Statistik steckt in src/domain/wellbeing.ts.
 */

export type BfPeriod = '30' | '90' | '365' | 'alles';

export const BF_PERIODS: ReadonlyArray<{ value: BfPeriod; label: string }> = [
  { value: '30', label: '30 Tage' },
  { value: '90', label: '90 Tage' },
  { value: '365', label: '1 Jahr' },
  { value: 'alles', label: 'Alles' },
];

export interface Range {
  from: DateKey;
  to: DateKey;
  /** Gleich langer Zeitraum direkt davor. */
  prevFrom: DateKey;
  prevTo: DateKey;
  days: number;
}

/** Zeitraum bis heute; „Alles“ beginnt am ersten Tag mit Daten (ohne Daten: heute). */
export function rangeFor(period: BfPeriod, today: DateKey, firstDate: DateKey | null): Range {
  let from: DateKey;
  if (period === 'alles') from = firstDate && firstDate < today ? firstDate : today;
  else from = addDays(today, -(Number(period) - 1));
  const days = diffDays(from, today) + 1;
  return { from, to: today, prevFrom: addDays(from, -days), prevTo: addDays(from, -1), days };
}

/** Frühester Tag mit Tagesnotiz, Eintrag, Training oder Lauf. */
export function firstDataDate(data: {
  notes: readonly DayNote[];
  entries: readonly Entry[];
  workouts: readonly Workout[];
  runs: readonly Run[];
}): DateKey | null {
  let first: DateKey | null = null;
  const take = (d: DateKey) => {
    if (first === null || d < first) first = d;
  };
  data.notes.forEach((n) => take(n.date));
  data.entries.forEach((e) => take(e.date));
  data.workouts.forEach((w) => w.status === 'done' && take(w.date));
  data.runs.forEach((r) => take(r.date));
  return first;
}

/** Gibt es überhaupt irgendeine Bewertung (Tagesnotiz oder Schlaf/Energie im Training)? */
export function hasAnyRating(notes: readonly DayNote[], workouts: readonly Workout[]): boolean {
  const num = (v: unknown) => typeof v === 'number';
  return (
    notes.some((n) => num(n.sleepHours) || num(n.mood) || num(n.energy)) ||
    workouts.some((w) => num(w.sleepHours) || num(w.energy))
  );
}

/* ---------- Zahlen ---------- */

const fmt0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 3.456 → „3,5“ */
export function formatOne(v: number): string {
  return fmt1.format(v).replace('-', '−');
}

/** Wert mit Einheit: Schlaf „7,2 h“, sonst „3,8“. */
export function formatMetricValue(metric: Metric, v: number | null): string {
  if (v === null) return '–';
  return metric === 'sleep' ? `${formatOne(v)} h` : formatOne(v);
}

/** Veränderung mit Vorzeichen: „+0,3“, „−0,3“, „±0,0“. */
export function formatDelta(diff: number): string {
  const rounded = Math.round(diff * 10) / 10;
  if (rounded === 0) return '±0,0';
  return `${rounded > 0 ? '+' : '−'}${fmt1.format(Math.abs(rounded))}`;
}

export type Trend = 'up' | 'down' | 'flat';

export function trendOf(diff: number): Trend {
  const rounded = Math.round(diff * 10) / 10;
  return rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';
}

/** 0,456 → „46 %“ */
export function formatPercent(rate: number | null): string {
  return rate === null ? '–' : `${fmt0.format(Math.round(rate * 100))} %`;
}

/** 12345,6 → „12.346 kg“ */
export function formatKg(v: number | null): string {
  return v === null ? '–' : `${fmt0.format(Math.round(v))} kg`;
}

export function formatAvg(v: number | null): string {
  return v === null ? '–' : formatOne(v);
}

/** „1 Tag“ / „5 Tage“ */
export function daysText(n: number): string {
  return `${n} ${n === 1 ? 'Tag' : 'Tage'}`;
}

/* ---------- Zusammenhänge ---------- */

/** Deutlichste zuerst (|r| absteigend), ohne Wert ans Ende (dort nach n absteigend). */
export function sortCorrelations(list: readonly Correlation[]): Correlation[] {
  return [...list].sort((a, b) => {
    if (a.r === null && b.r === null) return b.n - a.n;
    if (a.r === null) return 1;
    if (b.r === null) return -1;
    return Math.abs(b.r) - Math.abs(a.r);
  });
}

/** Balken von der Mitte (0) aus: linke Kante und Breite in Prozent der Gesamtbreite. */
export function corrBar(r: number): { left: number; width: number } {
  const c = Math.max(-1, Math.min(1, r));
  const width = Math.abs(c) * 50;
  return { left: c >= 0 ? 50 : 50 - width, width };
}

/* ---------- Verlauf ---------- */

export interface MetricPoint {
  x: number;
  y: number;
  label: string;
  valueText: string;
}

/** „Kraft + Cardio“, „Kraft“, „Cardio“, „Training“ oder „kein Training“. */
export function trainingText(row: DayRow): string {
  if (row.kraft && row.cardio) return 'Kraft + Cardio';
  if (row.kraft) return 'Kraft';
  if (row.cardio) return 'Cardio';
  return row.trained ? 'Training' : 'kein Training';
}

/** Punkte für den Verlauf eines Werts; Tage ohne Wert fehlen. */
export function metricPoints(rows: readonly DayRow[], metric: Metric, today: DateKey): MetricPoint[] {
  return rows.flatMap((r) => {
    const v = r[metric];
    if (v === null) return [];
    const label = r.date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(r.date) : `${formatDayMonth(r.date)} ${r.date.slice(0, 4)}`;
    return [{ x: keyToUtc(r.date), y: v, label, valueText: `${formatMetricValue(metric, v)} · ${trainingText(r)}` }];
  });
}
