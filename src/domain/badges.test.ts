import { describe, expect, it } from 'vitest';
import {
  accumulate,
  buildTrack,
  computeBadges,
  formatTonnes,
  progressRatio,
  progressText,
  tierAriaLabel,
  valueText,
} from './badges';
import type { BadgeCategory, BadgeReport } from './badges';
import { addDays, eachDay } from './dates';
import { makePlanResolver } from './plan';
import type { DateKey, Entry, PlanVersion, SkipReason, Workout } from './types';

// Einfacher Plan: jeden Tag genau eine Einheit „a“.
const daily: PlanVersion = { id: 'p', validFrom: '2000-01-01', days: [['a'], ['a'], ['a'], ['a'], ['a'], ['a'], ['a']], createdAt: 0 };
const planned = makePlanResolver([daily], []);

let seq = 0;
function done(date: DateKey, unitTypeId = 'a'): Entry {
  seq += 1;
  return { id: `e${seq}`, date, unitTypeId, status: 'done', at: 0, createdAt: 0, updatedAt: 0 };
}
function skip(date: DateKey, reason: SkipReason, unitTypeId = 'a'): Entry {
  seq += 1;
  return { id: `e${seq}`, date, unitTypeId, status: 'skipped', reason, at: 0, createdAt: 0, updatedAt: 0 };
}
/** Fertiges Training mit genau einem Arbeitssatz kg × reps. */
function workout(date: DateKey, kg: number, reps = 1, status: Workout['status'] = 'done'): Workout {
  seq += 1;
  return {
    id: `w${seq}`,
    date,
    unitTypeId: 'kraft',
    templateId: null,
    title: 'Push A',
    status,
    startedAt: 0,
    endedAt: status === 'done' ? 1 : null,
    exercises: [{ id: 'x', name: 'Bankdrücken', sets: [{ kg, reps, warmup: false, done: true }] }],
    rest: null,
    createdAt: 0,
    updatedAt: 0,
  };
}

const TODAY = '2026-12-19';

function badges(entries: Entry[], workouts: Workout[] = [], streakStart = '2026-01-01'): BadgeReport {
  return computeBadges({ today: TODAY, streakStart, planned, entries, workouts });
}
function track(r: BadgeReport, c: BadgeCategory) {
  const t = r.tracks.find((x) => x.category === c);
  if (!t) throw new Error(c);
  return t;
}
function reachedOn(r: BadgeReport, c: BadgeCategory, threshold: number) {
  return track(r, c).tiers.find((t) => t.threshold === threshold)?.reachedOn;
}

describe('Leere Daten', () => {
  it('nichts erreicht, Fortschritt zur ersten Stufe', () => {
    const r = badges([], [], TODAY);
    expect(r.reached).toBe(0);
    expect(r.total).toBe(27);
    for (const t of r.tracks) {
      expect(t.value).toBe(0);
      expect(t.tiers.every((x) => x.reachedOn === null)).toBe(true);
    }
    expect(track(r, 'einheiten').next).toBe(1);
    expect(track(r, 'streak').next).toBe(3);
    expect(progressText(track(r, 'einheiten'))).toBe('Erste Stufe: 1');
    expect(progressText(track(r, 'volumen'))).toBe('Erste Stufe: 1 t');
    expect(progressText(track(r, 'streak'))).toBe('Erste Stufe: 3');
  });
});

