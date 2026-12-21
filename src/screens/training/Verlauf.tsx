import { loadCore } from '../../db/repo';
import { useBodyweight } from '../../hooks/useBodyweight';
import { loadRuns } from '../../db/runRepo';
import { loadWorkouts } from '../../db/workoutRepo';
import { formatDayMonth, weekdayShort } from '../../domain/dates';
import { describeRun, RUN_KIND_LABELS } from '../../domain/runs';
import { formatVolume } from '../../domain/templates';
import type { DateKey, Run, UnitType, Workout } from '../../domain/types';
import { findRecords, formatClock, formatDuration, workoutDuration, workoutVolume } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { href } from '../../router';
import { Card, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { TrainingNav } from './TrainingNav';

const fmtMonth = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function monthLabel(date: string): string {
  return fmtMonth.format(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, 1));
}

type Item = { kind: 'workout'; date: DateKey; at: number; workout: Workout } | { kind: 'run'; date: DateKey; at: number; run: Run };

function DayBadge({ date }: { date: DateKey }) {
  return (
    <span class="history-day">
      <span class="history-wd">{weekdayShort(date)}</span>
      <span class="history-num">{Number(date.slice(8))}</span>
    </span>
  );
}

function WorkoutRow({ w, unit, records }: { w: Workout; unit: UnitType | undefined; records: number }) {
  return (
    <a class="link-row history-row" href={href(`training/verlauf/${w.id}`)} style={{ '--unit': unit?.color }}>
      <DayBadge date={w.date} />
      <span class="tpl-text">
        <span class="link-row-label">{w.title || unit?.name || 'Training'}</span>
        <span class="tpl-meta">
          {formatDuration(workoutDuration(w, Date.now()))} · {formatVolume(workoutVolume(w))} kg
          {records > 0 && (
            <span class="history-records">
              {' · '}
              <Icon name="trophy" size={14} /> {records} {records === 1 ? 'Rekord' : 'Rekorde'}
            </span>
          )}
        </span>
      </span>
      <span class="visually-hidden">{formatDayMonth(w.date)}</span>
      <Icon name="chevronRight" size={20} class="link-row-chevron" />
    </a>
  );
}

function RunRow({ r, unit }: { r: Run; unit: UnitType | undefined }) {
  return (
    <a class="link-row history-row run-history-row" href={href(`training/lauf/${r.id}`)} style={{ '--unit': unit?.color }}>
      <DayBadge date={r.date} />
      <span class="tpl-text">
        <span class="link-row-label">{unit?.name ?? RUN_KIND_LABELS[r.kind]}</span>
        <span class="tpl-meta">{describeRun(r, formatClock)}</span>
      </span>
      <span class="visually-hidden">{formatDayMonth(r.date)}</span>
      <Icon name="chevronRight" size={20} class="link-row-chevron" />
    </a>
  );
}

/** Verlauf aller abgeschlossenen Trainings und Läufe, neueste zuerst, nach Monaten gruppiert. */
export function Verlauf() {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: runs } = useQuery('runs', loadRuns);
  const { data: core } = useQuery('core', loadCore);
  const bw = useBodyweight();
  if (!workouts || !runs || !core || !bw.ready) return <Loading />;

  // Rekorde je Training; Körpergewichtsübungen mit Körpergewicht + Zusatzgewicht
  const effective = bw.effective(workouts);
  const recordCount = new Map(effective.map((w) => [w.id, findRecords(w, effective).length]));

  const types = new Map(core.unitTypes.map((u) => [u.id, u]));
  const items: Item[] = [
    ...workouts.filter((w) => w.status === 'done').map((w): Item => ({ kind: 'workout', date: w.date, at: w.startedAt, workout: w })),
    ...runs.map((r): Item => ({ kind: 'run', date: r.date, at: r.createdAt, run: r })),
  ].sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1));

  const months: Array<{ label: string; items: Item[] }> = [];
  for (const it of items) {
    const label = monthLabel(it.date);
    const group = months[months.length - 1];
    if (group?.label === label) group.items.push(it);
    else months.push({ label, items: [it] });
  }

  return (
    <main class="screen">
      <PageHeader title="Training" />
      <TrainingNav active="verlauf" />
      {items.length === 0 && (
        <p class="hint">
          Noch keine Trainings oder Läufe. Starte ein Training oder trag einen Lauf unter „Heute“ an der passenden Einheit ein – danach
          steht es hier.
        </p>
      )}
      {months.map((m) => (
        <Section key={m.label} title={m.label}>
          <Card class="list-card">
            {m.items.map((it) =>
              it.kind === 'workout' ? (
                <WorkoutRow key={it.workout.id} w={it.workout} unit={types.get(it.workout.unitTypeId)} records={recordCount.get(it.workout.id) ?? 0} />
              ) : (
                <RunRow key={it.run.id} r={it.run} unit={types.get(it.run.unitTypeId)} />
              ),
            )}
          </Card>
        </Section>
      ))}
    </main>
  );
}
