/*
 * Beispieldaten für ein halbes Jahr (nur für Screenshots und Tests, nie in der App).
 * Feste Zufallsfolge, damit jedes Bild gleich aussieht. Eingebaute Muster:
 * - nach Beine: längerer Schlaf, am Folgetag weniger Energie
 * - nach Abendtraining (19 Uhr): kürzerer Schlaf
 * - Wochenende: längerer Schlaf
 * - wenig Schlaf → weniger Energie → häufiger übersprungen, weniger Volumen, langsamere Pace
 * - Trainingstage: etwas bessere Stimmung; 3 Tage am Stück: weniger Energie
 */
import type { Page } from '@playwright/test';

const PLAN: Record<number, string[]> = { 1: ['push', 'bauch'], 2: ['pull'], 3: ['intervalle'], 4: ['push', 'beine', 'bauch'], 5: ['pull', 'shortrun'], 6: [], 7: ['longrun'] };
const HOUR: Record<number, number> = { 1: 7, 2: 19, 3: 7, 4: 19, 5: 19, 6: 10, 7: 10 };
const KRAFT = ['push', 'pull', 'beine', 'bauch'];
const RUN_KM: Record<string, number> = { intervalle: 6, shortrun: 5, longrun: 12 };
const EXERCISES: Record<string, Array<[string, number, number]>> = {
  push: [['Bankdrücken', 60, 8], ['Schulterdrücken', 30, 10], ['Dips', 0, 12]],
  pull: [['Klimmzüge', 0, 8], ['Rudern', 55, 10], ['Bizepscurls', 14, 12]],
  beine: [['Kniebeugen', 80, 8], ['Kreuzheben', 100, 6], ['Ausfallschritte', 20, 10]],
  bauch: [['Crunches', 0, 20], ['Planks', 0, 3]],
};

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function addDays(d: string, n: number): string {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
const weekday = (d: string) => ((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function halfYear(from: string, days: number) {
  const r = rng(42);
  const noise = (a: number) => (r() + r() + r() - 1.5) * a;
  const notes: object[] = [];
  const entries: object[] = [];
  const workouts: object[] = [];
  const runs: object[] = [];
  const hist: Array<{ trained: boolean; beine: boolean; evening: boolean }> = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const wd = weekday(date);
    const prev = hist[i - 1];
    const sick = (i >= 40 && i <= 43) || (i >= 121 && i <= 122);
    let sleep = 7.3 + noise(1.2) + (wd >= 6 ? 0.8 : 0) + (prev?.beine ? 0.8 : 0) - (prev?.evening ? 0.7 : 0);
    sleep = Math.round(clamp(sleep, 4.5, 10.5) * 2) / 2;
    const streak3 = i >= 3 && hist[i - 1].trained && hist[i - 2].trained && hist[i - 3].trained;
    const energy = Math.round(clamp(3 + (sleep - 7.3) * 0.9 + noise(1.3) - (prev?.beine ? 1 : 0) - (streak3 ? 0.6 : 0) - (sick ? 2 : 0), 1, 5));
    const planned = sick ? [] : PLAN[wd];
    let trained = false;
    let beine = false;
    const hour = HOUR[wd];
    for (const unit of planned) {
      const skip = r() < (energy <= 2 ? 0.55 : 0.07);
      const at = new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).getTime();
      const id = `hj-${date}-${unit}`;
      if (skip) {
        entries.push({ id: `e-${id}`, date, unitTypeId: unit, status: 'skipped', reason: energy <= 2 ? 'muede' : 'keineZeit', at, createdAt: at, updatedAt: at });
        continue;
      }
      trained = true;
      if (unit === 'beine') beine = true;
      if (KRAFT.includes(unit)) {
        const progress = 1 + i * 0.0015;
        const form = 1 + (sleep - 7.3) * 0.04 + (energy - 3) * 0.03;
        workouts.push({
          id,
          date,
          unitTypeId: unit,
          templateId: null,
          title: unit[0].toUpperCase() + unit.slice(1),
          status: 'done',
          startedAt: at,
          endedAt: at + (45 + Math.round(noise(10))) * 60_000,
          rest: null,
          exercises: EXERCISES[unit].map(([name, kg, reps], j) => ({
            id: `${id}-${j}`,
            name,
            sets: [0, 1, 2].map(() => ({ kg: kg ? Math.round((kg * progress * form) / 2.5) * 2.5 : null, reps: Math.max(1, Math.round(reps * (kg ? 1 : form))), warmup: false, done: true })),
          })),
          createdAt: at,
          updatedAt: at,
        });
      } else {
        const km = RUN_KM[unit];
        const pace = Math.round(345 - i * 0.12 - (sleep - 7.3) * 9 - (energy - 3) * 6 + noise(10));
        runs.push({ id, date, unitTypeId: unit, kind: unit === 'intervalle' ? 'intervall' : unit === 'shortrun' ? 'short' : 'long', distanceKm: km, durationSec: km * pace, createdAt: at, updatedAt: at });
      }
      entries.push({ id: `e-${id}`, date, unitTypeId: unit, status: 'done', at: at + 3_000_000, createdAt: at, updatedAt: at, ...(KRAFT.includes(unit) ? { workoutId: id } : {}) });
    }
    const mood = Math.round(clamp(3.1 + (energy - 3) * 0.45 + (trained ? 0.45 : 0) + noise(1.2) - (sick ? 1.2 : 0), 1, 5));
    const note: Record<string, unknown> = { date, sleepHours: sleep, mood, energy, updatedAt: 0 };
    if (sick) note.sick = i < 100 ? 'krank' : 'verletzt';
    // Ab und zu vergessen einzutragen
    if (r() > 0.08) notes.push(note);
    hist.push({ trained, beine, evening: trained && hour >= 19 });
  }
  return { notes, entries, workouts, runs };
}

/** Schreibt die Beispieldaten direkt in die Datenbank und lädt neu. */
export async function seedHalfYear(page: Page, from: string, days: number): Promise<void> {
  const data = halfYear(from, days);
  await page.evaluate(async (d) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('trainings-app');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction(['dayNotes', 'entries', 'workouts', 'runs'], 'readwrite');
    for (const n of d.notes) tx.objectStore('dayNotes').put(n);
    for (const e of d.entries) tx.objectStore('entries').put(e);
    for (const w of d.workouts) tx.objectStore('workouts').put(w);
    for (const r of d.runs) tx.objectStore('runs').put(r);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, data);
  await page.reload();
}
