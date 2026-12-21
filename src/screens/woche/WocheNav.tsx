import { href } from '../../router';

export type WocheSection = 'woche' | 'monat' | 'jahr' | 'rueckblick';

const LINKS: ReadonlyArray<{ id: WocheSection; path: string; label: string }> = [
  { id: 'woche', path: 'woche', label: 'Woche' },
  { id: 'monat', path: 'woche/monat', label: 'Monat' },
  { id: 'jahr', path: 'woche/jahr', label: 'Jahr' },
  { id: 'rueckblick', path: 'woche/rueckblick', label: 'Rückblick' },
];

/** Umschalter oben im Woche-Tab: Woche | Monat | Jahr | Rückblick. */
export function WocheNav({ active }: { active: WocheSection }) {
  return (
    <nav class="segmented seg-links" aria-label="Ansicht">
      {LINKS.map((l) => (
        <a key={l.id} href={href(l.path)} aria-current={l.id === active ? 'page' : undefined}>
          {l.label}
        </a>
      ))}
    </nav>
  );
}
