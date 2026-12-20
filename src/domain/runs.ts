import { addDays, isDateKey, startOfWeek } from './dates';
import type { DateKey, Run, RunIntervals, RunKind } from './types';

/*
 * Läufe: Eingaben lesen (deutsches Komma, Zeit als „28:30“), Pace, Wochenkilometer.
 * Reine Funktionen ohne Datenbank und Oberfläche.
 */

export const MAX_DISTANCE_KM = 300;
export const MAX_DURATION_SEC = 24 * 3600;

export const RUN_KIND_LABELS: Record<RunKind, string> = {
  intervall: 'Intervalle',
  short: 'Short Run',
  long: 'Long Run',
};

/** Distanz in km: „5“, „5,2“, „10.25“ (höchstens 2 Nachkommastellen). Leer = `null`, ungültig = `undefined`. */
export function parseDistance(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t);
  return n > 0 && n <= MAX_DISTANCE_KM ? n : undefined;
}

/**
 * Dauer: „28:30“ (min:s), „1:05:20“ (h:min:s) oder nur Minuten („45“).
 * Ergebnis in Sekunden; leer = `null`, ungültig = `undefined`.
 */
export function parseDuration(text: string): number | null | undefined {
  const t = text.trim().replace(/\./g, ':');
  if (t === '') return null;
  let sec: number;
  if (/^\d{1,4}$/.test(t)) {
    sec = Number(t) * 60;
  } else if (/^\d{1,3}:[0-5]\d$/.test(t)) {
    const [m, s] = t.split(':').map(Number);
    sec = m * 60 + s;
  } else if (/^\d{1,2}:[0-5]\d:[0-5]\d$/.test(t)) {
    const [h, m, s] = t.split(':').map(Number);
    sec = h * 3600 + m * 60 + s;
  } else {
    return undefined;
  }
  return sec > 0 && sec <= MAX_DURATION_SEC ? sec : undefined;
}

