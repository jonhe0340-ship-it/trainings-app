import { describe, expect, it } from 'vitest';
import type { Run } from './types';
import {
  describeRun,
  formatKm,
  formatKmShort,
  formatPace,
  normalizeRun,
  paceSecPerKm,
  parseDistance,
  parseDuration,
  parseIntervalCount,
  parseMeters,
  parseRest,
  formatRest,
  formatIntervals,
  runTotals,
  runsInPeriod,
  weeklyKm,
} from './runs';
import { formatClock } from './workouts';

let counter = 0;
function run(date: string, distanceKm: number, durationSec: number, extra: Partial<Run> = {}): Run {
  counter += 1;
  return {
    id: `r${counter}`,
    date,
    unitTypeId: 'lauf',
    kind: 'short',
    distanceKm,
    durationSec,
    createdAt: counter,
    updatedAt: counter,
    ...extra,
  };
}

describe('Eingaben lesen', () => {
  it('Distanz: Komma oder Punkt, höchstens 2 Nachkommastellen, 0 < km ≤ 300', () => {
    expect(parseDistance('5,2')).toBe(5.2);
    expect(parseDistance('10.25')).toBe(10.25);
    expect(parseDistance(' 5 ')).toBe(5);
    expect(parseDistance('300')).toBe(300);
    expect(parseDistance('0')).toBeUndefined();
    expect(parseDistance('0,0')).toBeUndefined();
    expect(parseDistance('300,01')).toBeUndefined();
    expect(parseDistance('301')).toBeUndefined();
    expect(parseDistance('5,123')).toBeUndefined();
    expect(parseDistance('-5')).toBeUndefined();
    expect(parseDistance('fünf')).toBeUndefined();
    expect(parseDistance('')).toBeNull();
    expect(parseDistance('   ')).toBeNull();
  });

  it('Dauer: min:s, h:min:s, nur Minuten; Punkt wie Doppelpunkt', () => {
    expect(parseDuration('28:30')).toBe(28 * 60 + 30);
    expect(parseDuration('1:05:20')).toBe(3600 + 5 * 60 + 20);
    expect(parseDuration('45')).toBe(45 * 60);
    expect(parseDuration('28.30')).toBe(28 * 60 + 30);
    expect(parseDuration('1.05.20')).toBe(3920);
    expect(parseDuration(' 28:30 ')).toBe(1710);
  });

  it('Dauer: ungültige Sekunden, 0 und mehr als 24 h werden abgelehnt', () => {
    expect(parseDuration('5:75')).toBeUndefined();
    expect(parseDuration('1:65:00')).toBeUndefined();
    expect(parseDuration('0')).toBeUndefined();
    expect(parseDuration('0:00')).toBeUndefined();
    expect(parseDuration('24:00:00')).toBe(24 * 3600);
    expect(parseDuration('24:00:01')).toBeUndefined();
    expect(parseDuration('1440')).toBe(24 * 3600);
    expect(parseDuration('1441')).toBeUndefined();
    expect(parseDuration('28:3')).toBeUndefined();
    expect(parseDuration('abc')).toBeUndefined();
    expect(parseDuration('')).toBeNull();
  });

  it('Anzahl Intervalle: 1–99', () => {
    expect(parseIntervalCount('8')).toBe(8);
    expect(parseIntervalCount('99')).toBe(99);
    expect(parseIntervalCount('0')).toBeUndefined();
    expect(parseIntervalCount('100')).toBeUndefined();
    expect(parseIntervalCount('2,5')).toBeUndefined();
    expect(parseIntervalCount('')).toBeNull();
  });

  it('Intervall-Länge in Metern: 10–20000', () => {
    expect(parseMeters('400')).toBe(400);
    expect(parseMeters('10')).toBe(10);
    expect(parseMeters('20000')).toBe(20000);
    expect(parseMeters('9')).toBeUndefined();
    expect(parseMeters('20001')).toBeUndefined();
    expect(parseMeters('0400')).toBe(400);
    expect(parseMeters('4,5')).toBeUndefined();
    expect(parseMeters('')).toBeNull();
  });
});

