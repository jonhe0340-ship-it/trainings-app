import { describe, expect, it } from 'vitest';
import { addDays, eachDay, todayKey } from './dates';
import { DEFAULT_PLAN_DAYS } from './defaults';
import { makeEntryLookup } from './outcomes';
import { makePlanResolver } from './plan';
import { computeStreaks, evaluateAll, evaluateAny } from './streaks';
import type { DateKey, DayOverride, Entry, PlanVersion, SkipReason } from './types';

// Standardplan: Mo push+bauch · Di pull · Mi intervalle · Do push+beine+bauch · Fr pull+shortrun · Sa – · So longrun
const standard: PlanVersion = { id: 'std', validFrom: '2000-01-01', days: DEFAULT_PLAN_DAYS, createdAt: 0 };

let seq = 0;
function done(date: DateKey, unitTypeId: string): Entry {
  seq += 1;
  return { id: `e${seq}`, date, unitTypeId, status: 'done', at: 0, createdAt: 0, updatedAt: 0 };
}
function skip(date: DateKey, unitTypeId: string, reason: SkipReason): Entry {
  seq += 1;
  return { id: `e${seq}`, date, unitTypeId, status: 'skipped', reason, at: 0, createdAt: 0, updatedAt: 0 };
}

interface Scenario {
  today: DateKey;
  start: DateKey;
  entries: Entry[];
  versions?: PlanVersion[];
  overrides?: DayOverride[];
}

function run(s: Scenario) {
  const planned = makePlanResolver(s.versions ?? [standard], s.overrides ?? []);
  return computeStreaks({ today: s.today, start: s.start, planned, entry: makeEntryLookup(s.entries) });
}

/** Hakt alle geplanten Einheiten zwischen `from` und `to` ab. */
function doneAll(from: DateKey, to: DateKey, versions: PlanVersion[] = [standard]): Entry[] {
  const planned = makePlanResolver(versions, []);
  return eachDay(from, to).flatMap((d) => planned(d).map((id) => done(d, id)));
}

// Woche vom 14.12.2026 (Mo) bis 20.12.2026 (So)
const MO = '2026-12-14';
const DI = '2026-12-15';
const MI = '2026-12-16';
const DO = '2026-12-17';
const FR = '2026-12-18';
const SA = '2026-12-19';
const SO = '2026-12-20';

describe('Tagesbewertung', () => {
  it('Alles erledigt', () => {
    expect(evaluateAll([])).toBe('neutral');
    expect(evaluateAll(['done', 'done'])).toBe('count');
    expect(evaluateAll(['done', 'open'])).toBe('pending');
    expect(evaluateAll(['done', 'missed'])).toBe('break');
    expect(evaluateAll(['missed', 'open'])).toBe('break'); // nicht mehr erreichbar
    expect(evaluateAll(['done', 'excused'])).toBe('count');
    expect(evaluateAll(['excused', 'ignored'])).toBe('neutral');
  });

  it('Mindestens eine', () => {
    expect(evaluateAny(['done', 'missed'])).toBe('count');
    expect(evaluateAny(['missed', 'open'])).toBe('pending');
    expect(evaluateAny(['missed', 'missed'])).toBe('break');
    expect(evaluateAny(['excused', 'missed'])).toBe('break');
    expect(evaluateAny(['excused'])).toBe('neutral');
  });
});

describe('Rekordtage (optional, für Erfolge)', () => {
  it('meldet jeden Tag, an dem der Rekord „Alles erledigt“ steigt', () => {
    const days: Array<[DateKey, number]> = [];
    const planned = makePlanResolver([standard], []);
    // Mo–Mi erledigt, Do verpasst, Fr erledigt: Rekord steigt nur Mo, Di, Mi
    const entries = [...doneAll(MO, MI), ...doneAll(FR, FR)];
    const r = computeStreaks({ today: FR, start: MO, planned, entry: makeEntryLookup(entries), onAllRecord: (d, n) => days.push([d, n]) });
    expect(days).toEqual([
      [MO, 1],
      [DI, 2],
      [MI, 3],
    ]);
    expect(r.all.record).toBe(3);
  });
});

