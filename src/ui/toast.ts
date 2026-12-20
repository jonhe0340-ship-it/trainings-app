/*
 * Kurze Hinweise unten am Bildschirm, optional mit „Rückgängig“.
 * Es gibt immer höchstens einen; ein neuer ersetzt den alten.
 */

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => Promise<void> | void };
}

let current: Toast | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(t: Toast | null) => void>();

function emit() {
  for (const l of listeners) l(current);
}

export function showToast(text: string, action?: Toast['action'], durationMs = 6000): void {
  clearTimeout(timer);
  current = { id: nextId++, text, action };
  emit();
  timer = setTimeout(hideToast, durationMs);
}

/** Hinweis mit „Rückgängig“. */
export function showUndo(text: string, undo: () => Promise<void> | void): void {
  showToast(text, { label: 'Rückgängig', run: undo });
}

export function hideToast(): void {
  clearTimeout(timer);
  current = null;
  emit();
}

export function getToast(): Toast | null {
  return current;
}

export function subscribeToast(fn: (t: Toast | null) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