/** Anzahl der Intervalle: 1–99. */
export function parseIntervalCount(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  if (!/^\d{1,2}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 ? n : undefined;
}

/** Länge eines Intervalls in Metern: 10–20000. */
export function parseMeters(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  if (!/^\d{2,5}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 10 && n <= 20_000 ? n : undefined;
}

/** Längste Pause zwischen Intervallen: 60 Minuten. */
export const MAX_REST_SEC = 3600;

/** Pause zwischen Intervallen: „90“ (Sekunden), „1:30“ oder „1,30“ (min:s). Leer = `null`. */
export function parseRest(text: string): number | null | undefined {
  const t = text.trim().replace(',', ':');
  if (t === '') return null;
  let sec: number;
  if (/^\d{1,4}$/.test(t)) sec = Number(t);
  else if (/^\d{1,2}:[0-5]\d$/.test(t)) {
    const [m, s] = t.split(':').map(Number);
    sec = m * 60 + s;
  } else return undefined;
  return sec >= 1 && sec <= MAX_REST_SEC ? sec : undefined;
}

/** 90 → „1:30“, 45 → „0:45“ */
export function formatRest(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

const fmtKm = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const fmtKm1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** 5.2 → „5,2“ (für Eingabefelder, ohne Einheit). */
export function formatDistanceInput(km: number): string {
  return String(km).replace('.', ',');
}

/** „5,2 km“, „10,25 km“ */
export function formatKm(km: number): string {
  return `${fmtKm.format(km)} km`;
}

/** Für Wochensummen: „23,4 km“ (eine Nachkommastelle). */
export function formatKmShort(km: number): string {
  return `${fmtKm1.format(km)} km`;
}

/** Sekunden pro Kilometer (ganzzahlig gerundet). */
export function paceSecPerKm(run: Pick<Run, 'distanceKm' | 'durationSec'>): number {
  return Math.round(run.durationSec / run.distanceKm);
}

/** 329 → „5:29 /km“ */
export function formatPace(secPerKm: number): string {
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /km`;
}

/** „8 × 400 m“, mit Pause „8 × 400 m · 1:30 Pause“ */
export function formatIntervals(i: RunIntervals): string {
  const base = `${i.count} × ${i.meters} m`;
  return i.restSec ? `${base} · ${formatRest(i.restSec)} Pause` : base;
}

/** Kurzbeschreibung: „5,2 km · 28:30 · 5:29 /km“, bei Intervallen mit „8 × 400 m“ vorne. */
export function describeRun(run: Run, formatClock: (sec: number) => string): string {
  const parts = [formatKm(run.distanceKm), formatClock(run.durationSec), formatPace(paceSecPerKm(run))];
  if (run.intervals) parts.unshift(formatIntervals(run.intervals));
  return parts.join(' · ');
}

export interface WeekKm {
  /** Montag der Woche. */
  monday: DateKey;
  km: number;
  runs: number;
}

/** Kilometer je Woche der letzten `weeks` Wochen bis einschließlich der Woche von `today`, älteste zuerst. */
export function weeklyKm(runs: readonly Run[], today: DateKey, weeks: number): WeekKm[] {
  const last = startOfWeek(today);
  const out: WeekKm[] = [];
  for (let i = weeks - 1; i >= 0; i--) out.push({ monday: addDays(last, -7 * i), km: 0, runs: 0 });
  const index = new Map(out.map((w, i) => [w.monday, i]));
  for (const r of runs) {
    const i = index.get(startOfWeek(r.date));
    if (i === undefined) continue;
    out[i].km = Math.round((out[i].km + r.distanceKm) * 100) / 100;
    out[i].runs += 1;
  }
  return out;
}

/** Läufe ab `from` (einschließlich; `null` = alle), optional nur einer Laufart, älteste zuerst. */
export function runsInPeriod(runs: readonly Run[], from: DateKey | null, kind?: RunKind): Run[] {
  return runs
    .filter((r) => (from === null || r.date >= from) && (!kind || r.kind === kind))
    .sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1));
}

export interface RunTotals {
  count: number;
  km: number;
  durationSec: number;
  /** Durchschnittliche Pace über alle Läufe (Gesamtzeit / Gesamtdistanz); `null` ohne Läufe. */
  avgPace: number | null;
  /** Schnellste Pace eines einzelnen Laufs. */
  bestPace: number | null;
  longestKm: number | null;
}

export function runTotals(runs: readonly Run[]): RunTotals {
  let km = 0;
  let durationSec = 0;
  let bestPace: number | null = null;
  let longestKm: number | null = null;
  for (const r of runs) {
    km += r.distanceKm;
    durationSec += r.durationSec;
    const pace = paceSecPerKm(r);
    bestPace = bestPace === null ? pace : Math.min(bestPace, pace);
    longestKm = longestKm === null ? r.distanceKm : Math.max(longestKm, r.distanceKm);
  }
  return {
    count: runs.length,
    km: Math.round(km * 100) / 100,
    durationSec,
    avgPace: km > 0 ? Math.round(durationSec / km) : null,
    bestPace,
    longestKm,
  };
}

// --- Gelesene Daten absichern ----------------------------------------------------

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Bringt einen gespeicherten oder importierten Lauf in eine sichere Form; `null`, wenn er unbrauchbar ist. */
export function normalizeRun(raw: unknown): Run | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (!isStr(r.id) || !isDateKey(r.date) || !isStr(r.unitTypeId)) return null;
  if (!isNum(r.distanceKm) || r.distanceKm <= 0 || r.distanceKm > MAX_DISTANCE_KM) return null;
  if (!isNum(r.durationSec) || r.durationSec <= 0 || r.durationSec > MAX_DURATION_SEC) return null;
  const kind: RunKind = r.kind === 'intervall' || r.kind === 'long' ? r.kind : 'short';
  const createdAt = isNum(r.createdAt) ? r.createdAt : 0;
  const run: Run = {
    id: r.id,
    date: r.date,
    unitTypeId: r.unitTypeId,
    kind,
    distanceKm: r.distanceKm,
    durationSec: Math.round(r.durationSec),
    createdAt,
    updatedAt: isNum(r.updatedAt) ? r.updatedAt : createdAt,
  };
  const i = r.intervals as Record<string, unknown> | undefined;
  if (i && isNum(i.count) && isNum(i.meters) && i.count >= 1 && i.meters > 0) {
    run.intervals = { count: Math.round(i.count), meters: Math.round(i.meters) };
    if (isNum(i.restSec) && i.restSec >= 1 && i.restSec <= MAX_REST_SEC) run.intervals.restSec = Math.round(i.restSec);
  }
  if (isStr(r.note)) run.note = r.note;
  return run;
}
