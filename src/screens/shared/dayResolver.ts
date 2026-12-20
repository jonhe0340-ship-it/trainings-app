import type { CoreData } from '../../db/repo';
import { isFreeMode, makeDayResolver, modeAt } from '../../domain/modes';
import type { PlanResolver } from '../../domain/plan';
import type { DateKey } from '../../domain/types';

/** Was an einem Tag dran ist – Wochenplan oder (ohne Plan) hinzugefügte und erledigte Einheiten. */
export function dayResolver(core: CoreData): PlanResolver {
  return makeDayResolver({
    planVersions: core.planVersions,
    overrides: core.overrides,
    entries: core.entries,
    modes: core.settings.trainingModes,
  });
}

/** Gilt an diesem Tag ein Modus ohne Wochenplan? */
export function isFreeDay(core: CoreData, date: DateKey): boolean {
  return isFreeMode(modeAt(core.settings.trainingModes, date));
}
