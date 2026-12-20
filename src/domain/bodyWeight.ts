import { isDateKey } from './dates';
import type { BodyWeight, DateKey } from './types';

/*
 * Körpergewicht: Eingabe lesen, Verlauf, Veränderung. Ein Wert pro Tag.
 */

export const MIN_BODY_KG = 20;
export const MAX_BODY_KG = 400;

/** „72,4“ → 72.4 (eine Nachkommastelle). Leer = `null`, ungültig = `undefined`. */
export function parseBodyKg(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  if (!/^\d{2,3}(\.\d)?$/.test(t)) return undefined;
  const n = Number(t);
  return n >= MIN_BODY_KG && n <= MAX_BODY_KG ? n : undefined;
}

const fmt = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** „72,4 kg“ */
export function formatBodyKg(kg: number): string {
  return `${fmt.format(kg)} kg`;
}

/** Veränderung mit Vorzeichen: „+0,8 kg“, „−1,2 kg“, „±0,0 kg“. */
export function formatChange(delta: number): string {
  const r = Math.round(delta * 10) / 10;
  if (r === 0) return '±0,0 kg';
  return `${r > 0 ? '+' : '−'}${fmt.format(Math.abs(r))} kg`;
}

/** Einträge nach Datum, älteste zuerst. */
export function sortByDate(list: readonly BodyWeight[]): BodyWeight[] {
  return [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Einträge ab `from` (einschließlich; `null` = alle), älteste zuerst. */
export function weightsInPeriod(list: readonly BodyWeight[], from: DateKey | null): BodyWeight[] {
  return sortByDate(list.filter((w) => from === null || w.date >= from));
}

/** Veränderung vom ersten zum letzten Wert der Liste; `null` bei weniger als zwei Werten. */
export function changeOver(sorted: readonly BodyWeight[]): number | null {
  if (sorted.length < 2) return null;
  return Math.round((sorted[sorted.length - 1].kg - sorted[0].kg) * 10) / 10;
}

export function normalizeBodyWeight(raw: unknown): BodyWeight | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id || !isDateKey(r.date)) return null;
  if (typeof r.kg !== 'number' || !Number.isFinite(r.kg) || r.kg < MIN_BODY_KG || r.kg > MAX_BODY_KG) return null;
  const createdAt = typeof r.createdAt === 'number' ? r.createdAt : 0;
  return { id: r.id, date: r.date, kg: r.kg, createdAt, updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : createdAt };
}
