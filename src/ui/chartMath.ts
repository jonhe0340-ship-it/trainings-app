// Reine Rechenhilfen für die selbst gezeichneten Diagramme (ohne DOM).

export interface Scale {
  min: number;
  max: number;
  ticks: number[];
}

/** Rundet Gleitkomma-Artefakte weg (0.30000000000000004 → 0.3). */
function clean(v: number): number {
  const r = Number(v.toPrecision(12));
  return r === 0 ? 0 : r; // -0 vermeiden
}

/**
 * „Schöne“ Achse: 3–5 Ticks mit runden Schritten (1, 2, 2.5, 5 × 10^n),
 * die min..max einschließt. Bei min===max sinnvoll aufspreizen; bei nur
 * positiven Werten und zero=true bei 0 beginnen.
 */
export function niceScale(min: number, max: number, opts: { zero?: boolean; maxTicks?: number } = {}): Scale {
  const maxTicks = Math.max(3, opts.maxTicks ?? 5);
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0;
    max = 1;
  }
  if (min > max) [min, max] = [max, min];
  if (opts.zero) {
    if (min > 0) min = 0;
    if (max < 0) max = 0;
  }
  if (min === max) {
    if (min === 0) {
      max = 1;
    } else {
      // Um ±10 % aufspreizen, aber nicht über die Null hinweg
      const spread = Math.abs(min) * 0.1;
      const lo = min - spread;
      const hi = max + spread;
      min = min > 0 ? Math.max(0, lo) : lo;
      max = max < 0 ? Math.min(0, hi) : hi;
    }
  }

  const range = max - min;
  const factors = [1, 2, 2.5, 5];
  let exp = Math.floor(Math.log10(range / maxTicks)) - 1;
  // Kleinsten runden Schritt suchen, bei dem höchstens maxTicks Ticks entstehen
  for (let guard = 0; guard < 40; guard++, exp++) {
    const base = Math.pow(10, exp);
    for (const f of factors) {
      const step = f * base;
      const first = Math.floor(clean(min / step));
      const last = Math.ceil(clean(max / step));
      if (last - first + 1 <= maxTicks) {
        const ticks: number[] = [];
        for (let i = first; i <= last; i++) ticks.push(clean(i * step));
        return { min: ticks[0], max: ticks[ticks.length - 1], ticks };
      }
    }
  }
  // Sollte nie erreicht werden
  return { min, max, ticks: [min, max] };
}

/** Index des Punkts, dessen x am nächsten an target liegt (xs sortiert). Leere Liste → -1. */
export function nearestIndex(xs: readonly number[], target: number): number {
  if (xs.length === 0) return -1;
  let lo = 0;
  let hi = xs.length - 1;
  // Binäre Suche nach dem ersten Element ≥ target
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(xs[lo - 1] - target) <= Math.abs(xs[lo] - target)) return lo - 1;
  return lo;
}

/** Lineare Abbildung. Leere Domäne → Mitte des Zielbereichs. */
export function project(value: number, domainMin: number, domainMax: number, rangeMin: number, rangeMax: number): number {
  if (domainMax === domainMin) return (rangeMin + rangeMax) / 2;
  return rangeMin + ((value - domainMin) / (domainMax - domainMin)) * (rangeMax - rangeMin);
}
