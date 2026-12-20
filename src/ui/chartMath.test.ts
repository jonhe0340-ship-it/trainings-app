import { describe, expect, it } from 'vitest';
import { nearestIndex, niceScale, project } from './chartMath';

const NICE = [1, 2, 2.5, 5];

/** Prüft, ob ein Schritt die Form f × 10^n mit f ∈ {1, 2, 2.5, 5} hat. */
function isNiceStep(step: number): boolean {
  const exp = Math.floor(Math.log10(step));
  const f = Number((step / Math.pow(10, exp)).toPrecision(10));
  return NICE.includes(f) || f === 10;
}

function checkScale(min: number, max: number, opts?: { zero?: boolean; maxTicks?: number }) {
  const s = niceScale(min, max, opts);
  const maxTicks = opts?.maxTicks ?? 5;
  expect(s.ticks.length).toBeGreaterThanOrEqual(3);
  expect(s.ticks.length).toBeLessThanOrEqual(maxTicks);
  expect(s.min).toBe(s.ticks[0]);
  expect(s.max).toBe(s.ticks[s.ticks.length - 1]);
  expect(s.min).toBeLessThanOrEqual(Math.min(min, max));
  expect(s.max).toBeGreaterThanOrEqual(Math.max(min, max));
  const step = s.ticks[1] - s.ticks[0];
  expect(isNiceStep(step)).toBe(true);
  for (let i = 1; i < s.ticks.length; i++) {
    expect(s.ticks[i] - s.ticks[i - 1]).toBeCloseTo(step, 9);
  }
  return s;
}

describe('niceScale', () => {
  it('liefert runde Ticks für typische Gewichte', () => {
    const s = checkScale(42.5, 62.5);
    // Schritt 5 ergäbe 6 Ticks (40…65) → nächster runder Schritt 10
    expect(s.ticks).toEqual([40, 50, 60, 70]);
  });

  it('beginnt bei zero=true bei 0', () => {
    const s = checkScale(12, 87, { zero: true });
    expect(s.min).toBe(0);
    expect(s.ticks).toEqual([0, 25, 50, 75, 100]);
  });

  it('spreizt min===max sinnvoll auf', () => {
    const s = checkScale(60, 60);
    expect(s.min).toBeLessThan(60);
    expect(s.max).toBeGreaterThan(60);
    const z = checkScale(0, 0);
    expect(z.ticks[0]).toBe(0);
    expect(z.max).toBeGreaterThan(0);
  });

  it('kommt mit kleinen Dezimalwerten ohne Rundungsfehler aus', () => {
    const s = checkScale(0.1, 0.37);
    for (const t of s.ticks) expect(String(t).length).toBeLessThan(6);
  });

  it('funktioniert für Pace-Sekunden und große Zahlen', () => {
    checkScale(285, 342);
    checkScale(0, 12345, { zero: true });
    checkScale(-3, 7);
  });

  it('vertauschte Grenzen und maxTicks werden beachtet', () => {
    checkScale(100, 0);
    checkScale(0, 97, { maxTicks: 4 });
  });

  it('nicht endliche Werte führen nicht zum Absturz', () => {
    const s = niceScale(Number.NaN, Infinity);
    expect(s.ticks.length).toBeGreaterThanOrEqual(2);
  });
});

describe('nearestIndex', () => {
  it('leere Liste → -1', () => {
    expect(nearestIndex([], 5)).toBe(-1);
  });
  it('findet den nächsten Punkt', () => {
    const xs = [0, 10, 20, 30];
    expect(nearestIndex(xs, -5)).toBe(0);
    expect(nearestIndex(xs, 4)).toBe(0);
    expect(nearestIndex(xs, 6)).toBe(1);
    expect(nearestIndex(xs, 24.9)).toBe(2);
    expect(nearestIndex(xs, 100)).toBe(3);
    expect(nearestIndex([7], 1000)).toBe(0);
  });
});

describe('project', () => {
  it('bildet linear ab, auch umgekehrt', () => {
    expect(project(5, 0, 10, 0, 100)).toBe(50);
    expect(project(0, 0, 10, 200, 0)).toBe(200);
    expect(project(10, 0, 10, 200, 0)).toBe(0);
  });
  it('leere Domäne → Mitte', () => {
    expect(project(3, 3, 3, 0, 100)).toBe(50);
  });
});
