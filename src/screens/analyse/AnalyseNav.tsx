import { href } from '../../router';

export type AnalyseSection = 'uebungen' | 'laeufe' | 'gewicht' | 'erfolge' | 'befinden';

const LINKS: ReadonlyArray<{ id: AnalyseSection; path: string; label: string }> = [
  { id: 'uebungen', path: 'analyse', label: 'Übungen' },
  { id: 'laeufe', path: 'analyse/laeufe', label: 'Läufe' },
  { id: 'gewicht', path: 'analyse/gewicht', label: 'Gewicht' },
  { id: 'erfolge', path: 'analyse/erfolge', label: 'Erfolge' },
  { id: 'befinden', path: 'analyse/befinden', label: 'Befinden' },
];

/** Umschalter oben im Analyse-Tab: Übungen | Läufe | Gewicht | Erfolge | Befinden.
 *  Fünf Einträge: Schrift etwas kleiner, notfalls waagerecht scrollbar (bf-nav in befinden.css). */
export function AnalyseNav({ active }: { active: AnalyseSection }) {
  return (
    <nav class="segmented seg-links bf-nav" aria-label="Analyse">
      {LINKS.map((l) => (
        <a key={l.id} href={href(l.path)} aria-current={l.id === active ? 'page' : undefined}>
          {l.label}
        </a>
      ))}
    </nav>
  );
}
