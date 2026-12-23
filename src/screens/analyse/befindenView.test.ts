import { describe, expect, it } from 'vitest';
import type { DayNote, Workout } from '../../domain/types';
import type { Correlation, DayRow } from '../../domain/wellbeing';
import {
  corrBar,
  firstDataDate,
  formatDelta,
  formatKg,
  formatMetricValue,
  formatPercent,
  hasAnyRating,
  metricPoints,
  rangeFor,
  sortCorrelations,
  trainingText,
  trendOf,
} from './befindenView';

const corr = (id: string, r: number | null, n: number): Correlation => ({ id, title: id, basis: '', r, n, positive: '', negative: '' });

const row = (date: string, extra: Partial<DayRow> = {}): DayRow => ({
  date,
  sauna: null,
  weekday: 1,
  sleep: null,
  mood: null,
  sick: false,
  energy: null,
  trained: false,
  unitsDone: 0,
  kraft: false,
  cardio: false,
  volume: 0,
  sets: 0,
  minutes: 0,
  runKm: 0,
  pace: null,
  records: 0,
  skipReasons: [],
  units: [],
  trainHour: null,
  score: null,
  ...extra,
});

describe('rangeFor', () => {
  it('30 Tage enden heute, Vorzeitraum gleich lang direkt davor', () => {
    const r = rangeFor('30', '2026-12-20', null);
    expect(r).toEqual({ from: '2026-11-21', to: '2026-12-20', prevFrom: '2026-10-22', prevTo: '2026-11-20', days: 30 });
  });
  it('Alles beginnt am ersten Tag mit Daten, ohne Daten heute', () => {
    expect(rangeFor('alles', '2026-12-20', '2026-12-01').from).toBe('2026-12-01');
    expect(rangeFor('alles', '2026-12-20', '2026-12-01').days).toBe(20);
    expect(rangeFor('alles', '2026-12-20', null)).toMatchObject({ from: '2026-12-20', days: 1, prevTo: '2026-12-19' });
    // Daten in der Zukunft verschieben den Anfang nicht
    expect(rangeFor('alles', '2026-12-20', '2027-01-01').from).toBe('2026-12-20');
  });
});

describe('firstDataDate / hasAnyRating', () => {
  const note = (date: string, extra: Partial<DayNote> = {}): DayNote => ({ date, updatedAt: 0, ...extra });
  it('nimmt den frühesten Tag, aktive Trainings zählen nicht', () => {
    const workouts = [{ date: '2026-01-01', status: 'active' } as Workout, { date: '2026-03-01', status: 'done' } as Workout];
    expect(firstDataDate({ notes: [note('2026-05-01')], entries: [], workouts, runs: [] })).toBe('2026-03-01');
    expect(firstDataDate({ notes: [], entries: [], workouts: [], runs: [] })).toBeNull();
  });
  it('erkennt Bewertungen in Notizen und Trainings', () => {
    expect(hasAnyRating([note('2026-01-01', { note: 'nur Text' })], [])).toBe(false);
    expect(hasAnyRating([note('2026-01-01', { mood: 3 })], [])).toBe(true);
    expect(hasAnyRating([], [{ sleepHours: 7 } as Workout])).toBe(true);
  });
});

describe('Zahlenformat', () => {
  it('formatiert mit deutschem Komma und Vorzeichen', () => {
    expect(formatDelta(0.34)).toBe('+0,3');
    expect(formatDelta(-0.26)).toBe('−0,3');
    expect(formatDelta(0.04)).toBe('±0,0');
    expect(trendOf(0.04)).toBe('flat');
    expect(trendOf(-0.2)).toBe('down');
    expect(formatMetricValue('sleep', 7.25)).toBe('7,3 h');
    expect(formatMetricValue('mood', 4)).toBe('4,0');
    expect(formatMetricValue('mood', null)).toBe('–');
    expect(formatPercent(0.456)).toBe('46 %');
    expect(formatPercent(null)).toBe('–');
    expect(formatKg(12345.6)).toBe('12.346 kg');
  });
});

describe('Zusammenhänge', () => {
  it('sortiert deutlichste zuerst, ohne Wert ans Ende', () => {
    const sorted = sortCorrelations([corr('a', 0.2, 10), corr('b', null, 3), corr('c', -0.6, 10), corr('d', null, 8)]);
    expect(sorted.map((c) => c.id)).toEqual(['c', 'a', 'd', 'b']);
  });
  it('Balken beginnt in der Mitte', () => {
    expect(corrBar(0.5)).toEqual({ left: 50, width: 25 });
    expect(corrBar(-1)).toEqual({ left: 0, width: 50 });
    expect(corrBar(2)).toEqual({ left: 50, width: 50 });
  });
});

describe('Verlauf', () => {
  it('nur Tage mit Wert, Training im Text', () => {
    const rows = [row('2026-12-01', { mood: 4, trained: true, kraft: true }), row('2026-12-02'), row('2025-12-03', { mood: 2 })];
    const pts = metricPoints(rows, 'mood', '2026-12-20');
    expect(pts).toHaveLength(2);
    expect(pts[0].valueText).toBe('4,0 · Kraft');
    expect(pts[1].label).toContain('2025');
    expect(pts[1].valueText).toBe('2,0 · kein Training');
    expect(trainingText(row('x', { kraft: true, cardio: true, trained: true }))).toBe('Kraft + Cardio');
  });
});
