import { formatKg } from '../../domain/templates';
import type { DateKey } from '../../domain/types';
import { useBodyweight } from '../../hooks/useBodyweight';

/**
 * Schalter „Körpergewicht“ unter dem Übungsnamen. An: Für 1RM, Höchstgewicht und Rekorde zählt
 * Körpergewicht + das eingetragene kg (dann Zusatzgewicht). Gilt für alle Trainings mit diesem Namen.
 */
export function BodyweightToggle({ name, date }: { name: string; date: DateKey }) {
  const bw = useBodyweight();
  if (!name.trim() || !bw.ready) return null;
  const on = bw.is(name);
  return (
    <button
      type="button"
      class={`bw-toggle${on ? ' is-on' : ''}`}
      role="switch"
      aria-checked={on}
      aria-label={`${name.trim()}: Körpergewichtsübung`}
      onClick={() => bw.toggle(name)}
    >
      <span class="bw-switch" aria-hidden="true" />
      <span>{on ? `Körpergewicht ${formatKg(bw.bodyKg(date))} kg · kg-Feld = Zusatzgewicht` : 'Körpergewichtsübung'}</span>
    </button>
  );
}
