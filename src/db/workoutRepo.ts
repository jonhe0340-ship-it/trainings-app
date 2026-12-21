import { buildExercises, newWorkout, normalizeWorkout } from '../domain/workouts';
import type { DateKey, Entry, Template, Workout } from '../domain/types';
import { read, write } from './db';
import type { WriteTx } from './db';
import { newId } from './ids';

/*
 * Krafttrainings. Höchstens ein Training läuft gleichzeitig (`status: 'active'`).
 * Es wird bei jeder Änderung gespeichert und überlebt so einen Neustart der App.
 */

/** Alle Trainings, neueste zuerst. Fehlerhafte Datensätze werden repariert bzw. übersprungen. */
export function loadWorkouts(): Promise<Workout[]> {
  return read(['workouts'], async (tx) => {
    const raw = await tx.objectStore('workouts').getAll();
    return raw.flatMap((r) => normalizeWorkout(r) ?? []).sort((a, b) => b.startedAt - a.startedAt);
  });
}

export class TrainingAlreadyRunning extends Error {
  constructor() {
    super('Es läuft schon ein Training. Beende oder verwirf es zuerst.');
    this.name = 'TrainingAlreadyRunning';
  }
}

/**
 * Startet ein Training für eine Einheit. Übungen kommen aus der Vorlage, vorbefüllt mit den
 * Werten vom letzten Mal. Ohne Vorlage beginnt es leer.
 */
export function startWorkout(opts: {
  date: DateKey;
  unitTypeId: string;
  template: Template | null;
  title: string;
  now?: number;
}): Promise<Workout> {
  const now = opts.now ?? Date.now();
  return write('Training starten', ['workouts'], async (tx) => {
    const store = tx.objectStore('workouts');
    if ((await store.index('status').count('active')) > 0) throw new TrainingAlreadyRunning();
    const history = (await store.getAll()).flatMap((r) => normalizeWorkout(r) ?? []);
    const workout = newWorkout({
      id: newId(),
      date: opts.date,
      unitTypeId: opts.unitTypeId,
      template: opts.template,
      title: opts.title,
      exercises: buildExercises(opts.template, history, now, newId),
      now,
    });
    await store.put(workout);
    return workout;
  });
}

/**
 * Speichert Änderungen (laufend oder im Verlauf). Gibt es das Training nicht mehr oder hat sich
 * sein Status inzwischen geändert (beendet, verworfen), passiert nichts – so überschreibt ein
 * verspätetes automatisches Speichern nichts.
 */
export function saveWorkout(w: Workout, now: number = Date.now()): Promise<void> {
  return write('Training speichern', ['workouts'], async (tx) => {
    const store = tx.objectStore('workouts');
    const existing = await store.get(w.id);
    if (!existing || existing.status !== w.status) return;
    await store.put({ ...structuredClone(w), createdAt: existing.createdAt, updatedAt: now });
  });
}

/** Hakt die Einheit des Trainings ab und verknüpft sie. Ein vorhandenes Abhaken behält seine Uhrzeit. */
async function linkEntry(tx: WriteTx, w: Workout, now: number): Promise<void> {
  const store = tx.objectStore('entries');
  const existing = await store.index('dateUnit').get([w.date, w.unitTypeId]);
  if (existing?.status === 'done') {
    await store.put({ ...existing, workoutId: w.id, updatedAt: now });
    return;
  }
  const entry: Entry = {
    id: existing?.id ?? newId(),
    date: w.date,
    unitTypeId: w.unitTypeId,
    status: 'done',
    at: now,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    workoutId: w.id,
  };
  if (existing?.runId) entry.runId = existing.runId;
  await store.put(entry);
}

/**
 * Schließt das laufende Training ab (mit dem übergebenen, neuesten Stand) und hakt die
 * zugehörige Einheit ab – beides in einer Transaktion: entweder alles oder nichts.
 */
export function finishWorkout(w: Workout, now: number = Date.now()): Promise<Workout> {
  return write('Training beenden', ['workouts', 'entries'], async (tx) => {
    const store = tx.objectStore('workouts');
    const existing = await store.get(w.id);
    if (!existing) throw new Error('Das Training gibt es nicht mehr.');
    if (existing.status === 'done') return normalizeWorkout(existing) as Workout;
    const done: Workout = { ...structuredClone(w), status: 'done', endedAt: now, rest: null, createdAt: existing.createdAt, updatedAt: now };
    await store.put(done);
    await linkEntry(tx, done, now);
    return done;
  });
}

/** Verwirft das laufende Training. Es wurde noch nichts abgehakt, also bleibt nichts zurück. */
export function discardWorkout(id: string): Promise<void> {
  return write('Training verwerfen', ['workouts'], async (tx) => {
    const store = tx.objectStore('workouts');
    const existing = await store.get(id);
    if (existing?.status === 'active') await store.delete(id);
  });
}

/**
 * Löscht ein Training aus dem Verlauf. Die Einheit bleibt abgehakt, nur die Verknüpfung entfällt.
 */
/**
 * Training löschen und die Einheit des Tages wieder öffnen (Abhaken entfernen) – in einem Schritt.
 * Für „Löschen“ und „Neu anfangen“ im ⋯-Menü auf Heute.
 */
export function deleteWorkoutAndEntry(id: string): Promise<void> {
  return write('Training löschen', ['workouts', 'entries'], async (tx) => {
    const existing = await tx.objectStore('workouts').get(id);
    if (!existing) return;
    await tx.objectStore('workouts').delete(id);
    const entries = tx.objectStore('entries');
    const key = await entries.index('dateUnit').getKey([existing.date, existing.unitTypeId]);
    const entry = key !== undefined ? await entries.get(key) : undefined;
    if (key !== undefined && entry?.workoutId === id) await entries.delete(key);
  });
}

export function deleteWorkout(id: string): Promise<void> {
  return write('Training löschen', ['workouts', 'entries'], async (tx) => {
    const existing = await tx.objectStore('workouts').get(id);
    if (!existing) return;
    await tx.objectStore('workouts').delete(id);
    const entries = tx.objectStore('entries');
    const entry = await entries.index('dateUnit').get([existing.date, existing.unitTypeId]);
    if (entry?.workoutId === id) {
      const { workoutId: _removed, ...rest } = entry;
      await entries.put(rest);
    }
  });
}
