import { isoWeekday } from './dates';
import type { DateKey, DayOverride, PlanVersion } from './types';

/** Liefert für einen Tag die geplanten Einheitstyp-IDs. */
export type PlanResolver = (date: DateKey) => string[];

/** Älteste zuerst; bei gleichem Startdatum gewinnt die zuletzt angelegte (steht hinten). */
export function sortVersions(versions: readonly PlanVersion[]): PlanVersion[] {
  return [...versions].sort((a, b) =>
    a.validFrom === b.validFrom ? a.createdAt - b.createdAt : a.validFrom < b.validFrom ? -1 : 1,
  );
}

/** Die Planversion, die an `date` gilt: die neueste mit `validFrom <= date`. */
export function versionForDate(versions: readonly PlanVersion[], date: DateKey): PlanVersion | undefined {
  let found: PlanVersion | undefined;
  for (const v of sortVersions(versions)) {
    if (v.validFrom <= date) found = v;
    else break;
  }
  return found;
}

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/**
 * Baut eine schnelle Abfrage „was ist an Tag X geplant?“.
 * Reihenfolge: Ausnahme für genau diesen Tag, sonst die damals gültige Planversion.
 */
export function makePlanResolver(
  versions: readonly PlanVersion[],
  overrides: readonly DayOverride[],
): PlanResolver {
  const sorted = sortVersions(versions);
  const byDate = new Map(overrides.map((o) => [o.date, o]));
  return (date) => {
    const override = byDate.get(date);
    if (override) return unique(override.unitTypeIds);
    let current: PlanVersion | undefined;
    for (const v of sorted) {
      if (v.validFrom <= date) current = v;
      else break;
    }
    if (!current) return [];
    return unique(current.days[isoWeekday(date) - 1] ?? []);
  };
}
