import { useEffect, useRef, useState } from 'preact/hooks';
import { loadDayNotes, saveDayNote } from '../../db/dayNoteRepo';
import type { DayNoteFields } from '../../db/dayNoteRepo';
import { ENERGY_LABELS, MAX_NOTE_LENGTH, MOOD_LABELS, RATING_MAX, RATING_MIN } from '../../domain/dayNotes';
import type { DateKey, DayNote } from '../../domain/types';
import { parseSleep } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { Button, Card } from '../../ui/components';

const RATINGS = Array.from({ length: RATING_MAX - RATING_MIN + 1 }, (_, i) => RATING_MIN + i);

/** 7.5 → „7,5“ */
function formatSleep(v: number | undefined): string {
  return v === undefined ? '' : String(v).replace('.', ',');
}

/** Alle drei Werte eingetragen? Dann reicht eine Zeile. */
function isComplete(n: DayNote | undefined): boolean {
  return n?.sleepHours !== undefined && n.mood !== undefined && n.energy !== undefined;
}

/** Tagesbewertung: Schlaf, Stimmung, Energie, Sauna und eine kurze Notiz. Speichert sofort. */
export function DayNoteCard({ date, today }: { date: DateKey; today: DateKey }) {
  const { data: notes } = useQuery('dayNotes', loadDayNotes);
  // Zukunft lässt sich noch nicht bewerten; vor dem Laden nichts zeigen (kein Aufblitzen).
  if (date > today || !notes) return null;
  const note = notes.find((n) => n.date === date);
  return <DayNoteBody key={date} date={date} today={today} note={note} />;
}

function DayNoteBody({ date, today, note }: { date: DateKey; today: DateKey; note: DayNote | undefined }) {
  // Einmal geöffnet bleibt die Karte offen, auch wenn der letzte Wert gerade eingetragen wurde.
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const save = (patch: DayNoteFields) => {
    setEditing(true);
    void saveDayNote(date, patch).then(() => {
      setSaved(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setSaved(false), 2000);
    });
  };

  // Sauna ist oft erst abends dran: Der Schalter bleibt auch in der zusammengeklappten Karte und klappt sie nicht auf.
  const sauna = <SaunaToggle on={note?.sauna === true} onChange={(on) => void saveDayNote(date, { sauna: on ? true : undefined })} />;

  const isToday = date === today;
  const title = isToday ? 'Wie geht’s dir?' : 'Wie ging’s dir?';
  const complete = isComplete(note);

  if (complete && !editing) {
    return (
      <Card class="pad dn-card dn-compact">
        <div class="dn-compact-row">
          <p class="dn-summary">
            Schlaf {formatSleep(note!.sleepHours)} h · Stimmung {MOOD_LABELS[note!.mood!]} · Energie {ENERGY_LABELS[note!.energy!]}
          </p>
          <Button variant="plain" class="dn-change" aria-label="Tagesbewertung ändern" onClick={() => setEditing(true)}>
            Ändern
          </Button>
        </div>
        {note!.note && <p class="dn-summary-note">{note!.note}</p>}
        {sauna}
      </Card>
    );
  }

  return (
    <Card class="pad dn-card">
      <div class="dn-head">
        <h3 class="dn-title">{title}</h3>
        <span class="dn-status" role="status">
          {saved ? 'Gespeichert' : ''}
        </span>
      </div>
      <SleepInput value={note?.sleepHours} onCommit={(v) => save({ sleepHours: v })} />
      <RatingRow
        id={`dn-mood-${date}`}
        label="Stimmung"
        hint="1 = schlecht, 5 = sehr gut"
        labels={MOOD_LABELS}
        value={note?.mood}
        onChange={(v) => save({ mood: v })}
      />
      <RatingRow
        id={`dn-energy-${date}`}
        label="Energie"
        hint="1 = sehr müde, 5 = voller Energie"
        labels={ENERGY_LABELS}
        value={note?.energy}
        onChange={(v) => save({ energy: v })}
      />
      {sauna}
      <NoteInput value={note?.note} onCommit={(v) => save({ note: v })} />
      {complete && (
        <div class="dn-done">
          <Button variant="secondary" onClick={() => setEditing(false)}>
            Fertig
          </Button>
        </div>
      )}
    </Card>
  );
}

function SaunaToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" class={`bw-toggle dn-sauna${on ? ' is-on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span class="bw-switch" aria-hidden="true" />
      <span>In der Sauna gewesen</span>
    </button>
  );
}

function SleepInput({ value, onCommit }: { value: number | undefined; onCommit: (v: number | undefined) => void }) {
  const [text, setText] = useState(() => formatSleep(value));
  const focused = useRef(false);
  const parsed = parseSleep(text);
  const invalid = parsed === undefined;

  // Von außen geändert (z. B. Backup eingespielt): übernehmen, solange hier niemand tippt.
  useEffect(() => {
    if (!focused.current && (parseSleep(text) ?? undefined) !== value) setText(formatSleep(value));
  }, [value]);

  const commit = () => {
    if (invalid) return;
    const next = parsed ?? undefined;
    if (next !== value) onCommit(next);
  };

  return (
    <label class="field first dn-field">
      <span class="field-label">Schlaf letzte Nacht (Stunden)</span>
      <input
        type="text"
        inputMode="decimal"
        autocomplete="off"
        class="dn-sleep"
        placeholder="z. B. 7,5"
        value={text}
        aria-invalid={invalid ? 'true' : undefined}
        onFocus={() => (focused.current = true)}
        onInput={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={() => {
          focused.current = false;
          commit();
        }}
      />
      {invalid && <span class="field-error">Bitte eine Zahl von 0 bis 24 eingeben, z. B. 7,5.</span>}
    </label>
  );
}

function RatingRow({
  id,
  label,
  hint,
  labels,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  labels: Record<number, string>;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
}) {
  return (
    <div class="field dn-field">
      <span class="field-label" id={id}>
        {label} <span class="dn-scale">({hint})</span>
      </span>
      <div class="dn-rating" role="radiogroup" aria-labelledby={id}>
        {RATINGS.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${label} ${n}`}
            class={value === n ? 'dn-rate active' : 'dn-rate'}
            // Nochmal antippen hebt die Auswahl auf.
            onClick={() => onChange(value === n ? undefined : n)}
          >
            {n}
          </button>
        ))}
      </div>
      <span class="dn-rating-text">{value !== undefined ? labels[value] : 'Noch nicht bewertet'}</span>
    </div>
  );
}

function NoteInput({ value, onCommit }: { value: string | undefined; onCommit: (v: string | undefined) => void }) {
  const [text, setText] = useState(value ?? '');
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current && text.trim() !== (value ?? '')) setText(value ?? '');
  }, [value]);

  return (
    <label class="field dn-field">
      <span class="field-label">Notiz zum Tag (optional)</span>
      <textarea
        class="dn-note"
        rows={2}
        maxLength={MAX_NOTE_LENGTH}
        placeholder="z. B. stressiger Arbeitstag, Knie zwickt"
        value={text}
        onFocus={() => (focused.current = true)}
        onInput={(e) => setText(e.currentTarget.value)}
        onBlur={() => {
          focused.current = false;
          const next = text.trim() || undefined;
          if (next !== (value ?? undefined)) onCommit(next);
        }}
      />
    </label>
  );
}
