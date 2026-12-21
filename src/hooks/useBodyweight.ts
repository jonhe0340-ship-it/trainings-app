import { useEffect, useState } from 'preact/hooks';
import { loadBodyWeights } from '../db/bodyWeightRepo';
import { loadSettings, saveSetting } from '../db/repo';
import { bodyKgAt, isBodyweightExercise, toggleBodyweightName } from '../domain/bodyweightExercises';
import type { BodyWeight, DateKey } from '../domain/types';
import { useQuery } from './useQuery';

/**
 * Körpergewichtsübungen lesen und umschalten. Eine Änderung ist sofort sichtbar, auch bevor sie
 * gespeichert ist. `ready` ist false, solange Einstellungen oder Gewichte noch laden.
 */
export function useBodyweight() {
  const settings = useQuery('settings', loadSettings).data;
  const weights = useQuery('bodyWeights', loadBodyWeights).data;
  const [local, setLocal] = useState<string[] | null>(null);
  const names = local ?? settings?.bodyweightExercises ?? [];
  const list: readonly BodyWeight[] = weights ?? [];
  // Gespeicherter Stand hat aufgeholt: keine eigene Anzeige mehr nötig.
  const saved = settings?.bodyweightExercises;
  useEffect(() => {
    if (local && saved && local.length === saved.length && local.every((n) => saved.includes(n))) setLocal(null);
  }, [saved, local]);

  const toggle = (name: string) => {
    const next = toggleBodyweightName(names, name);
    setLocal(next);
    saveSetting('bodyweightExercises', next, 'Körpergewichtsübung').catch(() => setLocal(null)); // Fehler steht oben
  };

  return {
    ready: settings !== undefined && weights !== undefined,
    names,
    is: (name: string) => isBodyweightExercise(names, name),
    toggle,
    bodyKg: (date: DateKey) => bodyKgAt(list, date),
    /** Für `exerciseHistories`: Körpergewicht nur bei markierten Übungen. */
    bodyKgFor: (key: string, date: DateKey) => (names.includes(key) ? bodyKgAt(list, date) : null),
  };
}
