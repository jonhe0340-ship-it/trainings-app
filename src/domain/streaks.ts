import { addDays, startOfWeek } from './dates';
import { EXCUSED_REASONS } from './types';
import type { DateKey, Entry, UnitKind } from './types';

/*
 * Die eine Streak (reine Funktion, ohne Datenbank und ohne Uhr), gleich in jedem Trainingsmodus:
 *
 * - Trainingstag: mindestens eine Einheit abgehakt → die Streak wächst um 1.
 * - Krank/Verletzt-Tag: keine Einheit abgehakt, aber eine wegen Krank oder Verletzt übersprungen
 *   → zählt nicht und verbraucht keine Pause.
 * - Ganzer Tag krank/verletzt (Knopf, `sickDays`) zählt genauso.
 * - Jeder andere Tag ist ein Pausentag: Die Streak ist eingefroren, aber nicht kaputt.
 *   Bis zu 3 Pausentage in Folge sind erlaubt; der 4. beendet die Streak.
 * - Heute ist noch nicht vorbei und unterbricht deshalb nie.
 */

export const MAX_PAUSE_DAYS = 3;

export interface StreakReport {
  /** Trainingstage der laufenden Streak. */
  current: number;
  record: number;
  /** Heute schon trainiert? */
  trainedToday: boolean;
  /** Pausentage, die (ohne heute) seit dem letzten Training schon verbraucht sind. */
  pauseUsed: number;
  /** Erlaubte Pausentage ab heute (heute eingeschlossen); 0 = heute trainieren, sonst endet sie. */
  pauseLeft: number;
}

export interface StreakInput {
  today: DateKey;
  /** Erster Tag, der gezählt wird. */
  start: DateKey;
  entries: readonly Entry[];
  /** Tage, die als ganz krank bzw. verletzt markiert sind. */
  sickDays?: ReadonlySet<DateKey>;
  /** Optional: wird an jedem Tag aufgerufen, an dem der Rekord steigt (für Erfolge). */
  onRecord?: (day: DateKey, record: number) => void;
}

type DayKind = 'training' | 'excused' | 'pause';

function dayKinds(entries: readonly Entry[], sickDays: ReadonlySet<DateKey> = new Set()): Map<DateKey, DayKind> {
  const kinds = new Map<DateKey, DayKind>();
  for (const d of sickDays) kinds.set(d, 'excused');
  for (const e of entries) {
    if (e.status === 'done') kinds.set(e.date, 'training');
    else if (e.reason && EXCUSED_REASONS.has(e.reason) && kinds.get(e.date) !== 'training') kinds.set(e.date, 'excused');
  }
  return kinds;
}

export function computeStreak(input: StreakInput): StreakReport {
  const { today, start } = input;
  const kinds = dayKinds(input.entries, input.sickDays);
  let current = 0;
  let record = 0;
  let pauseUsed = 0;

  for (let day = start; day <= today; day = addDays(day, 1)) {
    const kind = kinds.get(day) ?? 'pause';
    if (kind === 'training') {
      current += 1;
      pauseUsed = 0;
      if (current > record) {
        record = current;
        input.onRecord?.(day, record);
      }
    } else if (kind === 'pause' && day < today && current > 0) {
      pauseUsed += 1;
      if (pauseUsed > MAX_PAUSE_DAYS) {
        current = 0;
        pauseUsed = 0;
      }
    }
  }

  const trainedToday = kinds.get(today) === 'training';
  return {
    current,
    record,
    trainedToday,
    pauseUsed,
    pauseLeft: current > 0 && !trainedToday ? MAX_PAUSE_DAYS - pauseUsed : MAX_PAUSE_DAYS,
  };
}

function days(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`;
}

/** Kurzer Status unter der Streak. */
export function streakStatus(r: StreakReport): string {
  if (r.trainedToday) return 'Heute trainiert';
  if (r.current === 0) return 'Trainiere heute, um eine Streak zu starten';
  if (r.pauseLeft === 0) return 'Heute trainieren, sonst endet die Streak';
  if (r.pauseUsed === 0) return `Heute noch offen · bis zu ${days(r.pauseLeft)} Pause möglich`;
  return `Eingefroren · noch ${days(r.pauseLeft)} Pause möglich, heute mitgezählt`;
}

/* ---------- Aktive Wochen ---------- */

/*
 * Eine Woche (Mo–So) ist aktiv, wenn mindestens eine Kraft- und mindestens eine Cardio-Einheit
 * abgehakt ist – egal in welchem Trainingsmodus. Die laufende Woche unterbricht nie;
 * sie zählt, sobald beides erledigt ist. Eine Woche mit mindestens 4 Kranktagen ist eingefroren:
 * Sie zählt nicht, unterbricht aber auch nicht.
 */

export interface ActiveWeeksReport {
  /** Aktive Wochen in Folge. */
  current: number;
  record: number;
  /** Stand der laufenden Woche. */
  thisWeek: { kraft: boolean; cardio: boolean };
}

/** Ab so vielen Kranktagen in einer Woche ist die Woche eingefroren. */
export const SICK_DAYS_FREEZE_WEEK = 4;

export function computeActiveWeeks(input: {
  today: DateKey;
  start: DateKey;
  entries: readonly Entry[];
  /** Tage, die als ganz krank bzw. verletzt markiert sind. */
  sickDays?: ReadonlySet<DateKey>;
  /** Art je Einheitstyp. */
  kindOf: (unitTypeId: string) => UnitKind | undefined;
}): ActiveWeeksReport {
  const { today, start, kindOf } = input;
  const weeks = new Map<DateKey, { kraft: boolean; cardio: boolean }>();
  for (const e of input.entries) {
    if (e.status !== 'done' || e.date < start || e.date > today) continue;
    const kind = kindOf(e.unitTypeId);
    if (kind !== 'kraft' && kind !== 'lauf') continue;
    const monday = startOfWeek(e.date);
    const w = weeks.get(monday) ?? { kraft: false, cardio: false };
    if (kind === 'kraft') w.kraft = true;
    else w.cardio = true;
    weeks.set(monday, w);
  }

  const sickPerWeek = new Map<DateKey, number>();
  for (const d of input.sickDays ?? []) {
    if (d < start || d > today) continue;
    const monday = startOfWeek(d);
    sickPerWeek.set(monday, (sickPerWeek.get(monday) ?? 0) + 1);
  }

  const thisMonday = startOfWeek(today);
  let current = 0;
  let record = 0;
  for (let monday = startOfWeek(start); monday <= thisMonday; monday = addDays(monday, 7)) {
    const w = weeks.get(monday);
    const active = w !== undefined && w.kraft && w.cardio;
    if (active) {
      current += 1;
      record = Math.max(record, current);
    } else if (monday < thisMonday && (sickPerWeek.get(monday) ?? 0) < SICK_DAYS_FREEZE_WEEK) {
      current = 0;
    }
  }
  return { current, record, thisWeek: weeks.get(thisMonday) ?? { kraft: false, cardio: false } };
}

/** Kurzer Status der laufenden Woche. */
export function activeWeekStatus(r: ActiveWeeksReport): string {
  const { kraft, cardio } = r.thisWeek;
  if (kraft && cardio) return 'Diese Woche geschafft';
  if (kraft) return 'Diese Woche fehlt noch Cardio';
  if (cardio) return 'Diese Woche fehlt noch Kraft';
  return 'Diese Woche fehlen noch Kraft und Cardio';
}
