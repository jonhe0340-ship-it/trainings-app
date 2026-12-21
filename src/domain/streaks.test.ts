import { describe, expect, it } from 'vitest';
import { activeWeekStatus, computeActiveWeeks, computeStreak, streakStatus } from './streaks';
import type { DateKey, Entry, SkipReason, UnitKind } from './types';

let seq = 0;
function done(date: DateKey, unitTypeId = 'push'): Entry {
  seq += 1;
  return { id: `e${seq}`, date, unitTypeId, status: 'done', at: 0, createdAt: 0, updatedAt: 0 };
}
function skip(date: DateKey, reason: SkipReason, unitTypeId = 'pull'): Entry {
  seq += 1;
  return { id: `e${seq}`, date, unitTypeId, status: 'skipped', reason, at: 0, createdAt: 0, updatedAt: 0 };
}

const START = '2026-12-01';
const at = (today: DateKey, entries: Entry[]) => computeStreak({ today, start: START, entries });

describe('Streak: mindestens ein Training pro Tag, bis zu 3 Tage Pause', () => {
  it('zählt Trainingstage, mehrere Einheiten am Tag zählen einmal', () => {
    const r = at('2026-12-03', [done('2026-12-01'), done('2026-12-01', 'bauch'), done('2026-12-02'), done('2026-12-03')]);
    expect(r).toMatchObject({ current: 3, record: 3, trainedToday: true });
    expect(streakStatus(r)).toBe('Heute trainiert');
  });

  it('bis zu 3 Pausentage frieren ein, der nächste Trainingstag zählt weiter', () => {
    // Mo trainiert, Di–Do Pause, Fr trainiert
    const entries = [done('2026-12-07'), done('2026-12-11')];
    expect(computeStreak({ today: '2026-12-11', start: '2026-12-07', entries })).toMatchObject({ current: 2, pauseUsed: 0 });
  });

  it('der 4. Pausentag beendet die Streak', () => {
    // Mo trainiert, Di–Fr Pause (4 Tage), Sa trainiert → neue Streak
    const entries = [done('2026-12-07'), done('2026-12-12')];
    expect(computeStreak({ today: '2026-12-12', start: '2026-12-07', entries })).toMatchObject({ current: 1, record: 1 });
  });

  it('Status während der Pause: offen, eingefroren, letzter Tag, vorbei', () => {
    const entries = [done('2026-12-07')];
    const day = (today: DateKey) => computeStreak({ today, start: '2026-12-07', entries });
    expect(streakStatus(day('2026-12-08'))).toBe('Heute noch offen · bis zu 3 Tage Pause möglich');
    expect(day('2026-12-09')).toMatchObject({ current: 1, pauseUsed: 1, pauseLeft: 2 });
    expect(streakStatus(day('2026-12-10'))).toBe('Eingefroren · noch 1 Tag Pause möglich, heute mitgezählt');
    // Freitag: drei Pausentage verbraucht → heute trainieren
    expect(streakStatus(day('2026-12-11'))).toBe('Heute trainieren, sonst endet die Streak');
    expect(day('2026-12-11').current).toBe(1); // heute ist noch nicht vorbei
    expect(day('2026-12-12')).toMatchObject({ current: 0, record: 1 });
    expect(streakStatus(day('2026-12-12'))).toBe('Trainiere heute, um eine Streak zu starten');
  });

  it('Krank und Verletzt verbrauchen keine Pause', () => {
    // Mo trainiert, Di–Fr krank, Sa–Mo Pause (3), Di trainiert → weiter
    const entries = [
      done('2026-12-07'),
      skip('2026-12-08', 'krank'),
      skip('2026-12-09', 'krank'),
      skip('2026-12-10', 'verletzt'),
      skip('2026-12-11', 'krank'),
      done('2026-12-15'),
    ];
    expect(computeStreak({ today: '2026-12-15', start: '2026-12-07', entries })).toMatchObject({ current: 2 });
  });

  it('andere Gründe zum Überspringen sind Pausentage', () => {
    const entries = [done('2026-12-07'), skip('2026-12-08', 'keineZeit'), skip('2026-12-09', 'keineZeit')];
    expect(computeStreak({ today: '2026-12-10', start: '2026-12-07', entries })).toMatchObject({ pauseUsed: 2, pauseLeft: 1 });
  });

  it('Tage vor dem Start zählen nicht; Rekord-Rückmeldung für Erfolge', () => {
    const records: Array<[DateKey, number]> = [];
    const r = computeStreak({
      today: '2026-12-05',
      start: '2026-12-03',
      entries: [done('2026-12-01'), done('2026-12-03'), done('2026-12-04')],
      onRecord: (d, n) => records.push([d, n]),
    });
    expect(r.current).toBe(2);
    expect(records).toEqual([
      ['2026-12-03', 1],
      ['2026-12-04', 2],
    ]);
  });

  it('ohne Training keine Streak', () => {
    expect(at('2026-12-10', [])).toMatchObject({ current: 0, record: 0, trainedToday: false, pauseLeft: 3 });
  });
});

