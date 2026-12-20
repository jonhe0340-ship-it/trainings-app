import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAN_DAYS } from './defaults';
import { makePlanResolver, versionForDate } from './plan';
import type { PlanVersion } from './types';

const v1: PlanVersion = { id: 'v1', validFrom: '2000-01-01', days: DEFAULT_PLAN_DAYS, createdAt: 1 };
const v2: PlanVersion = {
  id: 'v2',
  validFrom: '2026-12-16',
  days: [['push'], ['pull'], [], ['beine'], ['pull'], [], ['longrun']],
  createdAt: 2,
};

describe('Wochenplan', () => {
  it('nimmt den Standardplan', () => {
    const plan = makePlanResolver([v1], []);
    expect(plan('2026-12-14')).toEqual(['push', 'bauch']); // Mo
    expect(plan('2026-12-17')).toEqual(['push', 'beine', 'bauch']); // Do
    expect(plan('2026-12-19')).toEqual([]); // Sa
    expect(plan('2026-12-20')).toEqual(['longrun']); // So
  });

  it('frühere Wochen behalten ihren damaligen Plan', () => {
    const plan = makePlanResolver([v2, v1], []);
    expect(plan('2026-12-09')).toEqual(['intervalle']); // Mi vor der Änderung
    expect(plan('2026-12-16')).toEqual([]); // Mi ab der Änderung
    expect(plan('2026-12-21')).toEqual(['push']); // Mo danach
    expect(versionForDate([v1, v2], '2026-12-15')?.id).toBe('v1');
    expect(versionForDate([v1, v2], '2026-12-16')?.id).toBe('v2');
  });

  it('bei gleichem Startdatum gewinnt die später angelegte Version', () => {
    const v3: PlanVersion = { ...v2, id: 'v3', createdAt: 3, days: v2.days.map(() => ['bauch']) };
    expect(versionForDate([v3, v2, v1], '2026-12-20')?.id).toBe('v3');
  });

  it('eine Tagesausnahme gilt nur für diesen Tag', () => {
    const plan = makePlanResolver([v1], [{ date: '2026-12-14', unitTypeIds: ['pull'], updatedAt: 0 }]);
    expect(plan('2026-12-14')).toEqual(['pull']);
    expect(plan('2026-12-21')).toEqual(['push', 'bauch']);
  });

  it('doppelte Einträge werden zusammengefasst, vor dem ersten Plan ist nichts geplant', () => {
    const plan = makePlanResolver(
      [{ id: 'x', validFrom: '2026-01-01', days: [['push', 'push'], [], [], [], [], [], []], createdAt: 0 }],
      [],
    );
    expect(plan('2026-01-05')).toEqual(['push']);
    expect(plan('2025-12-29')).toEqual([]);
  });
});