describe('Streaks', () => {
  it('ohne Einträge: heute offen, nichts gebrochen', () => {
    const r = run({ today: MO, start: MO, entries: [] });
    expect(r.all).toEqual({ current: 0, record: 0, today: 'pending' });
    expect(r.any).toEqual({ current: 0, record: 0, today: 'pending' });
  });

  it('zählt erledigte Tage, ein offener heutiger Tag unterbricht nicht', () => {
    const r = run({ today: DO, start: MO, entries: doneAll(MO, MI) });
    expect(r.all.current).toBe(3);
    expect(r.all.today).toBe('pending');
    expect(r.any.current).toBe(3);
  });

  it('heute: eine erledigt zählt für „Mindestens eine“ sofort, für „Alles erledigt“ erst am Ende', () => {
    const r = run({ today: DO, start: MO, entries: [...doneAll(MO, MI), done(DO, 'push')] });
    expect(r.any.current).toBe(4);
    expect(r.any.today).toBe('count');
    expect(r.all.current).toBe(3);
    expect(r.all.today).toBe('pending');
  });

  it('heute alles erledigt zählt sofort', () => {
    const r = run({ today: DO, start: MO, entries: doneAll(MO, DO) });
    expect(r.all.current).toBe(4);
    expect(r.all.today).toBe('count');
  });

  it('heute: ein normaler Skip bricht „Alles erledigt“ sofort, „Mindestens eine“ erst wenn nichts mehr offen ist', () => {
    const base = doneAll(MO, MI);
    const r1 = run({ today: DO, start: MO, entries: [...base, skip(DO, 'push', 'keineZeit')] });
    expect(r1.all.current).toBe(0);
    expect(r1.all.record).toBe(3);
    expect(r1.any.current).toBe(3);
    expect(r1.any.today).toBe('pending');

    const r2 = run({
      today: DO,
      start: MO,
      entries: [...base, skip(DO, 'push', 'muede'), skip(DO, 'beine', 'muede'), skip(DO, 'bauch', 'muede')],
    });
    expect(r2.any.current).toBe(0);
    expect(r2.any.today).toBe('break');
  });

  it('Ruhetage zählen nie und unterbrechen nicht', () => {
    const r = run({ today: SO, start: FR, entries: [...doneAll(FR, FR), done(SO, 'longrun')] });
    expect(r.all.current).toBe(2); // Fr + So, Sa neutral
  });

  it('ein vergangener geplanter Tag ohne Eintrag zählt als verpasst', () => {
    // Di (pull) fehlt
    const entries = [...doneAll(MO, MO), ...doneAll(MI, DO)];
    const r = run({ today: FR, start: MO, entries });
    expect(r.all.current).toBe(2);
    expect(r.all.record).toBe(2);
    expect(r.byType.pull.current).toBe(0);
  });

  it('Krank und Verletzt unterbrechen nicht und zählen nicht', () => {
    const entries = [...doneAll(MO, MO), skip(DI, 'pull', 'krank'), ...doneAll(MI, MI)];
    const r = run({ today: DO, start: MO, entries });
    expect(r.all.current).toBe(2);
    expect(r.any.current).toBe(2);
    expect(r.byType.pull).toEqual({ current: 0, record: 0, today: 'neutral' });

    const injured = run({
      today: FR,
      start: MO,
      entries: [...doneAll(MO, MI), done(DO, 'push'), skip(DO, 'beine', 'verletzt'), done(DO, 'bauch')],
    });
    expect(injured.all.current).toBe(4);
    expect(injured.byType.beine.current).toBe(0);
    expect(injured.byType.beine.record).toBe(0);
  });

  it('„An anderem Tag gemacht“ wird ignoriert, als wäre die Einheit nicht geplant', () => {
    // Mo: push an anderem Tag gemacht, bauch erledigt → zählt. Di: pull an anderem Tag → neutral.
    const entries = [skip(MO, 'push', 'andererTag'), done(MO, 'bauch'), skip(DI, 'pull', 'andererTag'), ...doneAll(MI, MI)];
    const r = run({ today: DO, start: MO, entries });
    expect(r.all.current).toBe(2);
    expect(r.any.current).toBe(2);
    expect(r.byType.push.current).toBe(0);
    expect(r.byType.push.record).toBe(0);
    expect(r.byType.pull.today).toBe('neutral');
  });

  it('andere Skip-Gründe unterbrechen', () => {
    for (const reason of ['keineZeit', 'muede', 'schuleArbeit', 'keineMotivation', 'sonstiges'] as SkipReason[]) {
      const r = run({ today: MI, start: MO, entries: [...doneAll(MO, MO), skip(DI, 'pull', reason)] });
      expect(r.all.current, reason).toBe(0);
      expect(r.all.record, reason).toBe(1);
    }
  });

  it('eigene Streak je Einheitstyp', () => {
    // Zwei Wochen: push immer erledigt, bauch in Woche 2 am Do verpasst
    const week1 = doneAll(MO, SO);
    const week2 = [
      done('2026-12-21', 'push'),
      done('2026-12-21', 'bauch'),
      done('2026-12-22', 'pull'),
      // Mi 23.12. Intervalle verpasst
      done('2026-12-24', 'push'),
      done('2026-12-24', 'beine'),
    ];
    const r = run({ today: '2026-12-25', start: MO, entries: [...week1, ...week2] });
    expect(r.byType.push.current).toBe(4);
    expect(r.byType.bauch.current).toBe(0);
    expect(r.byType.bauch.record).toBe(3);
    expect(r.byType.beine.current).toBe(2);
    expect(r.byType.longrun.current).toBe(1);
    expect(r.byType.intervalle).toEqual({ current: 0, record: 1, today: 'neutral' });
    // Fr 25.12.: pull + shortrun offen
    expect(r.byType.pull.today).toBe('pending');
    expect(r.byType.pull.current).toBe(3);
  });

  it('Rekord bleibt nach einem Bruch erhalten', () => {
    const entries = [...doneAll(MO, DO), ...doneAll('2026-12-20', '2026-12-22')]; // Fr 18. verpasst
    const r = run({ today: '2026-12-23', start: MO, entries });
    expect(r.all.record).toBe(4);
    expect(r.all.current).toBe(3);
    expect(r.all.today).toBe('pending');
  });

  it('vor dem Startdatum wird nichts gezählt', () => {
    // Mo/Di ohne Einträge, Start ist Mi
    const r = run({ today: FR, start: MI, entries: doneAll(MI, DO) });
    expect(r.all.current).toBe(2);
    expect(r.all.record).toBe(2);
    // Der verpasste Di (pull) liegt vor dem Start; heute (Fr) ist pull offen.
    expect(r.byType.pull).toEqual({ current: 0, record: 0, today: 'pending' });
  });

  it('Startdatum in der Zukunft ergibt null', () => {
    const r = run({ today: MO, start: DI, entries: [] });
    expect(r.all).toEqual({ current: 0, record: 0, today: 'neutral' });
  });

  it('Planwechsel: jeder Tag wird nach dem damals gültigen Plan bewertet', () => {
    // Ab Mi 16.12. ist Mittwoch Ruhetag.
    const v2: PlanVersion = {
      id: 'v2',
      validFrom: MI,
      days: [['push', 'bauch'], ['pull'], [], ['push', 'beine', 'bauch'], ['pull', 'shortrun'], [], ['longrun']],
      createdAt: 1,
    };
    const versions = [standard, v2];
    // Woche davor: Mi 09.12. Intervalle verpasst → bricht
    const before = run({ today: '2026-12-10', start: '2026-12-08', versions, entries: doneAll('2026-12-08', '2026-12-08') });
    expect(before.all.current).toBe(0);
    // Diese Woche: Mi ist neutral, nichts fehlt
    const after = run({ today: DO, start: MO, versions, entries: doneAll(MO, DO, versions) });
    expect(after.all.current).toBe(3);
    expect(after.byType.intervalle).toBeUndefined();
  });

  it('Tagesausnahme: an diesem Tag gilt nur der geänderte Plan', () => {
    const overrides: DayOverride[] = [{ date: DI, unitTypeIds: [], updatedAt: 0 }];
    const r = run({ today: MI, start: MO, overrides, entries: [...doneAll(MO, MO), done(MI, 'intervalle')] });
    expect(r.all.current).toBe(2);
  });

  it('Einträge für nicht geplante Einheiten zählen nicht', () => {
    const r = run({ today: SO, start: SA, entries: [done(SA, 'push')] });
    expect(r.all.current).toBe(0);
    expect(r.byType.push).toBeUndefined();
  });

  it('Nachtragen eines vergangenen Tages schließt die Lücke', () => {
    const without = [...doneAll(MO, MO), ...doneAll(MI, DO)];
    expect(run({ today: FR, start: MO, entries: without }).all.current).toBe(2);
    const withLate = [...without, done(DI, 'pull')];
    expect(run({ today: FR, start: MO, entries: withLate }).all.current).toBe(4);
  });

  it('läuft korrekt über die Zeitumstellung im März', () => {
    // 23.03.2026 (Mo) bis 01.04.2026 (Mi), Umstellung am So 29.03.
    const from = '2026-03-23';
    const today = todayKey(new Date(2026, 3, 1, 0, 30)); // kurz nach Mitternacht
    expect(today).toBe('2026-04-01');
    const r = run({ today, start: from, entries: doneAll(from, today) });
    expect(r.all.current).toBe(9); // 10 Tage, Sa 28.03. ist Ruhetag
    expect(r.byType.longrun.current).toBe(1); // So 29.03.
  });

  it('läuft korrekt über die Zeitumstellung im Oktober', () => {
    const from = '2026-10-19';
    const today = todayKey(new Date(2026, 9, 26, 23, 59));
    expect(today).toBe('2026-10-26');
    const entries = doneAll(from, today);
    const r = run({ today, start: from, entries });
    expect(r.all.current).toBe(7); // 8 Tage, Sa 24.10. Ruhetag
    // Ein verpasster So 25.10. (Tag mit 25 Stunden) bricht genau einmal
    const withoutSunday = entries.filter((e) => e.date !== '2026-10-25');
    const r2 = run({ today, start: from, entries: withoutSunday });
    expect(r2.all.current).toBe(1);
    expect(r2.all.record).toBe(5);
  });

  it('bleibt bei langen Zeiträumen schnell', () => {
    const start = '2024-01-01';
    const today = addDays(start, 3 * 365);
    const entries = doneAll(start, today);
    const t0 = performance.now();
    const r = run({ today, start, entries });
    expect(performance.now() - t0).toBeLessThan(500);
    expect(r.all.current).toBeGreaterThan(900);
  });
});
