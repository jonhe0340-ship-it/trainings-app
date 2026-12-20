/** Einfache Änderungs-Benachrichtigung: nach jedem erfolgreichen Speichern laden die Ansichten neu. */

type Listener = () => void;

let version = 0;
const listeners = new Set<Listener>();

export function notifyChange(): void {
  version += 1;
  for (const l of listeners) l();
}

export function dataVersion(): number {
  return version;
}

export function subscribeChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
