import type { CoreData } from '../../db/repo';
import { addDays } from '../../domain/dates';
import { scoreLevel, trainingDone, wellbeingDone, wellbeingScore } from '../../domain/todayCheck';
import type { DateKey, DayNote } from '../../domain/types';
import { Card } from '../../ui/components';
import { plannedUnitsFor } from '../shared/DayUnits';
import { isFreeDay } from '../shared/dayResolver';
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
  // Ruhetag laut Plan: nichts abzuhaken – zählt als erledigt (wer trotzdem trainiert, trägt es unten ein).
  const planned = plannedUnitsFor(core, today, today).map((p) => p.unit.id);
  const restDay = !isFreeDay(core, today) && planned.length === 0;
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
      label: restDay && entries.length === 0 ? 'Ruhetag' : 'Trainieren',
      hint: restDay && entries.length === 0 ? 'Heute ist kein Training geplant' : 'Training starten oder Lauf eintragen',
      icon: 'training',
      anchor: ANCHOR_UNITS,
      done: restDay || trainingDone(entries, note, planned),
    },
  ];
}

/** Zahl im Kreis oben rechts: dieselben Aufgaben wie in „Heute noch“ und „Heute erledigt“. */
export function taskProgress(core: CoreData, today: DateKey, note: DayNote | undefined): { done: number; total: number } {
  const tasks = tasksFor(core, today, note);
  return { done: tasks.filter((t) => t.done).length, total: tasks.length };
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

/** Heute groß, gestern klein: Durchmesser, Strich des leeren und des gefüllten Rings. */
const RINGS = {
  gross: { size: 108, track: 3, value: 10 },
  klein: { size: 58, track: 2, value: 6 },
} as const;

/** Kreisdiagramm: dünner Ring als Hintergrund, dicker Bogen für die Punkte, Zahl in der Mitte. */
function ScoreRing({ label, score, size }: { label: string; score: number | null; size: keyof typeof RINGS }) {
  const { size: RING_SIZE, track: TRACK, value: VALUE } = RINGS[size];
  const r = (RING_SIZE - VALUE) / 2;
  const c = 2 * Math.PI * r;
  const mid = RING_SIZE / 2;
  const level = score !== null ? scoreLevel(score) : null;
  return (
    <div class={`wb-ring wb-ring-${size}${level ? ` is-${level}` : ''}`}>
      <div class="wb-ring-chart" style={{ width: `${RING_SIZE}px`, height: `${RING_SIZE}px` }}>
        <svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden="true">
          <circle class="wb-ring-track" cx={mid} cy={mid} r={r} stroke-width={TRACK} fill="none" />
          {score !== null && (
            <circle
              class="wb-ring-value"
              cx={mid}
              cy={mid}
              r={r}
              stroke-width={VALUE}
              fill="none"
              stroke-linecap="round"
              stroke-dasharray={c}
              stroke-dashoffset={c * (1 - score / 100)}
              transform={`rotate(-90 ${mid} ${mid})`}
            />
          )}
        </svg>
        <span class="wb-ring-number">{score ?? '–'}</span>
      </div>
      <span class="wb-ring-label">{label}</span>
    </div>
  );
}

/** Befindens-Wert (1–100) von heute und gestern als zwei Kreisdiagramme. */
export function ScoreRow({ today, notes }: { today: DateKey; notes: readonly DayNote[] }) {
  const byDate = (d: DateKey) => notes.find((n) => n.date === d);
  const todayScore = wellbeingScore(byDate(today));
  const yesterdayScore = wellbeingScore(byDate(addDays(today, -1)));
  return (
    <div
      class="wb-score"
      role="img"
      aria-label={`Befinden: heute ${todayScore ?? 'noch nicht eingetragen'}, gestern ${yesterdayScore ?? 'nicht eingetragen'} von 100`}
    >
      <ScoreRing label="Gestern" score={yesterdayScore} size="klein" />
      <ScoreRing label="Heute" score={todayScore} size="gross" />
    </div>
  );
}
