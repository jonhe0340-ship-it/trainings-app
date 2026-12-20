import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAN_DAYS, DEFAULT_UNIT_TYPES } from './defaults';
import { makePlanResolver } from './plan';
import { applyPermanentChange, sameUnits, sortUnitIds, weeklyUnitsFor } from './planEdit';
import type { PlanVersion, UnitType } from './types';

const base: PlanVersion = { id: 'v1', validFrom: '2000-01-01', days: DEFAULT_PLAN_DAYS, createdAt: 1 };
const types: UnitType[] = DEFAULT_UNIT_TYPES.map((t) => ({ ...t, createdAt: 0 }));
const MI = 2; // Mittwoch
const SA = 5;

/** Wendet die Änderung an wie die Datenbank: put überschreibt, remove löscht. */
function apply(versions: PlanVersion[], change: ReturnType<typeof applyPermanentChange>): PlanVersion[] {
  const map = new Map(versions.map((v) => [v.id, v]));
  for (const id of change.remove) map.delete(id);
  for (const v of change.put) map.set(v.id, v);
  return [...map.values()];
}

describe('Hilfsfunktionen', () => {
  it('sameUnits ignoriert die Reihenfolge', () => {
    expect(sameUnits(['push', 'bauch'], ['bauch', 'push'])).toBe(true);
    expect(sameUnits(['push'], ['push', 'bauch'])).toBe(false);
    expect(sameUnits([], [])).toBe(true);
  });

  it('sortUnitIds sortiert nach Typ-Reihenfolge und entfernt Doppelte', () => {
    expect(sortUnitIds(['bauch', 'push', 'bauch', 'unbekannt', 'pull'], types)).toEqual(['push', 'pull', 'bauch', 'unbekannt']);
  });

  it('weeklyUnitsFor ignoriert Ausnahmen und liefert den Wochenplan', () => {
    expect(weeklyUnitsFor([base], '2026-12-16')).toEqual(['intervalle']);
    expect(weeklyUnitsFor([], '2026-12-16')).toEqual([]);
  });
});

describe('dauerhafte Änderung', () => {
  it('legt eine neue Version ab dem Tag an, frühere Wochen bleiben', () => {
    const change = applyPermanentChange([base], '2026-12-16', MI, ['pull'], { id: 'v2', createdAt: 2 });
    expect(change.remove).toEqual([]);
    expect(change.put).toHaveLength(1);
    expect(change.put[0]).toMatchObject({ id: 'v2', validFrom: '2026-12-16' });
    const plan = makePlanResolver(apply([base], change), []);
    expect(plan('2026-12-09')).toEqual(['intervalle']);
    expect(plan('2026-12-16')).toEqual(['pull']);
    expect(plan('2026-12-23')).toEqual(['pull']);
    expect(plan('2026-12-14')).toEqual(['push', 'bauch']); // andere Tage unverändert
  });

  it('verändert die alte Version nicht (auch nicht ihr days-Array)', () => {
    const before = structuredClone(base);
    applyPermanentChange([base], '2026-12-16', MI, ['pull'], { id: 'v2', createdAt: 2 });
    expect(base).toEqual(before);
  });

  it('ändert eine Version vom selben Tag, statt eine zweite anzulegen', () => {
    let versions = apply([base], applyPermanentChange([base], '2026-12-16', MI, ['pull'], { id: 'v2', createdAt: 2 }));
    const change = applyPermanentChange(versions, '2026-12-16', SA, ['beine'], { id: 'v3', createdAt: 3 });
    expect(change.put.map((v) => v.id)).toEqual(['v2']);
    versions = apply(versions, change);
    expect(versions).toHaveLength(2);
    const plan = makePlanResolver(versions, []);
    expect(plan('2026-12-16')).toEqual(['pull']);
    expect(plan('2026-12-19')).toEqual(['beine']);
  });

  it('übernimmt die Änderung in später geplante Versionen', () => {
    // Ab 28.12. ist schon eine Änderung geplant (Samstag Beine).
    const later: PlanVersion = { id: 'v2', validFrom: '2026-12-28', days: DEFAULT_PLAN_DAYS.map((d, i) => (i === SA ? ['beine'] : d)), createdAt: 2 };
    const change = applyPermanentChange([base, later], '2026-12-16', MI, ['pull'], { id: 'v3', createdAt: 3 });
    const plan = makePlanResolver(apply([base, later], change), []);
    expect(plan('2026-12-16')).toEqual(['pull']);
    expect(plan('2026-12-30')).toEqual(['pull']); // Mittwoch nach der geplanten Version
    expect(plan('2027-01-02')).toEqual(['beine']); // deren eigene Änderung bleibt
  });

  it('Zurückändern am selben Tag entfernt die überflüssige Version', () => {
    const versions = apply([base], applyPermanentChange([base], '2026-12-16', MI, ['pull'], { id: 'v2', createdAt: 2 }));
    const change = applyPermanentChange(versions, '2026-12-16', MI, ['intervalle'], { id: 'v3', createdAt: 3 });
    expect(change.remove).toEqual(['v2']);
    expect(apply(versions, change)).toEqual([base]);
  });

  it('keine Änderung → nichts zu speichern', () => {
    const change = applyPermanentChange([base], '2026-12-16', MI, ['intervalle'], { id: 'v2', createdAt: 2 });
    expect(change).toEqual({ put: [], remove: [] });
  });

  it('bei zwei Versionen mit gleichem Startdatum gilt die neuere', () => {
    const a: PlanVersion = { id: 'a', validFrom: '2026-12-16', days: DEFAULT_PLAN_DAYS.map((d, i) => (i === MI ? ['pull'] : d)), createdAt: 2 };
    const b: PlanVersion = { id: 'b', validFrom: '2026-12-16', days: DEFAULT_PLAN_DAYS.map((d, i) => (i === MI ? ['push'] : d)), createdAt: 3 };
    const change = applyPermanentChange([base, a, b], '2026-12-16', SA, ['beine'], { id: 'c', createdAt: 4 });
    const versions = apply([base, a, b], change);
    expect(change.remove).toEqual(['a']);
    const plan = makePlanResolver(versions, []);
    expect(plan('2026-12-16')).toEqual(['push']);
    expect(plan('2026-12-19')).toEqual(['beine']);
  });

  it('funktioniert auch ohne vorhandene Version', () => {
    const change = applyPermanentChange([], '2026-12-16', MI, ['pull'], { id: 'v1', createdAt: 1 });
    expect(change.put[0].days).toEqual([[], [], ['pull'], [], [], [], []]);
  });
});
