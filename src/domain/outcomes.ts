import { EXCUSED_REASONS, IGNORED_REASON } from './types';
import type { DateKey, Entry } from './types';

/**
 * Zustand einer geplanten Einheit an einem Tag:
 * - done:    abgehakt
 * - excused: übersprungen wegen Krank/Verletzt (unterbricht nichts)
 * - ignored: „An anderem Tag gemacht“ (zählt nirgends, als wäre sie nicht geplant)
 * - missed:  übersprungen aus anderem Grund, oder vergangener Tag ohne Eintrag
 * - open:    heute, noch ohne Eintrag
 * - future:  liegt nach heute
 */
export type Outcome = 'done' | 'excused' | 'ignored' | 'missed' | 'open' | 'future';

export function entryKey(date: DateKey, unitTypeId: string): string {
  return `${date}|${unitTypeId}`;
}

export type EntryLookup = (date: DateKey, unitTypeId: string) => Entry | undefined;

export function makeEntryLookup(entries: readonly Entry[]): EntryLookup {
  const map = new Map<string, Entry>();
  for (const e of entries) map.set(entryKey(e.date, e.unitTypeId), e);
  return (date, unitTypeId) => map.get(entryKey(date, unitTypeId));
}

export function unitOutcome(entry: Entry | undefined, date: DateKey, today: DateKey): Outcome {
  if (entry?.status === 'done') return 'done';
  if (entry?.status === 'skipped') {
    if (entry.reason === IGNORED_REASON) return 'ignored';
    if (entry.reason && EXCUSED_REASONS.has(entry.reason)) return 'excused';
    return 'missed';
  }
  if (date > today) return 'future';
  if (date === today) return 'open';
  return 'missed';
}
