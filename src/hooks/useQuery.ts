import { useEffect, useState } from 'preact/hooks';
import { dataVersion, subscribeChanges } from '../db/changes';

export interface QueryState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
}

/** Letztes Ergebnis je Abfrage: beim Wechsel der Ansicht sofort sichtbar, ohne „Lädt …“-Aufblitzen. */
const cache = new Map<string, unknown>();

/**
 * Lädt Daten und lädt automatisch neu, sobald irgendwo gespeichert wurde.
 * Zeigt bis dahin den zuletzt geladenen Stand derselben Abfrage.
 * Fehler meldet bereits die Datenbankschicht; hier werden sie nur durchgereicht.
 */
export function useQuery<T>(key: string, load: () => Promise<T>, deps: readonly unknown[] = []): QueryState<T> {
  const cacheKey = `${key}:${JSON.stringify(deps)}`;
  const [version, setVersion] = useState(dataVersion);
  const [state, setState] = useState<QueryState<T>>(() => ({
    data: cache.get(cacheKey) as T | undefined,
    error: undefined,
    loading: true,
  }));

  useEffect(() => subscribeChanges(() => setVersion(dataVersion())), []);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true }));
    load().then(
      (data) => {
        cache.set(cacheKey, data);
        if (active) setState({ data, error: undefined, loading: false });
      },
      (error: unknown) => active && setState((s) => ({ data: s.data, error, loading: false })),
    );
    return () => {
      active = false;
    };
  }, [version, cacheKey]);

  return state;
}
