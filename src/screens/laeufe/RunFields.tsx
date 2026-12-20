import type { RunInput } from '../../db/runRepo';
import {
  formatDistanceInput,
  formatPace,
  parseDistance,
  parseDuration,
  parseIntervalCount,
  parseMeters,
  parseRest,
  formatRest,
  paceSecPerKm,
} from '../../domain/runs';
import type { Run } from '../../domain/types';
import { formatClock } from '../../domain/workouts';

/*
 * Gemeinsame Eingabefelder für „Lauf eintragen“ und „Lauf bearbeiten“.
 * Die Felder halten Text; geprüft wird bei jeder Eingabe.
 */

export interface RunTexts {
  distance: string;
  duration: string;
  count: string;
  meters: string;
  rest: string;
  note: string;
}

export const EMPTY_TEXTS: RunTexts = { distance: '', duration: '', count: '', meters: '', rest: '', note: '' };

/** Feldinhalte aus einem gespeicherten Lauf. */
export function textsFromRun(run: Run): RunTexts {
  return {
    distance: formatDistanceInput(run.distanceKm),
    duration: formatClock(run.durationSec),
    count: run.intervals ? String(run.intervals.count) : '',
    meters: run.intervals ? String(run.intervals.meters) : '',
    rest: run.intervals?.restSec ? formatRest(run.intervals.restSec) : '',
    note: run.note ?? '',
  };
}

type FieldKey = 'distance' | 'duration' | 'count' | 'meters' | 'rest';

export interface RunCheck {
  /** Fertige Eingabe zum Speichern; `null`, solange etwas fehlt oder ungültig ist. */
  input: RunInput | null;
  /** Meldungen zu ungültigen Feldern. */
  errors: Partial<Record<FieldKey, string>>;
  /** Sekunden pro km, sobald Distanz und Zeit gültig sind. */
  pace: number | null;
}

/** Prüft die Feldinhalte. Leere Pflichtfelder sperren nur das Speichern, ohne Meldung. */
export function checkRunTexts(t: RunTexts, withIntervals: boolean): RunCheck {
  const errors: RunCheck['errors'] = {};
  const distance = parseDistance(t.distance);
  // Das Ziffernfeld am iPhone hat (deutsch) nur ein Komma statt Doppelpunkt: „28,30“ = „28:30“.
  const duration = parseDuration(t.duration.replace(/,/g, ':'));
  if (distance === undefined) errors.distance = 'Bitte eine Distanz von 0,01 bis 300 km eingeben, z. B. 5,2.';
  if (duration === undefined) errors.duration = 'Bitte die Zeit als min:s oder h:min:s eingeben, z. B. 28:30.';

  let count: number | null | undefined = null;
  let meters: number | null | undefined = null;
  let rest: number | null | undefined = null;
  if (withIntervals) {
    rest = parseRest(t.rest);
    if (rest === undefined) errors.rest = 'Bitte Sekunden (z. B. 90) oder min:s (z. B. 1:30) eingeben, höchstens 60 min.';
    else if (rest !== null && t.count.trim() === '' && t.meters.trim() === '') {
      errors.rest = 'Bitte auch Anzahl und Länge der Intervalle angeben.';
    }
    count = parseIntervalCount(t.count);
    meters = parseMeters(t.meters);
    if (count === undefined) errors.count = 'Bitte eine ganze Zahl von 1 bis 99 eingeben.';
    if (meters === undefined) errors.meters = 'Bitte Meter von 10 bis 20000 eingeben, z. B. 400.';
    if (count === null && typeof meters === 'number') errors.count = 'Bitte auch die Anzahl angeben.';
    if (meters === null && typeof count === 'number') errors.meters = 'Bitte auch die Länge angeben.';
  }

  const ok = typeof distance === 'number' && typeof duration === 'number';
  const pace = ok ? paceSecPerKm({ distanceKm: distance, durationSec: duration }) : null;
  if (!ok || Object.keys(errors).length > 0) return { input: null, errors, pace };

  const input: RunInput = { distanceKm: distance, durationSec: duration };
  if (typeof count === 'number' && typeof meters === 'number') {
    input.intervals = { count, meters };
    if (typeof rest === 'number') input.intervals.restSec = rest;
  }
  if (t.note.trim()) input.note = t.note.trim();
  return { input, errors, pace };
}

function TextField({
  id,
  label,
  value,
  placeholder,
  inputMode,
  help,
  error,
  onInput,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  inputMode: 'decimal' | 'numeric' | 'text';
  help?: string;
  error?: string;
  onInput: (v: string) => void;
}) {
  const describedBy = [help ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return (
    <div class="field run-field">
      <label class="field-label" for={id}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        autocomplete="off"
        placeholder={placeholder}
        value={value}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy || undefined}
        onInput={(e) => onInput(e.currentTarget.value)}
      />
      {help && (
        <span class="run-help" id={`${id}-help`}>
          {help}
        </span>
      )}
      {error && (
        <span class="field-error" id={`${id}-error`}>
          {error}
        </span>
      )}
    </div>
  );
}

/** Distanz, Zeit, ggf. Intervalle und Notiz – mit Live-Anzeige der Pace. */
export function RunFields({
  texts,
  check,
  withIntervals,
  onChange,
}: {
  texts: RunTexts;
  check: RunCheck;
  withIntervals: boolean;
  onChange: (next: RunTexts) => void;
}) {
  const set = (key: keyof RunTexts) => (v: string) => onChange({ ...texts, [key]: v });
  return (
    <div class="run-fields">
      <div class="run-field-pair">
        <TextField
          id="run-distance"
          label="Distanz (km)"
          value={texts.distance}
          placeholder="z. B. 5,2"
          inputMode="decimal"
          error={check.errors.distance}
          onInput={set('distance')}
        />
        <TextField
          id="run-duration"
          label="Zeit"
          value={texts.duration}
          placeholder="z. B. 28:30"
          inputMode="decimal"
          help="mm:ss oder h:mm:ss"
          error={check.errors.duration}
          onInput={set('duration')}
        />
      </div>
      <p class="run-pace" aria-live="polite">
        {check.pace !== null && `Pace ${formatPace(check.pace)}`}
      </p>
      {withIntervals && (
        <div class="run-field-pair">
          <TextField
            id="run-count"
            label="Anzahl Intervalle"
            value={texts.count}
            placeholder="z. B. 8"
            inputMode="numeric"
            error={check.errors.count}
            onInput={set('count')}
          />
          <TextField
            id="run-meters"
            label="Länge je Intervall (m)"
            value={texts.meters}
            placeholder="z. B. 400"
            inputMode="numeric"
            error={check.errors.meters}
            onInput={set('meters')}
          />
        </div>
      )}
      {withIntervals && (
        <TextField
          id="run-rest"
          label="Pause zwischen Intervallen"
          value={texts.rest}
          placeholder="z. B. 1:30"
          inputMode="decimal"
          help="Sekunden oder min:s (freiwillig)"
          error={check.errors.rest}
          onInput={set('rest')}
        />
      )}
      <div class="field">
        <label class="field-label" for="run-note">
          Notiz
        </label>
        <textarea
          id="run-note"
          rows={3}
          maxLength={500}
          placeholder="Wie lief es? (optional)"
          value={texts.note}
          onInput={(e) => onChange({ ...texts, note: e.currentTarget.value })}
        />
      </div>
    </div>
  );
}
