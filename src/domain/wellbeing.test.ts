import { describe, expect, it } from 'vitest';
import { addDays, eachDay } from './dates';
import { normalizeDayNote } from './dayNotes';
import type { DayNote, Entry, Run, UnitKind, Workout } from './types';
import {
  buildDays,
  byKind,
  bySleep,
  byRating,
  byWeekday,
  bySkipReason,
  correlations,
  formatR,
  nextDay,
  pearson,
  ratedDays,
  sickDaysComparison,
  strengthOf,
  summarize,
  trainingVsRest,
} from './wellbeing';

const KINDS: Record<string, UnitKind> = { push: 'kraft', longrun: 'lauf', yoga: 'sonstiges' };
const kindOf = (id: string) => KINDS[id];

let seq = 0;
const done = (date: string, unitTypeId = 'push'): Entry => ({ id: `e${++seq}`, date, unitTypeId, status: 'done', at: 0, createdAt: 0, updatedAt: 0 });
const skipped = (date: string, reason: Entry['reason'], unitTypeId = 'push'): Entry => ({
  id: `e${++seq}`,
  date,
  unitTypeId,
  status: 'skipped',
  reason,
  at: 0,
  createdAt: 0,
  updatedAt: 0,
});
const note = (date: string, sleepHours?: number, mood?: number, energy?: number): DayNote => ({ date, sleepHours, mood, energy, updatedAt: 0 });
function workout(date: string, kg: number, reps: number, extra: Partial<Workout> = {}): Workout {
  const t = new Date(`${date}T18:00:00`).getTime();
  return {
    id: `w${++seq}`,
    date,
    unitTypeId: 'push',
    templateId: null,
    title: 'Push',
    status: 'done',
    startedAt: t,
    endedAt: t + 45 * 60000,
    exercises: [{ id: 'x', name: 'Bankdrücken', sets: [{ kg, reps, warmup: false, done: true }] }],
    rest: null,
    createdAt: t,
    updatedAt: t,
    ...extra,
  };
}
const run = (date: string, km: number, sec: number): Run => ({ id: `r${++seq}`, date, unitTypeId: 'longrun', kind: 'long', distanceKm: km, durationSec: sec, createdAt: 0, updatedAt: 0 });

const base = { notes: [] as DayNote[], entries: [] as Entry[], workouts: [] as Workout[], runs: [] as Run[], kindOf };

describe('Tageszeilen', () => {
  it('fasst Training, Volumen, Pace, Rekorde und Bewertung je Tag zusammen', () => {
    const rows = buildDays({
      ...base,
      from: '2026-12-14',
      to: '2026-12-16',
      notes: [note('2026-12-14', 7.5, 4, 5)],
      entries: [done('2026-12-14'), done('2026-12-15', 'longrun'), skipped('2026-12-16', 'keineZeit')],
      workouts: [workout('2026-12-10', 60, 8), workout('2026-12-14', 65, 8, { sleepHours: 5, energy: 2 })],
      runs: [run('2026-12-15', 5, 1500), run('2026-12-15', 5, 1800)],
    });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ weekday: 1, sleep: 7.5, mood: 4, energy: 5, trained: true, kraft: true, volume: 520, sets: 1, minutes: 45, records: 1 });
    // Tag 2: zwei Läufe, Pace gewichtet (3300 s / 10 km)
    expect(rows[1]).toMatchObject({ cardio: true, runKm: 10, pace: 330, sleep: null });
    expect(rows[2]).toMatchObject({ trained: false, skipReasons: ['keineZeit'] });
  });

  it('ohne Tagesnotiz gelten Schlaf und Energie aus dem Training', () => {
    const rows = buildDays({ ...base, from: '2026-12-14', to: '2026-12-14', workouts: [workout('2026-12-14', 60, 8, { sleepHours: 6, energy: 3 })] });
    expect(rows[0]).toMatchObject({ sleep: 6, energy: 3, mood: null });
  });

  it('Tagesnotiz einlesen: ungültige Werte fallen weg', () => {
    expect(normalizeDayNote({ date: '2026-12-14', sleepHours: 30, mood: 6, energy: 3, note: ' ' })).toEqual({ date: '2026-12-14', energy: 3, updatedAt: 0 });
    expect(normalizeDayNote({ date: 'gestern' })).toBeNull();
  });
});

describe('Statistik', () => {
  it('Pearson und Stärke', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
    expect(pearson([1, 2], [1, 2])).toBeNull();
    expect(strengthOf(0.05)).toBe('keiner');
    expect(strengthOf(-0.25)).toBe('schwach');
    expect(strengthOf(0.45)).toBe('mittel');
    expect(strengthOf(-0.8)).toBe('stark');
    expect(formatR(-0.354)).toBe('−0,35');
  });
});

/**
 * Vier Wochen mit klarem Muster: Trainingstage (Mo, Mi, Fr) mit gutem Schlaf und hoher Energie,
 * die anderen Tage mit wenig Schlaf und niedriger Energie.
 */
function patternMonth() {
  const days = eachDay('2026-11-02', '2026-11-29');
  const entries: Entry[] = [];
  const notes: DayNote[] = [];
  const workouts: Workout[] = [];
  days.forEach((d, i) => {
    const weekday = (i % 7) + 1;
    const train = weekday === 1 || weekday === 3 || weekday === 5;
    if (train) {
      entries.push(done(d));
      workouts.push(workout(d, 60 + i, 8));
      notes.push(note(d, 8 + (i % 2) * 0.5, 4 + (i % 2), 4 + (i % 2)));
    } else {
      notes.push(note(d, 5.5 + (i % 2) * 0.5, 2 + (i % 2), 2 + (i % 2)));
      if (weekday === 2) entries.push(skipped(d, 'muede'));
    }
  });
  return buildDays({ ...base, from: days[0], to: days[days.length - 1], notes, entries, workouts });
}