describe('Einheiten', () => {
  it('Schwellen und Datum der Erreichung', () => {
    // 12 Tage hintereinander je eine Einheit, ab 1. Dezember
    const days = eachDay('2026-12-01', '2026-12-12');
    const r = badges(days.map((d) => done(d)));
    const t = track(r, 'einheiten');
    expect(t.value).toBe(12);
    expect(reachedOn(r, 'einheiten', 1)).toBe('2026-12-01');
    expect(reachedOn(r, 'einheiten', 10)).toBe('2026-12-10');
    expect(reachedOn(r, 'einheiten', 25)).toBeNull();
    expect(t.next).toBe(25);
    expect(t.previous).toBe(10);
    expect(progressText(t)).toBe('noch 13 bis 25');
    expect(progressRatio(t)).toBeCloseTo(2 / 15);
  });

  it('Reihenfolge der Daten spielt keine Rolle', () => {
    const r = badges([done('2026-12-05'), done('2026-12-01')]);
    expect(reachedOn(r, 'einheiten', 1)).toBe('2026-12-01');
  });

  it('Gleichstand am selben Tag: mehrere Einheiten an einem Tag erreichen die Schwelle', () => {
    const entries = [
      ...eachDay('2026-12-01', '2026-12-08').map((d) => done(d)),
      done('2026-12-09', 'a'),
      done('2026-12-09', 'b'),
      done('2026-12-09', 'c'),
    ];
    const r = badges(entries);
    expect(track(r, 'einheiten').value).toBe(11);
    expect(reachedOn(r, 'einheiten', 10)).toBe('2026-12-09');
  });

  it('übersprungene Einheiten zählen nicht – auch nicht „An anderem Tag gemacht“', () => {
    const r = badges([skip('2026-12-01', 'andererTag'), skip('2026-12-02', 'krank'), skip('2026-12-03', 'keineZeit')]);
    expect(track(r, 'einheiten').value).toBe(0);
    expect(r.reached).toBe(0);
  });

  it('gelöschte Einträge: Erfolg verschwindet wieder', () => {
    const entries = eachDay('2026-12-01', '2026-12-10').map((d) => done(d));
    expect(reachedOn(badges(entries), 'einheiten', 10)).toBe('2026-12-10');
    expect(reachedOn(badges(entries.slice(1)), 'einheiten', 10)).toBeNull();
  });
});

describe('Streaks', () => {
  it('Datum = Tag, an dem der Rekord die Schwelle erreichte', () => {
    // 1.–7.12. alles erledigt, 8.12. verpasst, danach wieder 3 Tage
    const entries = [...eachDay('2026-12-01', '2026-12-07').map((d) => done(d)), ...eachDay('2026-12-09', '2026-12-11').map((d) => done(d))];
    const r = badges(entries, [], '2026-12-01');
    const t = track(r, 'streak');
    expect(t.value).toBe(7);
    expect(reachedOn(r, 'streak', 3)).toBe('2026-12-03');
    expect(reachedOn(r, 'streak', 7)).toBe('2026-12-07');
    expect(reachedOn(r, 'streak', 14)).toBeNull();
    expect(progressText(t)).toBe('noch 7 bis 14');
  });

  it('„An anderem Tag gemacht“ ist neutral: zählt nicht, unterbricht nicht', () => {
    const entries = [done('2026-12-01'), skip('2026-12-02', 'andererTag'), done('2026-12-03'), done('2026-12-04')];
    const r = badges(entries, [], '2026-12-01');
    expect(track(r, 'streak').value).toBe(3);
    expect(reachedOn(r, 'streak', 3)).toBe('2026-12-04');
    // und als Einheit zählt der Tag nicht
    expect(track(r, 'einheiten').value).toBe(3);
  });

  it('nur gezählt ab dem Streak-Start', () => {
    const entries = eachDay('2026-12-01', '2026-12-05').map((d) => done(d));
    const r = badges(entries, [], '2026-12-04');
    expect(track(r, 'streak').value).toBe(2);
    expect(reachedOn(r, 'streak', 3)).toBeNull();
  });
});

