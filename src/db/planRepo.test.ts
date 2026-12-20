import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makePlanResolver } from '../domain/plan';
import { closeDb, configureDb } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS } from './migrations';
import {
  createUnitType,
  deleteUnitType,
  isUnused,
  resetDayOverride,
  saveDayPlan,
  saveWeekdayPlan,
  setUnitTypeArchived,
  unitTypeUsage,
  updateUnitType,
} from './planRepo';
import { loadCore, markDone } from './repo';
import { createTemplate } from './templateRepo';

let n = 0;
beforeEach(async () => {
  n += 1;
  for (const e of getErrors()) dismissError(e.id);
  await configureDb({ name: `plan-${n}`, snapshotDbName: `plan-snap-${n}`, steps: MIGRATIONS });
});
afterEach(() => closeDb());

async function plan() {
  const core = await loadCore();
  return { core, at: makePlanResolver(core.planVersions, core.overrides) };
}

describe('Plan für einen Tag', () => {
  it('„nur dieser Tag“ ändert genau ein Datum', async () => {
    await saveDayPlan('2026-12-14', ['push', 'beine'], 'day');
    const { core, at } = await plan();
    expect(at('2026-12-14')).toEqual(['push', 'beine']);
    expect(at('2026-12-21')).toEqual(['push', 'bauch']);
    expect(at('2026-12-07')).toEqual(['push', 'bauch']);
    expect(core.planVersions).toHaveLength(1);
  });

  it('Auswahl gleich Wochenplan → keine Ausnahme', async () => {
    await saveDayPlan('2026-12-14', ['push'], 'day');
    await saveDayPlan('2026-12-14', ['bauch', 'push'], 'day');
    expect((await loadCore()).overrides).toEqual([]);
  });

  it('Ausnahme zurücksetzen', async () => {
    await saveDayPlan('2026-12-19', ['beine'], 'day');
    await resetDayOverride('2026-12-19');
    const { at } = await plan();
    expect(at('2026-12-19')).toEqual([]);
  });

  it('„dauerhaft“ ab einem Tag, vergangene Wochen bleiben', async () => {
    await saveDayPlan('2026-12-16', ['pull'], 'permanent');
    const { core, at } = await plan();
    expect(at('2026-12-09')).toEqual(['intervalle']);
    expect(at('2026-12-16')).toEqual(['pull']);
    expect(at('2027-03-03')).toEqual(['pull']);
    expect(core.planVersions).toHaveLength(2);
  });

  it('„dauerhaft“ ersetzt eine Ausnahme am selben Tag, spätere Ausnahmen bleiben', async () => {
    await saveDayPlan('2026-12-16', ['beine'], 'day');
    await saveDayPlan('2026-12-23', ['bauch'], 'day');
    await saveDayPlan('2026-12-16', ['pull'], 'permanent');
    const { core, at } = await plan();
    expect(at('2026-12-16')).toEqual(['pull']);
    expect(at('2026-12-23')).toEqual(['bauch']);
    expect(at('2026-12-30')).toEqual(['pull']);
    expect(core.overrides.map((o) => o.date)).toEqual(['2026-12-23']);
  });

  it('Wochentag aus der Planansicht: ab heute, Ausnahmen bleiben', async () => {
    await saveDayPlan('2026-12-23', ['bauch'], 'day');
    await saveWeekdayPlan(2, ['push'], '2026-12-19');
    const { at } = await plan();
    expect(at('2026-12-16')).toEqual(['intervalle']);
    expect(at('2026-12-23')).toEqual(['bauch']);
    expect(at('2026-12-30')).toEqual(['push']);
  });

  it('Einträge bleiben erhalten, wenn eine Einheit aus dem Tag entfernt wird', async () => {
    await markDone('2026-12-14', 'bauch');
    await saveDayPlan('2026-12-14', ['push'], 'day');
    expect((await loadCore()).entries).toHaveLength(1);
    await saveDayPlan('2026-12-14', ['push', 'bauch'], 'day');
    const { at } = await plan();
    expect(at('2026-12-14')).toEqual(['push', 'bauch']);
  });
});

describe('Einheitstypen', () => {
  it('anlegen, ändern, archivieren', async () => {
    const yoga = await createUnitType({ name: ' Yoga ', color: '#7d9a3c', kind: 'sonstiges' });
    expect(yoga).toMatchObject({ name: 'Yoga', archived: false, order: 7 });
    await updateUnitType(yoga.id, { name: 'Mobility', color: '#c46aa8', kind: 'sonstiges' });
    await setUnitTypeArchived(yoga.id, true);
    const t = (await loadCore()).unitTypes.find((u) => u.id === yoga.id);
    expect(t).toMatchObject({ name: 'Mobility', color: '#c46aa8', archived: true });
  });

  it('doppelte Namen werden abgelehnt und sichtbar gemeldet', async () => {
    await expect(createUnitType({ name: 'push', color: '#000000', kind: 'kraft' })).rejects.toThrow('„Push“ gibt es schon.');
    expect(getErrors().at(-1)?.detail).toBe('„Push“ gibt es schon.');
  });

  it('Lauf-Untertyp entfällt, wenn die Art nicht mehr Lauf ist', async () => {
    await updateUnitType('intervalle', { name: 'Intervalle', color: '#d0546a', kind: 'sonstiges' });
    const t = (await loadCore()).unitTypes.find((u) => u.id === 'intervalle');
    expect(t?.runKind).toBeUndefined();
  });

  it('löschen nur, wenn unbenutzt', async () => {
    const yoga = await createUnitType({ name: 'Yoga', color: '#7d9a3c', kind: 'sonstiges' });
    expect(isUnused(await unitTypeUsage(yoga.id))).toBe(true);
    expect(await unitTypeUsage('push')).toEqual({ entries: 0, templates: 0, planned: true });

    await saveDayPlan('2026-12-19', [yoga.id], 'day');
    expect((await unitTypeUsage(yoga.id)).planned).toBe(true);
    await expect(deleteUnitType(yoga.id)).rejects.toThrow('nur archiviert');
    await resetDayOverride('2026-12-19');

    await createTemplate(yoga.id, 'Yoga A');
    expect((await unitTypeUsage(yoga.id)).templates).toBe(1);
    await expect(deleteUnitType(yoga.id)).rejects.toThrow();

    const tmp = await createUnitType({ name: 'Klettern', color: '#a0663f', kind: 'sonstiges' });
    await deleteUnitType(tmp.id);
    expect((await loadCore()).unitTypes.some((u) => u.id === tmp.id)).toBe(false);
  });
});
