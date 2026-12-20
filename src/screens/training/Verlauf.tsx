import { loadCore } from '../../db/repo';
import { loadWorkouts } from '../../db/workoutRepo';
import { formatDayMonth, weekdayShort } from '../../domain/dates';
import { formatVolume } from '../../domain/templates';
import type { Workout } from '../../domain/types';
import { findRecords, formatDuration, workoutDuration, workoutVolume } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { href } from '../../router';
import { Card, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { TrainingNav } from './TrainingNav';

const fmtMonth = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function monthLabel(date: string): string {
  return fmtMonth.format(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, 1));
}

/** Verlauf aller abgeschlossenen Trainings, neueste zuerst, nach Monaten gruppiert. */
export function Verlauf() {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: core } = useQuery('core', loadCore);
  if (!workouts || !core) return <Loading />;

  const done = workouts.filter((w) => w.status === 'done');
  const types = new Map(core.unitTypes.map((u) => [u.id, u]));
  const months: Array<{ label: string; items: Workout[] }> = [];
  for (const w of done) {
    const label = monthLabel(w.date);
    const group = months[months.length - 1];
    if (group?.label === label) group.items.push(w);
    else months.push({ label, items: [w] });
  }

  return (
    <main class="screen">
      <PageHeader title="Training" />
      <TrainingNav active="verlauf" />
      {done.length === 0 && (
        <p class="hint">Noch keine Trainings. Starte eines unter „Heute“ an einer Kraft-Einheit – danach steht es hier.</p>
      )}
      {months.map((m) => (
        <Section key={m.label} title={m.label}>
          <Card class="list-card">
            {m.items.map((w) => {
              const unit = types.get(w.unitTypeId);
              const records = findRecords(w, workouts).length;
              return (
                <a key={w.id} class="link-row history-row" href={href(`training/verlauf/${w.id}`)} style={{ '--unit': unit?.color }}>
                  <span class="history-day">
                    <span class="history-wd">{weekdayShort(w.date)}</span>
                    <span class="history-num">{Number(w.date.slice(8))}</span>
                  </span>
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
            })}
          </Card>
        </Section>
      ))}
    </main>
  );
}