describe('Anzeige', () => {
  it('Pace', () => {
    expect(formatPace(329)).toBe('5:29 /km');
    expect(formatPace(300)).toBe('5:00 /km');
    expect(formatPace(305)).toBe('5:05 /km');
    expect(formatPace(329.6)).toBe('5:30 /km');
    expect(paceSecPerKm({ distanceKm: 5.2, durationSec: 1710 })).toBe(329); // 328,8…
    expect(paceSecPerKm({ distanceKm: 10, durationSec: 3000 })).toBe(300);
  });

  it('Kilometer', () => {
    expect(formatKm(10.25)).toBe('10,25 km');
    expect(formatKm(5.2)).toBe('5,2 km');
    expect(formatKm(5)).toBe('5 km');
    expect(formatKmShort(23.46)).toBe('23,5 km');
  });

  it('Kurzbeschreibung mit und ohne Intervalle', () => {
    const r = run('2026-12-14', 5.2, 1710);
    expect(describeRun(r, formatClock)).toBe('5,2 km · 28:30 · 5:29 /km');
    const i = run('2026-12-14', 6, 1800, { kind: 'intervall', intervals: { count: 8, meters: 400 } });
    expect(describeRun(i, formatClock)).toBe('8 × 400 m · 6 km · 30:00 · 5:00 /km');
  });
});

describe('Wochenkilometer', () => {
  it('Woche beginnt Montag; Läufe außerhalb zählen nicht; Summen auf 2 Stellen', () => {
    // 14.12.2026 ist ein Montag, heute Donnerstag 17.12.
    const runs = [
      run('2026-12-14', 5.1, 1800), // Montag dieser Woche
      run('2026-12-20', 10.23, 3600), // Sonntag dieser Woche
      run('2026-12-13', 7, 2400), // Sonntag der Vorwoche
      run('2026-11-30', 0.1, 60), // Montag vor zwei Wochen
      run('2026-12-06', 0.2, 60), // Sonntag vor zwei Wochen
      run('2026-11-29', 99, 36000), // zu alt
      run('2026-12-21', 50, 18000), // nächste Woche
    ];
    expect(weeklyKm(runs, '2026-12-17', 3)).toEqual([
      { monday: '2026-11-30', km: 0.3, runs: 2 },
      { monday: '2026-12-07', km: 7, runs: 1 },
      { monday: '2026-12-14', km: 15.33, runs: 2 },
    ]);
  });

  it('ohne Läufe: leere Wochen', () => {
    expect(weeklyKm([], '2026-12-14', 2)).toEqual([
      { monday: '2026-12-07', km: 0, runs: 0 },
      { monday: '2026-12-14', km: 0, runs: 0 },
    ]);
  });
});

describe('Zeitraum und Summen', () => {
  const a = run('2026-12-10', 5, 1500, { createdAt: 50 });
  const b = run('2026-12-01', 8, 2400, { kind: 'long' });
  const c = run('2026-12-10', 6, 1800, { createdAt: 10, kind: 'intervall' });
  const d = run('2026-11-20', 10, 3300);

  it('filtert ab Datum (einschließlich), älteste zuerst, am selben Tag nach Erstellung', () => {
    expect(runsInPeriod([a, b, c, d], '2026-12-01').map((r) => r.id)).toEqual([b.id, c.id, a.id]);
    expect(runsInPeriod([a, b, c, d], null).map((r) => r.id)).toEqual([d.id, b.id, c.id, a.id]);
  });

  it('filtert nach Laufart', () => {
    expect(runsInPeriod([a, b, c, d], null, 'long')).toEqual([b]);
    expect(runsInPeriod([a, b, c, d], null, 'short').map((r) => r.id)).toEqual([d.id, a.id]);
    expect(runsInPeriod([a, b, c, d], '2026-12-05', 'long')).toEqual([]);
  });

  it('verändert die Eingabe nicht', () => {
    const list = [a, b];
    runsInPeriod(list, null);
    expect(list).toEqual([a, b]);
  });

  it('Summen ohne Läufe', () => {
    expect(runTotals([])).toEqual({ count: 0, km: 0, durationSec: 0, avgPace: null, bestPace: null, longestKm: null });
  });

  it('Summen: Durchschnitts-Pace = Gesamtzeit / Gesamtdistanz', () => {
    const x = run('2026-12-01', 5, 1500); // 5:00 /km
    const y = run('2026-12-02', 10, 3300); // 5:30 /km
    // Mittel der Paces wäre 315, richtig ist 4800 s / 15 km = 320
    expect(runTotals([x, y])).toEqual({ count: 2, km: 15, durationSec: 4800, avgPace: 320, bestPace: 300, longestKm: 10 });
    expect(runTotals([run('2026-12-01', 0.1, 60), run('2026-12-01', 0.2, 60)]).km).toBe(0.3);
  });
});

