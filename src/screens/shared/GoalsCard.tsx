import { useMemo } from 'preact/hooks';
import type { CoreData } from '../../db/repo';
import { loadDayNotes } from '../../db/dayNoteRepo';
import { addDays } from '../../domain/dates';
import { sickCount } from '../../domain/dayNotes';
import { describeMatch, weekGoalProgress } from '../../domain/modes';
import type { DateKey } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { href } from '../../router';
import { Card } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { goalAriaLabel, goalPercent, goalsSummary, unitsLabel } from './goalsView';

/**
 * Wochenziele einer Woche (Mo–So): je Ziel „2 von 4“ mit Balken.
 * `compact` lässt die Zeile „Zählt: …“ weg.
 */
export function GoalsCard({ core, monday, compact = false }: { core: CoreData; monday: DateKey; compact?: boolean }) {
  const goals = core.settings.weeklyGoals;
  const progress = useMemo(
    () => weekGoalProgress(goals, core.entries, core.unitTypes, monday),
    [goals, core.entries, core.unitTypes, monday],
  );
  const { data: notes } = useQuery('dayNotes', loadDayNotes);
  // Kranktage der Woche: nur als Hinweis, die Ziele bleiben gleich.
  const sick = notes ? sickCount(notes, monday, addDays(monday, 6)) : 0;

  if (goals.length === 0) {
    return (
      <Card class="pad gl-card gl-empty">
        <p class="hint gl-empty-text">Noch keine Wochenziele festgelegt.</p>
        <a class="text-link gl-setup" href={href('mehr/modus')}>
          Ziele festlegen
        </a>
      </Card>
    );
  }

  const allMet = progress.every((p) => p.met);
  return (
    <Card class={`gl-card${compact ? ' is-compact' : ''}${allMet ? ' is-all-met' : ''}`}>
      <p class="gl-summary">
        {allMet && <Icon name="trophy" size={18} />}
        <span>{goalsSummary(progress)}</span>
      </p>
      <ul class="gl-list">
        {progress.map((p) => {
          const percent = goalPercent(p.done, p.goal.perWeek);
          return (
            <li key={p.goal.id} class={`gl-goal${p.met ? ' is-met' : ''}`}>
              <div class="gl-goal-head">
                <span class="gl-name">{p.goal.name}</span>
                <span class="gl-count">
                  {p.met && <Icon name="check" size={16} />}
                  {p.done} von {p.goal.perWeek}
                </span>
              </div>
              <div
                class="gl-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={p.goal.perWeek}
                aria-valuenow={Math.min(p.done, p.goal.perWeek)}
                aria-label={goalAriaLabel(p)}
              >
                <span style={{ width: `${percent}%` }} />
              </div>
              {!compact && <p class="gl-match">Zählt: {describeMatch(p.goal.match, core.unitTypes)}</p>}
            </li>
          );
        })}
      </ul>
      {sick > 0 && <p class="gl-sick">{sick === 1 ? '1 Tag krank' : `${sick} Tage krank`}</p>}
    </Card>
  );
}

/** Ohne Plan und ohne Ziele: nur die Zahl der erledigten Einheiten. */
export function WeekDoneCard({ count }: { count: number }) {
  return (
    <Card class="pad gl-card gl-done">
      <p class="gl-done-text">
        <strong>{unitsLabel(count)}</strong> erledigt
      </p>
    </Card>
  );
}
