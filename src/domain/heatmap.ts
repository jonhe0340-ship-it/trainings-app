import { firstDay, lastDay, monthGrid } from './calendar';
import type { CalendarCell, MonthKey } from './calendar';
import { eachDay } from './dates';
import type { DateKey, Entry } from './types';

/*
 * Jahres-Heatmap: jeder Tag ein Kästchen, je mehr erledigte Einheiten, desto dunkler.
 * Reine Logik ohne UI.
 */

/** Stufe 0 = nichts, 1–4 = 1, 2, 3, 4+ erledigte Einheiten. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export function heatLevel(count: number): HeatLevel {
  return Math.max(0, Math.min(4, Math.floor(count))) as HeatLevel;
}

/** Erledigte Einheiten je Tag. */
export function doneByDay(entries: readonly Entry[]): Map<DateKey, number> {
  const map = new Map<DateKey, number>();
  for (const e of entries) if (e.status === 'done') map.set(e.date, (map.get(e.date) ?? 0) + 1);
  return map;
}

export interface HeatMonth {
  month: MonthKey;
  /** Wochen Mo–So; Tage anderer Monate sind `inMonth: false`. */
  weeks: CalendarCell[][];
}

/** Die 12 Monate eines Jahres als Raster. */
export function yearMonths(year: number): HeatMonth[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    return { month, weeks: monthGrid(month) };
  });
}

export interface YearSummary {
  trainingDays: number;
  units: number;
  /** Monat mit den meisten Trainingstagen (bei Gleichstand der frühere); `null` ohne Training. */
  bestMonth: MonthKey | null;
  bestMonthDays: number;
}

export function yearSummary(year: number, counts: ReadonlyMap<DateKey, number>): YearSummary {
  let trainingDays = 0;
  let units = 0;
  let bestMonth: MonthKey | null = null;
  let bestMonthDays = 0;
  for (const { month } of yearMonths(year)) {
    let days = 0;
    for (const d of eachDay(firstDay(month), lastDay(month))) {
      const c = counts.get(d) ?? 0;
      if (c > 0) {
        days += 1;
        units += c;
      }
    }
    trainingDays += days;
    if (days > bestMonthDays) {
      bestMonth = month;
      bestMonthDays = days;
    }
  }
  return { trainingDays, units, bestMonth, bestMonthDays };
}

/** Jahr aus der Adresse; ungültig → Jahr von `today`. */
export function parseYear(value: string | undefined, today: DateKey): number {
  const y = Number(value);
  return value && /^\d{4}$/.test(value) && y >= 2000 && y <= 2100 ? y : Number(today.slice(0, 4));
}