describe('Aktive Wochen: mindestens einmal Kraft und einmal Cardio', () => {
  const kinds: Record<string, UnitKind> = { push: 'kraft', pull: 'kraft', longrun: 'lauf', yoga: 'sonstiges' };
  const weeks = (today: DateKey, entries: Entry[], start = '2026-11-30') =>
    computeActiveWeeks({ today, start, entries, kindOf: (id) => kinds[id] });

  it('zählt Wochen mit Kraft und Cardio; laufende Woche bricht nicht', () => {
    const entries = [
      done('2026-12-01', 'push'),
      done('2026-12-03', 'longrun'), // Woche ab 30.11. aktiv
      done('2026-12-08', 'pull'),
      done('2026-12-13', 'longrun'), // Woche ab 7.12. aktiv
      done('2026-12-15', 'push'), // laufende Woche: nur Kraft
    ];
    const r = weeks('2026-12-17', entries);
    expect(r).toMatchObject({ current: 2, record: 2, thisWeek: { kraft: true, cardio: false } });
    expect(activeWeekStatus(r)).toBe('Diese Woche fehlt noch Cardio');
  });

  it('eine Woche ohne Cardio beendet die Serie, sobald sie vorbei ist', () => {
    const entries = [done('2026-12-01', 'push'), done('2026-12-02', 'longrun'), done('2026-12-08', 'push'), done('2026-12-09', 'yoga')];
    const r = weeks('2026-12-14', entries);
    expect(r).toMatchObject({ current: 0, record: 1 });
    expect(activeWeekStatus(r)).toBe('Diese Woche fehlen noch Kraft und Cardio');
  });

  it('laufende Woche zählt, sobald beides erledigt ist; übersprungene zählen nicht', () => {
    const entries = [done('2026-12-14', 'push'), skip('2026-12-15', 'krank', 'longrun'), done('2026-12-16', 'longrun')];
    const r = weeks('2026-12-16', entries);
    expect(r).toMatchObject({ current: 1, record: 1 });
    expect(activeWeekStatus(r)).toBe('Diese Woche geschafft');
  });

  it('Einträge vor dem Start zählen nicht', () => {
    const entries = [done('2026-12-14', 'push'), done('2026-12-15', 'longrun')];
    expect(weeks('2026-12-16', entries, '2026-12-15')).toMatchObject({ current: 0, thisWeek: { kraft: false, cardio: true } });
  });
});

describe('Kranktage (ganzer Tag)', () => {
  const e = (date: string, unitTypeId = 'push'): Entry => ({ id: `${date}-${unitTypeId}`, date, unitTypeId, status: 'done', at: 0, createdAt: 0, updatedAt: 0 });

  it('Trainingstage in Folge: Kranktage verbrauchen keine Pause', () => {
    const entries = [e('2026-12-01'), e('2026-12-09')];
    // 7 Tage dazwischen, davon 5 krank → nur 2 Pausentage
    const sick = new Set(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(computeStreak({ today: '2026-12-09', start: '2026-12-01', entries, sickDays: sick }).current).toBe(2);
    expect(computeStreak({ today: '2026-12-09', start: '2026-12-01', entries }).current).toBe(1);
  });

  it('Aktive Wochen: ab 4 Kranktagen ist die Woche eingefroren', () => {
    const kindOf = (id: string) => (id === 'push' ? 'kraft' : 'lauf') as UnitKind;
    // Woche 30.11. aktiv, Woche 7.12. nichts, Woche 14.12. aktiv
    const entries = [e('2026-11-30'), e('2026-12-01', 'run'), e('2026-12-14'), e('2026-12-15', 'run')];
    const base = { today: '2026-12-16', start: '2026-11-30', entries, kindOf };
    expect(computeActiveWeeks(base).current).toBe(1);
    const four = new Set(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
    expect(computeActiveWeeks({ ...base, sickDays: four })).toMatchObject({ current: 2, record: 2 });
    const three = new Set(['2026-12-07', '2026-12-08', '2026-12-09']);
    expect(computeActiveWeeks({ ...base, sickDays: three }).current).toBe(1);
  });
});
