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
}

/** Ein Satz einer Vorlage. `kg: null` = Körpergewicht (bewertet nach Wiederholungen). */
export interface TemplateSet {
  kg: number | null;
  reps: number | null;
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

export type ThemePref = 'system' | 'light' | 'dark';

export interface Settings {
  installedAt: number;
  /** Ab diesem Tag werden Streaks gezählt. */
  streakStart: DateKey;
  lastBackupAt: number | null;
  theme: ThemePref;
  /** Standard-Pausenzeit im Trainingsmodus (Sekunden). */
  restSeconds: number;
}

export interface SettingRecord {
  key: keyof Settings;
  value: unknown;
}

/** Datensatz eines Stores, dessen Form erst in einer späteren Etappe festgelegt wird. */
export interface GenericRecord {
  id: string;
  [key: string]: unknown;
}
