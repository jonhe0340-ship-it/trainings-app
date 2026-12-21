import { describe, expect, it } from 'vitest';
import { scoreLevel, sleepFactor, trainingDone, wellbeingDone, wellbeingScore } from './todayCheck';
import type { DayNote, Entry } from './types';

const note = (p: Partial<DayNote>): DayNote => ({ date: '2026-12-21', updatedAt: 0, ...p });
const entry = { id: 'e', date: '2026-12-21', unitTypeId: 'push', status: 'skipped', at: 0, createdAt: 0, updatedAt: 0 } as Entry;

describe('Tages-Checkliste', () => {
  it('Befinden erst mit Schlaf, Stimmung und Energie erledigt', () => {
    expect(wellbeingDone(undefined)).toBe(false);
    expect(wellbeingDone(note({ mood: 4, energy: 3 }))).toBe(false);
    expect(wellbeingDone(note({ sleepHours: 0, mood: 1, energy: 1 }))).toBe(true);
  });

  it('Training: jeder Eintrag zählt, auch übersprungen oder krank', () => {
    expect(trainingDone([], undefined)).toBe(false);
    expect(trainingDone([], note({ mood: 3 }))).toBe(false);
    expect(trainingDone([entry], undefined)).toBe(true);
    expect(trainingDone([], note({ sick: 'verletzt' }))).toBe(true);
  });
});

describe('Befindens-Wert', () => {
  it('Schlaf: 7–9 h ideal', () => {
    expect([3, 5, 7, 8, 9, 10.5, 12, 14].map(sleepFactor)).toEqual([0, 0.5, 1, 1, 1, 0.75, 0.5, 0.5]);
  });

  it('1 bis 100, fest nach Formel', () => {
    expect(wellbeingScore(note({ sleepHours: 8, mood: 5, energy: 5 }))).toBe(100);
    expect(wellbeingScore(note({ sleepHours: 2, mood: 1, energy: 1 }))).toBe(1);
    // 0,4·0,75 + 0,35·0,5 + 0,25·0,5 = 0,6 → 1 + 99·0,6 = 60,4
    expect(wellbeingScore(note({ sleepHours: 5, mood: 4, energy: 3 }))).toBe(60);
    expect(wellbeingScore(note({ mood: 5, energy: 5 }))).toBeNull();
    expect(wellbeingScore(undefined)).toBeNull();
  });

  it('Einordnung', () => {
    expect([100, 70, 69, 40, 39, 1].map(scoreLevel)).toEqual(['gut', 'gut', 'mittel', 'mittel', 'schlecht', 'schlecht']);
  });
});