describe('Vergleiche und Stufen', () => {
  const rows = patternMonth();

  it('Trainingstage gegen Ruhetage; Tag danach', () => {
    const [sleep, mood, energy] = trainingVsRest(rows);
    expect(sleep.groups[0].n).toBe(12);
    expect(sleep.groups[1].n).toBe(16);
    expect(energy.groups[0].avg!).toBeGreaterThan(energy.groups[1].avg! + 1.5);
    expect(mood.metric).toBe('mood');
    // Tag nach Training (Di, Do, Sa) ist hier immer ein schlechter Tag
    const after = nextDay(rows).find((c) => c.metric === 'energy')!;
    expect(after.groups[0].avg!).toBeLessThan(after.groups[1].avg!);
  });

  it('nach Art und nach Schlaf-Stufen', () => {
    const energy = byKind(rows).find((c) => c.metric === 'energy')!;
    expect(energy.groups.map((g) => g.label)).toEqual(['Nur Kraft', 'Nur Cardio', 'Kraft + Cardio', 'Kein Training']);
    expect(energy.groups[1].n).toBe(0);
    const sleep = bySleep(rows);
    expect(sleep.map((s) => s.n)).toEqual([8, 8, 0, 12]);
    expect(sleep[3].trainingRate).toBe(1);
    expect(sleep[0].trainingRate).toBe(0);
    expect(sleep[3].avgVolume).toBeGreaterThan(0);
    expect(sleep[0].skipRate).toBe(0.25); // 2 der 4 müden Dienstage liegen in „unter 6 h“
  });

  it('nach Energie, Wochentag und Grund', () => {
    const energy = byRating(rows, 'energy');
    expect(energy.map((e) => e.n)).toEqual([0, 8, 8, 6, 6]);
    expect(energy[4].trainingRate).toBe(1);
    const weekdays = byWeekday(rows);
    expect(weekdays[0]).toMatchObject({ label: 'Mo', n: 4, trainingRate: 1 });
    expect(bySkipReason(rows)[0]).toMatchObject({ reason: 'muede', row: { n: 4 } });
  });

  it('Zusammenhänge', () => {
    const list = correlations(rows);
    const sleepEnergy = list.find((c) => c.id === 'sleep-energy')!;
    expect(sleepEnergy.n).toBe(28);
    expect(sleepEnergy.r!).toBeGreaterThan(0.8);
    expect(list.find((c) => c.id === 'energy-trained')!.r!).toBeGreaterThan(0.8);
    // Pace: keine Läufe → nichts zu sagen
    expect(list.find((c) => c.id === 'sleep-pace')).toMatchObject({ r: null, n: 0 });
  });

  it('Überblick mit Vorzeitraum; zu wenig Daten → keine Aussage', () => {
    const half = rows.slice(14);
    const s = summarize(half, rows.slice(0, 14));
    expect(s.map((m) => m.metric)).toEqual(['sleep', 'mood', 'energy']);
    expect(s[0].n).toBe(14);
    expect(ratedDays(rows)).toBe(28);
    const few = rows.slice(0, 4);
    expect(correlations(few).every((c) => c.r === null)).toBe(true);
  });

  it('leerer Zeitraum ohne Bewertungen', () => {
    const empty = buildDays({ ...base, from: '2026-12-01', to: addDays('2026-12-01', 6) });
    expect(ratedDays(empty)).toBe(0);
    expect(summarize(empty, [])[0]).toMatchObject({ avg: null, n: 0 });
  });
});

describe('Kranktage in der Analyse', () => {
  it('zählen nicht als „ohne Training“, eigener Vergleich', () => {
    const notes: DayNote[] = [];
    const entries: Entry[] = [];
    const days = eachDay('2026-11-01', '2026-11-30');
    days.forEach((d, i) => {
      if (i < 6) notes.push({ date: d, sick: 'krank', energy: 1, updatedAt: 0 });
      else if (i % 2 === 0) {
        entries.push(done(d));
        notes.push(note(d, 8, 4, 4));
      } else notes.push(note(d, 7, 3, 3));
    });
    const rows = buildDays({ ...base, from: days[0], to: days[days.length - 1], notes, entries });
    expect(rows.filter((r) => r.sick)).toHaveLength(6);
    const energy = trainingVsRest(rows).find((c) => c.metric === 'energy')!;
    expect(energy.groups[1]).toMatchObject({ n: 12, avg: 3 }); // ohne die 6 Kranktage
    expect(bySleep(rows).reduce((s, b) => s + b.n, 0)).toBe(24);
    expect(sickDaysComparison(rows).find((c) => c.metric === 'energy')!.groups[0]).toMatchObject({ n: 6, avg: 1 });
  });
});

describe('Sauna je Tag', () => {
  it('„keine Sauna“ nur an bewerteten Tagen ab dem ersten Eintrag, sonst unbekannt', () => {
    const notes = [
      { date: '2026-12-01', mood: 3, updatedAt: 0 },
      { date: '2026-12-02', sauna: true as const, updatedAt: 0 },
      { date: '2026-12-03', mood: 4, updatedAt: 0 },
      { date: '2026-12-04', note: 'nur Text', updatedAt: 0 },
    ];
    const input = { notes, entries: [], workouts: [], runs: [], kindOf: () => undefined };
    expect(buildDays({ ...input, from: '2026-12-01', to: '2026-12-05' }).map((r) => r.sauna)).toEqual([null, true, false, null, null]);
    // Erster Saunatag liegt vor dem Zeitraum: gilt trotzdem
    expect(buildDays({ ...input, from: '2026-12-03', to: '2026-12-03' })[0].sauna).toBe(false);
  });
});
