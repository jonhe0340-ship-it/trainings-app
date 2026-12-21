import { useEffect, useRef, useState } from 'preact/hooks';
import { formatKg, formatReps, parseKg, parseReps } from '../domain/templates';

/**
 * Zahlenfeld für kg bzw. Wiederholungen. Hält den getippten Text selbst, damit „62,“ beim Tippen
 * stehen bleibt; gespeichert wird nur ein gültiger Wert. Ungültiges wird beim Verlassen verworfen.
 */
export function NumberField({
  value,
  kind,
  label,
  suggestion = null,
  onCommit,
}: {
  value: number | null;
  kind: 'kg' | 'reps';
  label: string;
  /** Vorschlag (Wert vom letzten Mal), grau im leeren Feld. */
  suggestion?: number | null;
  onCommit: (value: number | null) => void;
}) {
  const format = kind === 'kg' ? formatKg : formatReps;
  const parse = kind === 'kg' ? parseKg : parseReps;
  const [text, setText] = useState(() => format(value));
  const focused = useRef(false);
  const invalid = parse(text) === undefined;

  // Wert von außen geändert (z. B. Satz darüber entfernt oder beim Abhaken vom letzten Mal übernommen):
  // anzeigen, solange hier niemand tippt. Ein leeres Feld wird auch mit Fokus gefüllt – iOS nimmt
  // den Fokus beim Antippen des Häkchens nicht weg, sonst bliebe die übernommene Zahl unsichtbar.
  useEffect(() => {
    if ((!focused.current || text.trim() === '') && parse(text) !== value) setText(format(value));
  }, [value]);

  return (
    <input
      type="text"
      inputMode={kind === 'kg' ? 'decimal' : 'numeric'}
      class={`num-input${invalid ? ' invalid' : ''}`}
      aria-label={label}
      aria-invalid={invalid ? 'true' : undefined}
      autocomplete="off"
      placeholder={suggestion !== null ? format(suggestion) : '–'}
      value={text}
      onFocus={(e) => {
        focused.current = true;
        // Antippen markiert den Wert: neue Zahl tippen ersetzt ihn direkt.
        // iOS setzt den Cursor erst nach dem Fokus – darum einen Frame später markieren.
        const el = e.currentTarget;
        el.select();
        requestAnimationFrame(() => {
          if (document.activeElement === el) el.setSelectionRange(0, el.value.length);
        });
      }}
      onInput={(e) => {
        const t = e.currentTarget.value;
        setText(t);
        const parsed = parse(t);
        if (parsed !== undefined && parsed !== value) onCommit(parsed);
      }}
      onBlur={() => {
        focused.current = false;
        // Ungültige Eingabe verwerfen, und immer den gespeicherten Wert zeigen
        if (parse(text) !== value) setText(format(value));
      }}
    />
  );
}

/** Satznummer als Knopf: Antippen macht daraus einen Aufwärmsatz („A“) und zurück. */
export function SetNumberButton({
  label,
  position,
  warmup,
  exerciseLabel,
  onToggle,
  disabled = false,
}: {
  /** Sichtbar: „A“ oder die Nummer unter den Arbeitssätzen. */
  label: string;
  /** Position in der Liste (1, 2, …) – wie in den Beschriftungen der Eingabefelder. */
  position: number;
  warmup: boolean;
  exerciseLabel: string;
  onToggle: () => void;
  /** Gesperrt (laufendes Training ohne „Bearbeiten“). */
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      class={`set-no-btn${warmup ? ' is-warmup' : ''}`}
      aria-pressed={warmup}
      aria-label={`${exerciseLabel}, Satz ${position}: Aufwärmsatz`}
      title={warmup ? 'Aufwärmsatz – antippen für Arbeitssatz' : 'Antippen für Aufwärmsatz'}
      disabled={disabled}
      onClick={onToggle}
    >
      {label}
    </button>
  );
}
