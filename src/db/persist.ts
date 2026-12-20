import { reportError } from './errors';

/*
 * Bittet den Browser, die Daten dauerhaft zu speichern (nicht bei Speicherknappheit zu löschen).
 * Safari entscheidet selbst; als Home-Bildschirm-App wird das in der Regel gewährt.
 */

export type PersistState = 'granted' | 'denied' | 'unsupported' | 'unknown';

let state: PersistState = 'unknown';
const listeners = new Set<(s: PersistState) => void>();

function set(next: PersistState): void {
  state = next;
  for (const l of listeners) l(state);
}

export function getPersistState(): PersistState {
  return state;
}

export function subscribePersist(listener: (s: PersistState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function ensurePersistence(): Promise<PersistState> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!storage?.persist || !storage.persisted) {
    set('unsupported');
    return state;
  }
  try {
    if (await storage.persisted()) {
      set('granted');
    } else {
      set((await storage.persist()) ? 'granted' : 'denied');
    }
  } catch (err) {
    reportError('Dauerhafter Speicher konnte nicht angefragt werden.', err);
    set('denied');
  }
  return state;
}
