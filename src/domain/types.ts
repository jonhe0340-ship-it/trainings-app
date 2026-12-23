/** Lokaler Kalendertag im Format "YYYY-MM-DD". Unabhängig von Uhrzeit und Zeitzone. */
export type DateKey = string;

/** Art einer Einheit: bestimmt, ob Vorlagen (Kraft) oder Lauferfassung passen. */
export type UnitKind = 'kraft' | 'lauf' | 'sonstiges';
export type RunKind = 'intervall' | 'short' | 'long';

export interface UnitType {
  id: string;
  name: string;
  /** Hex-Farbe, z. B. "#4f86c6". */
  color: string;
  kind: UnitKind;
  runKind?: RunKind;
  /** Archivierte Typen tauchen nicht mehr zur Auswahl auf, ihre Historie bleibt. */
  archived: boolean;
  order: number;
  createdAt: number;
}

/**
 * Eine Version des Wochenplans. Gilt ab `validFrom` bis zur nächsten Version.
 * `days[0]` ist Montag, `days[6]` Sonntag; jeder Tag ist eine Liste von Einheitstyp-IDs.
 */
export interface PlanVersion {
  id: string;
  validFrom: DateKey;
  days: string[][];
  createdAt: number;
}

/** Abweichender Plan für genau einen Tag („nur dieser Tag“). */
export interface DayOverride {
  date: DateKey;
  unitTypeIds: string[];
  updatedAt: number;
  /** Im Modus ohne Plan hinzugefügt: gilt nur an Tagen ohne Plan, der Wochenplan ignoriert sie. */
  free?: boolean;
}

export type SkipReason =
  | 'krank'
  | 'verletzt'
  | 'andererTag'
  | 'keineZeit'
  | 'muede'
  | 'schuleArbeit'
  | 'keineMotivation'
  | 'sonstiges';

export const SKIP_REASONS: ReadonlyArray<{ id: SkipReason; label: string }> = [
  { id: 'krank', label: 'Krank' },
  { id: 'verletzt', label: 'Verletzt' },
  { id: 'andererTag', label: 'An anderem Tag gemacht' },
  { id: 'keineZeit', label: 'Keine Zeit' },
  { id: 'muede', label: 'Müde' },
  { id: 'schuleArbeit', label: 'Schule/Arbeit' },
  { id: 'keineMotivation', label: 'Keine Motivation' },
  { id: 'sonstiges', label: 'Sonstiges' },
];

export function skipReasonLabel(reason: SkipReason | undefined): string {
  return SKIP_REASONS.find((r) => r.id === reason)?.label ?? 'Ohne Grund';
}

/** Krank/Verletzt: unterbrechen keine Streak. */
export const EXCUSED_REASONS: ReadonlySet<SkipReason> = new Set<SkipReason>(['krank', 'verletzt']);
/** „An anderem Tag gemacht“: wird überall so behandelt, als wäre die Einheit nicht geplant gewesen. */
export const IGNORED_REASON: SkipReason = 'andererTag';

/** Abhaken oder Überspringen einer geplanten Einheit an einem Tag. Pro Tag und Typ höchstens ein Eintrag. */
export interface Entry {
  id: string;
  date: DateKey;
  unitTypeId: string;
  status: 'done' | 'skipped';
  reason?: SkipReason;
  note?: string;
  /** Zeitpunkt des Abhakens bzw. Überspringens (ms). */
  at: number;
  createdAt: number;
  updatedAt: number;
  workoutId?: string;
  runId?: string;
  /** Vom Knopf „Krank / Verletzt“ für den ganzen Tag angelegt (wird beim Zurücknehmen wieder entfernt). */
  sickDay?: true;
}

/** Ein Satz einer Vorlage. `kg: null` = Körpergewicht (bewertet nach Wiederholungen). */
export interface TemplateSet {
  kg: number | null;
  reps: number | null;
  /** Aufwärmsatz: zählt nicht für Volumen, Rekorde und 1RM. Nur gespeichert, wenn `true`. */
  warmup?: boolean;
}

export interface TemplateExercise {
  id: string;
  name: string;
  note?: string;
  sets: TemplateSet[];
}

/** Trainingsvorlage für einen Einheitstyp, z. B. „Push A“. Mehrere pro Typ möglich. */
export interface Template {
  id: string;
  name: string;
  unitTypeId: string;
  /** Reihenfolge innerhalb des Einheitstyps (0 = oben). */
  order: number;
  exercises: TemplateExercise[];
  createdAt: number;
  updatedAt: number;
}

/** Ein Satz im Training. Zählt nur, wenn er abgehakt ist (`done`). */
export interface WorkoutSet {
  kg: number | null;
  reps: number | null;
  warmup: boolean;
  done: boolean;
}

export interface WorkoutExercise {
  id: string;
  name: string;
  /** Notiz aus der Vorlage (z. B. Technik-Hinweis). */
  note?: string;
  sets: WorkoutSet[];
}

