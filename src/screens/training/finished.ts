/** Merkt sich das gerade beendete Training, damit der Verlauf einmalig „Training gespeichert“ zeigt. */
let justFinished: string | null = null;

export function markJustFinished(id: string): void {
  justFinished = id;
}

/** Liefert `true` genau einmal für das gerade beendete Training. */
export function takeJustFinished(id: string): boolean {
  if (justFinished !== id) return false;
  justFinished = null;
  return true;
}