describe('Trainings und Volumen', () => {
  it('nur fertige Trainings zählen', () => {
    const r = badges([], [workout('2026-12-01', 50, 10), workout('2026-12-02', 100, 10, 'active')]);
    expect(track(r, 'trainings').value).toBe(1);
    expect(track(r, 'volumen').value).toBe(500);
    expect(reachedOn(r, 'trainings', 1)).toBe('2026-12-01');
  });

  it('Volumen: mehrere Stufen am selben Tag erreicht', () => {
    const r = badges([], [workout('2026-12-01', 100, 8), workout('2026-12-03', 120, 50)]);
    // 800 kg, dann +6000 kg = 6800 kg
    expect(track(r, 'volumen').value).toBe(6800);
    expect(reachedOn(r, 'volumen', 1000)).toBe('2026-12-03');
    expect(reachedOn(r, 'volumen', 5000)).toBe('2026-12-03');
    expect(reachedOn(r, 'volumen', 10000)).toBeNull();
    expect(progressText(track(r, 'volumen'))).toBe('noch 3,2 t bis 10 t');
  });

  it('Aufwärmsätze und nicht abgehakte Sätze zählen nicht fürs Volumen', () => {
    const w = workout('2026-12-01', 100, 10);
    w.exercises[0].sets.push({ kg: 100, reps: 10, warmup: true, done: true }, { kg: 100, reps: 10, warmup: false, done: false });
    expect(track(badges([], [w]), 'volumen').value).toBe(1000);
  });

  it('gelöschtes Training: Stufe ist wieder offen', () => {
    const ws = [workout('2026-12-01', 100, 6), workout('2026-12-02', 100, 6)];
    expect(reachedOn(badges([], ws), 'volumen', 1000)).toBe('2026-12-02');
    expect(reachedOn(badges([], ws.slice(1)), 'volumen', 1000)).toBeNull();
  });

  it('Summe ohne Rundungsfehler (0,1 + 0,2)', () => {
    expect(accumulate([{ date: TODAY, amount: 0.1 }, { date: TODAY, amount: 0.2 }])[1].value).toBe(0.3);
  });
});

describe('Texte', () => {
  it('Tonnen', () => {
    expect(formatTonnes(0)).toBe('0 kg');
    expect(formatTonnes(420.6)).toBe('420 kg');
    expect(formatTonnes(1000)).toBe('1 t');
    expect(formatTonnes(4990)).toBe('4,9 t'); // abgerundet, nie zu früh „5 t“
    expect(formatTonnes(250_000)).toBe('250 t');
  });

  it('aria-labels', () => {
    expect(tierAriaLabel('einheiten', { threshold: 25, reachedOn: '2026-12-17' })).toBe('25 Einheiten – erreicht am 17. Dezember 2026');
    expect(tierAriaLabel('einheiten', { threshold: 50, reachedOn: null })).toBe('50 Einheiten – noch nicht erreicht');
    expect(tierAriaLabel('volumen', { threshold: 10000, reachedOn: null })).toBe('10 t Gesamtvolumen – noch nicht erreicht');
    expect(tierAriaLabel('streak', { threshold: 7, reachedOn: '2026-03-29' })).toBe('7 Tage alles erledigt – erreicht am 29. März 2026');
    expect(tierAriaLabel('trainings', { threshold: 1, reachedOn: null })).toBe('1 Training – noch nicht erreicht');
  });

  it('Wert-Sätze', () => {
    expect(valueText('einheiten', 42)).toBe('42 Einheiten erledigt');
    expect(valueText('einheiten', 1)).toBe('1 Einheit erledigt');
    expect(valueText('trainings', 1)).toBe('1 Training beendet');
    expect(valueText('volumen', 12_400)).toBe('12,4 t bewegt');
  });

  it('alle Stufen erreicht', () => {
    const points = [{ date: TODAY, value: 1000 }];
    const t = buildTrack('einheiten', points, 1000);
    expect(t.next).toBeNull();
    expect(progressText(t)).toBe('Alle Stufen erreicht');
    expect(progressRatio(t)).toBe(1);
  });

  it('Datum über Zeitumstellung stabil (TZ Europe/Berlin)', () => {
    const entries = eachDay('2026-03-27', addDays('2026-03-27', 3)).map((d) => done(d));
    const r = badges(entries, [], '2026-03-27');
    expect(reachedOn(r, 'streak', 3)).toBe('2026-03-29');
  });
});
