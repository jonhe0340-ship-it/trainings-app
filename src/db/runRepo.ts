import { normalizeRun } from '../domain/runs';
import type { DateKey, Entry, Run, RunIntervals, RunKind } from '../domain/types';
import { read, write } from './db';
import { newId } from './ids';

/*
 * Läufe. Ein gespeicherter Lauf hakt seine Einheit ab (wie ein Krafttraining).
 * Pro Tag und Einheit gibt es höchstens einen Lauf.
 */

/** Alle Läufe, neueste zuerst. Fehlerhafte Datensätze werden übersprungen. */
export function loadRuns(): Promise<Run[]> {
  return read(['runs'], async (tx) => {
    const raw = await tx.objectStore('runs').getAll();
    return raw
      .flatMap((r) => normalizeRun(r) ?? [])
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
  });
}

export class RunAlreadyExists extends Error {
  constructor() {
    super('Für diese Einheit gibt es an diesem Tag schon einen Lauf.');
    this.name = 'RunAlreadyExists';
  }
}

export interface RunInput {
  distanceKm: number;
  durationSec: number;
  intervals?: RunIntervals;
  note?: string;
}

function applyInput(run: Run, input: RunInput): Run {
  const next: Run = { ...run, distanceKm: input.distanceKm, durationSec: input.durationSec };
  delete next.intervals;
  delete next.note;
  if (input.intervals) next.intervals = { ...input.intervals };
  const note = input.note?.trim();
  if (note) next.note = note;
  return next;
}

/**
 * Speichert einen neuen Lauf und hakt die Einheit ab – in einer Transaktion.
 * Ein vorhandenes Abhaken behält seine Uhrzeit, ein Überspringen wird zu „erledigt“.
 */
export function addRun(opts: { date: DateKey; unitTypeId: string; kind: RunKind; input: RunInput; now?: number }): Promise<Run> {
  const now = opts.now ?? Date.now();
  return write('Lauf speichern', ['runs', 'entries'], async (tx) => {
    const runs = tx.objectStore('runs');
    const sameDay = await runs.index('date').getAll(opts.date);
    if (sameDay.some((r) => r.unitTypeId === opts.unitTypeId)) throw new RunAlreadyExists();
    const run = applyInput(
      { id: newId(), date: opts.date, unitTypeId: opts.unitTypeId, kind: opts.kind, distanceKm: 0, durationSec: 0, createdAt: now, updatedAt: now },
      opts.input,
    );
    await runs.put(run);

    const entries = tx.objectStore('entries');
    const existing = await entries.index('dateUnit').get([opts.date, opts.unitTypeId]);
    if (existing?.status === 'done') {
      await entries.put({ ...existing, runId: run.id, updatedAt: now });
    } else {
      const entry: Entry = {
        id: existing?.id ?? newId(),
        date: opts.date,
        unitTypeId: opts.unitTypeId,
        status: 'done',
        at: now,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        runId: run.id,
      };
      if (existing?.workoutId) entry.workoutId = existing.workoutId;
      await entries.put(entry);
    }
    return run;
  });
}

/** Ändert Distanz, Zeit, Intervalle und Notiz eines Laufs. Tag und Einheit bleiben. */
export function updateRun(id: string, input: RunInput, now: number = Date.now()): Promise<Run> {
  return write('Lauf speichern', ['runs'], async (tx) => {
    const store = tx.objectStore('runs');
    const existing = normalizeRun(await store.get(id));
    if (!existing) throw new Error('Den Lauf gibt es nicht mehr.');
    const run = { ...applyInput(existing, input), updatedAt: now };
    await store.put(run);
    return run;
  });
}

/** Löscht einen Lauf. Die Einheit bleibt abgehakt, nur die Verknüpfung entfällt. */
/** Lauf löschen und die Einheit des Tages wieder öffnen – in einem Schritt (⋯-Menü auf Heute). */
export function deleteRunAndEntry(id: string): Promise<void> {
  return write('Lauf löschen', ['runs', 'entries'], async (tx) => {
    const existing = await tx.objectStore('runs').get(id);
    if (!existing) return;
    await tx.objectStore('runs').delete(id);
    const entries = tx.objectStore('entries');
    const entry = await entries.index('dateUnit').get([existing.date, existing.unitTypeId]);
    if (entry?.runId === id) await entries.delete(entry.id);
  });
}

export function deleteRun(id: string): Promise<void> {
  return write('Lauf löschen', ['runs', 'entries'], async (tx) => {
    const existing = await tx.objectStore('runs').get(id);
    if (!existing) return;
    await tx.objectStore('runs').delete(id);
    const entries = tx.objectStore('entries');
    const entry = await entries.index('dateUnit').get([existing.date, existing.unitTypeId]);
    if (entry?.runId === id) {
      const { runId: _removed, ...rest } = entry;
      await entries.put(rest);
    }
  });
}
