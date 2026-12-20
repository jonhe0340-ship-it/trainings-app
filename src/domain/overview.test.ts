import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAN_DAYS } from './defaults';
import { dayProgress, dayStatus, greeting, nextTraining, relativeDay, streakHint } from './overview';
import { makePlanResolver } from './plan';

describe('Tagesstatus', () => {
  it('Ruhetag und „an anderem Tag gemacht“', () => {
    expect(dayStatus([])).toBe('rest');
    expect(dayStatus(['ignored'])).toBe('rest');
  });

  it('Krank/Verletzt allein → entschuldigt', () => {
    expect(dayStatus(['excused', 'ignored'])).toBe('excused');
  });

  it('erledigt, teilweise, offen, verpasst, Zukunft', () => {
    expect(dayStatus(['done', 'done'])).toBe('done');
    expect(dayStatus(['done', 'excused'])).toBe('done');
    expect(dayStatus(['done', 'open'])).toBe('partial');
    expect(dayStatus(['done', 'missed'])).toBe('partial');
    expect(dayStatus(['open', 'open'])).toBe('open');
    expect(dayStatus(['open', 'missed'])).toBe('open');
    expect(dayStatus(['missed'])).toBe('missed');
    expect(dayStatus(['future', 'future'])).toBe('future');
  });

  it('Fortschritt zählt nur Zählbares', () => {
    expect(dayProgress(['done', 'open', 'excused', 'ignored'])).toEqual({ done: 1, total: 2 });
    expect(dayProgress([])).toEqual({ done: 0, total: 0 });
  });
});

describe('Als Nächstes', () => {
  const plan = makePlanResolver([{ id: 'v1', validFrom: '2000-01-01', days: DEFAULT_PLAN_DAYS, createdAt: 1 }], []);

  it('springt über den Ruhetag', () => {
    expect(nextTraining(plan, '2026-12-18')).toEqual({ date: '2026-12-20', ids: ['longrun'] }); // Fr → So
    expect(nextTraining(plan, '2026-12-14')).toEqual({ date: '2026-12-15', ids: ['pull'] });
  });

  it('ohne Plan → nichts', () => {
    expect(nextTraining(() => [], '2026-12-14')).toBeNull();
  });

  it('relative Tagesnamen', () => {
    expect(relativeDay('2026-12-19', '2026-12-19')).toBe('Heute');
    expect(relativeDay('2026-12-20', '2026-12-19')).toBe('Morgen');
    expect(relativeDay('2026-12-21', '2026-12-19')).toBe('Übermorgen');
    expect(relativeDay('2026-12-23', '2026-12-19')).toBe('Mittwoch, 23. Dez.');
  });
});

describe('Streak-Hinweise', () => {
  it('Abstand zum Rekord', () => {
    expect(streakHint({ current: 3, record: 5, today: 'count' })).toBe('Noch 3 Tage bis zum neuen Rekord');
    expect(streakHint({ current: 4, record: 4, today: 'pending' })).toBe('Persönlicher Rekord');
    expect(streakHint({ current: 1, record: 1, today: 'count' })).toBeNull();
    expect(streakHint({ current: 0, record: 3, today: 'break' })).toBeNull();
    expect(streakHint({ current: 0, record: 0, today: 'pending' })).toBeNull();
    expect(streakHint({ current: 4, record: 5, today: 'count' })).toBe('Noch 2 Tage bis zum neuen Rekord');
  });

  it('Begrüßung', () => {
    expect(greeting(3)).toBe('Gute Nacht');
    expect(greeting(7)).toBe('Guten Morgen');
    expect(greeting(13)).toBe('Guten Tag');
    expect(greeting(20)).toBe('Guten Abend');
  });
});
