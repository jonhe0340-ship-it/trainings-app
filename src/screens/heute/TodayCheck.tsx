import type { CoreData } from '../../db/repo';
import { addDays } from '../../domain/dates';
import { scoreLevel, trainingDone, wellbeingDone, wellbeingScore } from '../../domain/todayCheck';
import type { DateKey, DayNote } from '../../domain/types';
import { Card } from '../../ui/components';
import { Icon } from '../../ui/icons';
import type { IconName } from '../../ui/icons';

/** Sprungziele auf „Heute“. */
export const ANCHOR_UNITS = 'heute-einheiten';
export const ANCHOR_NOTE = 'heute-befinden';

interface Task {
  id: string;
  label: string;
  hint: string;
  icon: IconName;
  anchor: string;
  done: boolean;
}

function tasksFor(core: CoreData, today: DateKey, note: DayNote | undefined): Task[] {
  const entries = core.entries.filter((e) => e.date === today);
  return [
    {
      id: 'befinden',
      label: 'Eintragen, wie es dir geht',
      hint: 'Schlaf, Stimmung und Energie',
      icon: 'note',
      anchor: ANCHOR_NOTE,
      done: wellbeingDone(note),
    },
    {
      id: 'training',
      label: 'Trainieren',
      hint: 'Einheit abhaken oder überspringen',
      icon: 'training',
      anchor: ANCHOR_UNITS,
      done: trainingDone(entries, note),
    },
  ];
}

function jump(anchor: string) {
  document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function TaskRow({ t }: { t: Task }) {
  return (
    <button type="button" class={`tc-row${t.done ? ' is-done' : ''}`} onClick={() => jump(t.anchor)} aria-label={`${t.label}${t.done ? ' (erledigt)' : ''}`}>
      <span class="tc-box" aria-hidden="true">
        {t.done && <Icon name="check" size={16} />}
      </span>
      <span class="tc-text">
        <span class="tc-label">{t.label}</span>
        {!t.done && <span class="tc-hint">{t.hint}</span>}
      </span>
      {!t.done && <Icon name={t.icon} size={20} class="tc-icon" />}
    </button>
  );
}

/** Oben: was heute noch fehlt. Verschwindet, wenn alles erledigt ist. */
export function OpenTasks({ core, today, note }: { core: CoreData; today: DateKey; note: DayNote | undefined }) {
  const open = tasksFor(core, today, note).filter((t) => !t.done);
  if (open.length === 0) return null;
  return (
    <Card class="tc-card tc-open">
      <h2 class="tc-title">Heute noch</h2>
      {open.map((t) => (
        <TaskRow key={t.id} t={t} />
      ))}
    </Card>
  );
}

/** Unten: was heute schon erledigt ist, abgehakt. */
export function DoneTasks({ core, today, note }: { core: CoreData; today: DateKey; note: DayNote | undefined }) {
  const done = tasksFor(core, today, note).filter((t) => t.done);
  if (done.length === 0) return null;
  return (
    <Card class="tc-card tc-done">
      <h2 class="tc-title">Heute erledigt</h2>
      {done.map((t) => (
        <TaskRow key={t.id} t={t} />
      ))}
    </Card>
  );
}

function ScoreValue({ label, score }: { label: string; score: number | null }) {
  return (
    <span class="wb-score-item">
      <span class="wb-score-label">{label}</span>
      <span class={`wb-score-value${score !== null ? ` is-${scoreLevel(score)}` : ''}`}>{score ?? '–'}</span>
    </span>
  );
}

/** Befindens-Wert (1–100) von heute und gestern, klein unter der Überschrift. */
export function ScoreRow({ today, notes }: { today: DateKey; notes: readonly DayNote[] }) {
  const byDate = (d: DateKey) => notes.find((n) => n.date === d);
  const todayScore = wellbeingScore(byDate(today));
  const yesterdayScore = wellbeingScore(byDate(addDays(today, -1)));
  return (
    <div
      class="wb-score"
      role="group"
      aria-label={`Befinden: heute ${todayScore ?? 'noch nicht eingetragen'}, gestern ${yesterdayScore ?? 'nicht eingetragen'} von 100`}
    >
      <span class="wb-score-title">Befinden</span>
      <ScoreValue label="Heute" score={todayScore} />
      <ScoreValue label="Gestern" score={yesterdayScore} />
      <span class="wb-score-max">von 100</span>
    </div>
  );
}