/** Laufende Pause: Ende als Zeitpunkt, damit sie auch bei gesperrtem Bildschirm richtig weiterläuft. */
export interface RestState {
  endsAt: number;
  /** Gesamtlänge in Sekunden (für die Fortschrittsanzeige). */
  seconds: number;
}

/**
 * Ein Krafttraining. Gehört zu genau einer Einheit (Tag + Einheitstyp).
 * `active` = läuft gerade (höchstens eines), `done` = abgeschlossen und im Verlauf.
 */
export interface Workout {
  id: string;
  date: DateKey;
  unitTypeId: string;
  templateId: string | null;
  /** Name beim Start, z. B. „Push A“. Bleibt, auch wenn die Vorlage später umbenannt wird. */
  title: string;
  status: 'active' | 'done';
  startedAt: number;
  endedAt: number | null;
  exercises: WorkoutExercise[];
  rest: RestState | null;
  note?: string;
  /** Schlaf der letzten Nacht in Stunden. */
  sleepHours?: number;
  /** Energie 1–5. */
  energy?: number;
  createdAt: number;
  updatedAt: number;
}

/** Intervalle eines Laufs: z. B. 8 × 400 m. */
export interface RunIntervals {
  count: number;
  meters: number;
  /** Pause zwischen den Intervallen in Sekunden (freiwillig). */
  restSec?: number;
}

/**
 * Ein Lauf. Gehört zu genau einer Einheit (Tag + Einheitstyp der Art „Lauf“).
 * Pace wird nicht gespeichert, sondern immer aus Distanz und Dauer berechnet.
 */
export interface Run {
  id: string;
  date: DateKey;
  unitTypeId: string;
  /** Laufart beim Speichern (aus dem Einheitstyp), damit Auswertungen stabil bleiben. */
  kind: RunKind;
  distanceKm: number;
  durationSec: number;
  intervals?: RunIntervals;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * Selbstbewertung eines Tages (höchstens eine pro Tag). Alle Werte sind freiwillig.
 * Schlaf = Stunden der Nacht davor, Stimmung und Energie 1 (schlecht) bis 5 (sehr gut).
 */
/** Ganzer Tag krank oder verletzt. */
export type SickReason = 'krank' | 'verletzt';

export interface DayNote {
  date: DateKey;
  /** Ganzer Tag krank oder verletzt (Knopf auf Heute bzw. in der Tagesansicht). */
  sick?: SickReason;
  sleepHours?: number;
  mood?: number;
  energy?: number;
  /** An diesem Tag in der Sauna gewesen. Fehlt = nicht angetippt. */
  sauna?: true;
  note?: string;
  updatedAt: number;
}

/** Körpergewicht an einem Tag (höchstens ein Wert pro Tag). */
export interface BodyWeight {
  id: string;
  date: DateKey;
  kg: number;
  createdAt: number;
  updatedAt: number;
}

export type ThemePref = 'system' | 'light' | 'dark';

/**
 * Trainingsmodus:
 * - plan:  Wochenplan wie bisher (Tages-Streaks)
 * - frei:  ohne Plan, Einheiten werden einfach eingetragen (Wochen-Streak: mind. 1 Training)
 * - ziele: ohne Plan, aber mit Wochenzielen (Wochen-Streak: alle Ziele erreicht)
 */
export type TrainingMode = 'plan' | 'frei' | 'ziele';

/** Ab `from` gilt `mode` – frühere Tage behalten ihren Modus. */
export interface ModeChange {
  from: DateKey;
  mode: TrainingMode;
}

/** Was zu einem Wochenziel zählt: alle Einheiten einer Art oder ausgewählte Einheitstypen. */
export type GoalMatch = { kind: 'art'; art: UnitKind } | { kind: 'units'; unitTypeIds: string[] };

export interface WeeklyGoal {
  id: string;
  name: string;
  /** So oft pro Woche (Mo–So). */
  perWeek: number;
  match: GoalMatch;
}

export interface Settings {
  installedAt: number;
  /** Ab diesem Tag werden Streaks gezählt. */
  streakStart: DateKey;
  lastBackupAt: number | null;
  theme: ThemePref;
  /** Standard-Pausenzeit im Trainingsmodus (Sekunden). */
  restSeconds: number;
  /** Pausen-Timer nach jedem Satz starten? Aus = keine Pause, kein Ton. */
  restEnabled: boolean;
  /** Übungen mit Körpergewicht (normalisierte Namen): 1RM und Rekorde rechnen Körpergewicht + Zusatzgewicht. */
  bodyweightExercises: string[];
  /** Wechsel des Trainingsmodus; leer = immer Wochenplan. */
  trainingModes: ModeChange[];
  /** Wochenziele für den Modus „Ohne Plan, mit Zielen“. */
  weeklyGoals: WeeklyGoal[];
}

export interface SettingRecord {
  key: keyof Settings;
  value: unknown;
}