describe('Gelesene Läufe absichern', () => {
  const valid = { id: 'r', date: '2026-12-14', unitTypeId: 'lauf', kind: 'long', distanceKm: 12, durationSec: 4000, createdAt: 5, updatedAt: 7 };

  it('übernimmt gültige Läufe unverändert', () => {
    expect(normalizeRun(valid)).toEqual(valid);
    const withExtras = { ...valid, intervals: { count: 8, meters: 400 }, note: 'locker' };
    expect(normalizeRun(withExtras)).toEqual(withExtras);
  });

  it('verwirft Unbrauchbares', () => {
    expect(normalizeRun(null)).toBeNull();
    expect(normalizeRun('lauf')).toBeNull();
    expect(normalizeRun({ ...valid, id: '' })).toBeNull();
    expect(normalizeRun({ ...valid, date: '14.12.2026' })).toBeNull();
    expect(normalizeRun({ ...valid, unitTypeId: undefined })).toBeNull();
    expect(normalizeRun({ ...valid, distanceKm: 0 })).toBeNull();
    expect(normalizeRun({ ...valid, distanceKm: 301 })).toBeNull();
    expect(normalizeRun({ ...valid, distanceKm: '5' })).toBeNull();
    expect(normalizeRun({ ...valid, durationSec: 0 })).toBeNull();
    expect(normalizeRun({ ...valid, durationSec: 24 * 3600 + 1 })).toBeNull();
    expect(normalizeRun({ ...valid, durationSec: Number.NaN })).toBeNull();
  });

  it('repariert fehlerhafte Teile', () => {
    const r = normalizeRun({
      id: 'r',
      date: '2026-12-14',
      unitTypeId: 'lauf',
      kind: 'sprint',
      distanceKm: 5.2,
      durationSec: 1710.4,
      intervals: { count: 8.4, meters: 400.6 },
      note: '',
      extra: 'weg',
    });
    expect(r).toEqual({
      id: 'r',
      date: '2026-12-14',
      unitTypeId: 'lauf',
      kind: 'short',
      distanceKm: 5.2,
      durationSec: 1710,
      createdAt: 0,
      updatedAt: 0,
      intervals: { count: 8, meters: 401 },
    });
    expect(normalizeRun({ ...valid, updatedAt: undefined })?.updatedAt).toBe(5);
    expect(normalizeRun({ ...valid, intervals: { count: 0, meters: 400 } })?.intervals).toBeUndefined();
    expect(normalizeRun({ ...valid, intervals: { count: 8, meters: 0 } })?.intervals).toBeUndefined();
    expect(normalizeRun({ ...valid, intervals: 'kaputt' })?.intervals).toBeUndefined();
    expect(normalizeRun({ ...valid, note: 42 })?.note).toBeUndefined();
  });
});

describe('Pause zwischen Intervallen', () => {
  it('liest Sekunden und min:s', () => {
    expect(parseRest('')).toBeNull();
    expect(parseRest('90')).toBe(90);
    expect(parseRest('1:30')).toBe(90);
    expect(parseRest('1,30')).toBe(90);
    expect(parseRest('0:45')).toBe(45);
    expect(parseRest('0')).toBeUndefined();
    expect(parseRest('61:00')).toBeUndefined();
    expect(parseRest('1:75')).toBeUndefined();
    expect(parseRest('abc')).toBeUndefined();
  });

  it('zeigt die Pause an und übersteht das Einlesen', () => {
    expect(formatRest(90)).toBe('1:30');
    expect(formatIntervals({ count: 8, meters: 400, restSec: 90 })).toBe('8 × 400 m · 1:30 Pause');
    expect(formatIntervals({ count: 8, meters: 400 })).toBe('8 × 400 m');
    const base = { id: 'r', date: '2026-12-14', unitTypeId: 'intervalle', kind: 'intervall', distanceKm: 5, durationSec: 1500 };
    expect(normalizeRun({ ...base, intervals: { count: 8, meters: 400, restSec: 90 } })?.intervals).toEqual({ count: 8, meters: 400, restSec: 90 });
    expect(normalizeRun({ ...base, intervals: { count: 8, meters: 400, restSec: -5 } })?.intervals).toEqual({ count: 8, meters: 400 });
  });
});
