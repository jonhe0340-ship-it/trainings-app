import { isoWeekday } from './dates';
import { sortVersions, versionForDate } from './plan';
import type { DateKey, PlanVersion, UnitType } from './types';

/*
 * Änderungen am Wochenplan.
 *
 * - „Nur dieser Tag“: eine Ausnahme (DayOverride) für genau ein Datum.
 * - „Dauerhaft“: eine neue Planversion ab einem Datum. Ältere Versionen bleiben unverändert,
 *   damit vergangene Wochen ihren damaligen Plan behalten.
 */

/** Gleiche Einheiten, egal in welcher Reihenfolge. */
export function sameUnits(a: readonly string[], b: readonly string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((id) => sb.has(id));
}

/** Entfernt Doppelte und sortiert wie die Einheitstypen-Liste. Unbekannte IDs kommen ans Ende. */
export function sortUnitIds(ids: readonly string[], types: readonly UnitType[]): string[] {
  const rank = new Map(types.map((t) => [t.id, t.order]));
  return [...new Set(ids)].sort((a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity));
}

/** Was der Wochenplan (ohne Ausnahmen) an diesem Tag vorsieht. */
export function weeklyUnitsFor(versions: readonly PlanVersion[], date: DateKey): string[] {
  return versionForDate(versions, date)?.days[isoWeekday(date) - 1] ?? [];
}

export interface PlanVersionChange {
  /** Neue oder geänderte Versionen (zum Speichern). */
  put: PlanVersion[];
  /** IDs von Versionen, die entfallen (identisch mit ihrer Vorgängerin). */
  remove: string[];
}

function withDay(days: readonly string[][], weekdayIndex: number, ids: readonly string[]): string[][] {
  const next = Array.from({ length: 7 }, (_, i) => [...(days[i] ?? [])]);
  next[weekdayIndex] = [...ids];
  return next;
}

function sameDays(a: readonly string[][], b: readonly string[][]): boolean {
  return a.length === b.length && a.every((day, i) => day.length === b[i].length && day.every((id, j) => id === b[i][j]));
}

/**
 * Setzt einen Wochentag dauerhaft ab `from`.
 *
 * - Versionen vor `from` bleiben unangetastet (vergangene Wochen behalten ihren Plan).
 * - Gibt es schon eine Version genau ab `from`, wird sie geändert statt eine zweite anzulegen.
 * - Spätere, bereits geplante Versionen bekommen den Tag ebenfalls, sonst würde die Änderung
 *   dort wieder verschwinden.
 * - Versionen, die danach mit ihrer Vorgängerin übereinstimmen, entfallen.
 */
export function applyPermanentChange(
  versions: readonly PlanVersion[],
  from: DateKey,
  weekdayIndex: number,
  ids: readonly string[],
  create: { id: string; createdAt: number },
): PlanVersionChange {
  const sorted = sortVersions(versions);
  const base = versionForDate(sorted, from);
  const hasExact = sorted.some((v) => v.validFrom === from);

  let next: PlanVersion[] = sorted.map((v) => (v.validFrom >= from ? { ...v, days: withDay(v.days, weekdayIndex, ids) } : v));
  if (!hasExact) {
    next.push({ id: create.id, validFrom: from, days: withDay(base?.days ?? [], weekdayIndex, ids), createdAt: create.createdAt });
  }
  next = sortVersions(next);

  // Aufräumen: bei gleichem Startdatum zählt nur die neueste; identische Folgeversionen sind überflüssig.
  const kept: PlanVersion[] = [];
  for (const v of next) {
    const prev = kept[kept.length - 1];
    if (prev && prev.validFrom === v.validFrom) kept[kept.length - 1] = v;
    else if (prev && sameDays(prev.days, v.days)) continue;
    else kept.push(v);
  }

  const before = new Map(versions.map((v) => [v.id, v]));
  const keptIds = new Set(kept.map((v) => v.id));
  return {
    put: kept.filter((v) => {
      const old = before.get(v.id);
      return !old || old.validFrom !== v.validFrom || !sameDays(old.days, v.days);
    }),
    remove: versions.filter((v) => !keptIds.has(v.id)).map((v) => v.id),
  };
}
