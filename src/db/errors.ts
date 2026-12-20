/*
 * Sammelstelle für Fehler. Jeder Speicher- oder Ladefehler landet hier und bleibt sichtbar,
 * bis er weggetippt wird. Nichts wird stillschweigend ignoriert.
 */

export interface AppError {
  id: number;
  message: string;
  detail: string;
  at: number;
}

type Listener = (errors: readonly AppError[]) => void;

let errors: AppError[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function emit(): void {
  for (const l of listeners) l(errors);
}

/** Übersetzt technische Fehler in verständliche Sätze. */
export function describeError(err: unknown): string {
  if (!err) return '';
  const name = (err as { name?: string }).name ?? '';
  const message = (err as { message?: string }).message ?? String(err);
  if (name === 'QuotaExceededError') return 'Der Speicher des Geräts ist voll. Bitte Platz schaffen und erneut versuchen.';
  if (name === 'ConstraintError') return 'Der Eintrag widerspricht vorhandenen Daten (doppelter Eintrag).';
  if (name === 'VersionError') return 'Die gespeicherten Daten stammen von einer neueren App-Version.';
  if (/connection.*lost|database server lost/i.test(message)) {
    return 'Die Verbindung zur Datenbank wurde von Safari getrennt. Bitte die App neu öffnen.';
  }
  return name && name !== 'Error' ? `${name}: ${message}` : message;
}

const reported = new WeakSet<object>();

export function reportError(message: string, err?: unknown): void {
  console.error(message, err);
  if (typeof err === 'object' && err !== null) reported.add(err);
  errors = [...errors, { id: nextId++, message, detail: describeError(err), at: Date.now() }];
  emit();
}

/** Wurde dieser Fehler schon angezeigt? Verhindert doppelte Meldungen. */
export function wasReported(err: unknown): boolean {
  return typeof err === 'object' && err !== null && reported.has(err);
}

export function dismissError(id: number): void {
  errors = errors.filter((e) => e.id !== id);
  emit();
}

export function getErrors(): readonly AppError[] {
  return errors;
}

export function subscribeErrors(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
