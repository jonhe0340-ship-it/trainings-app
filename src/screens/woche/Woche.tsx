import { useMemo } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { addDays, eachDay, formatWeekRange, isDateKey, startOfWeek, weekdayShort } from '../../domain/dates';
import type { DateKey } from '../../domain/types';
import { weekDoneCount } from '../../domain/modes';
import { dayStatus } from '../../domain/overview';
import { useQuery } from '../../hooks/useQuery';
import { useSwipe } from '../../hooks/useSwipe';
import { useToday } from '../../hooks/useToday';
import { href, navigate } from '../../router';
import { Card, ColorDot, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { plannedUnitsFor } from '../shared/DayUnits';
import type { PlannedUnit } from '../shared/DayUnits';
import { isFreeDay } from '../shared/dayResolver';
import { GoalsCard, WeekDoneCard } from '../shared/GoalsCard';
import { weekMode } from '../shared/goalsView';
import { WocheNav } from './WocheNav';

const STATE_LABEL: Record<string, string> = {
  done: 'erledigt',
  skipped: 'übersprungen',
  missed: 'verpasst',
  open: 'offen',
  future: 'geplant',
};

function UnitChip({ p }: { p: PlannedUnit }) {
  const state = p.entry?.status === 'skipped' ? 'skipped' : p.outcome;
  return (
    <span class={`chip chip-${state}`}>
      <ColorDot color={p.unit.color} />
      <span>{p.unit.name}</span>
      {state === 'done' && <Icon name="check" size={16} />}
      {state === 'skipped' && <Icon name="skip" size={16} />}
      <span class="visually-hidden">({STATE_LABEL[state] ?? ''})</span>
    </span>
  );
}

/** Wochenplan: erledigt von geplant, ein Abschnitt je Einheit. */
function PlanProgressCard({ all }: { all: PlannedUnit[] }) {
  const doneCount = all.filter((p) => p.outcome === 'done').length;
  const percent = all.length ? Math.round((doneCount / all.length) * 100) : 0;
  return (
    <Card class="progress-card">
      <div class="progress-label">
        <strong>
          {doneCount} von {all.length}
        </strong>{' '}
        Einheiten erledigt
      </div>
      {/* Ein Abschnitt je Einheit: erledigt in der Farbe des Typs. */}
      <div
        class="progress segmented-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={`${percent} % der Woche erledigt`}
      >
        {all.map((p, i) => (
          <span key={i} class={`seg seg-${p.entry?.status === 'skipped' ? 'skipped' : p.outcome}`} style={{ '--unit': p.unit.color }} />
        ))}
      </div>
    </Card>
  );
}

export function Woche({ week }: { week?: string }) {
  const today = useToday();
  const monday = startOfWeek(week && isDateKey(week) ? week : today);
  const currentMonday = startOfWeek(today);
  const { data: core } = useQuery('core', loadCore);

  const days = useMemo(() => {
    if (!core) return [];
    return eachDay(monday, addDays(monday, 6)).map((date: DateKey) => ({
      date,
      // „An anderem Tag gemacht“ taucht in der Wochenübersicht nicht auf.
      units: plannedUnitsFor(core, date, today).filter((p) => p.outcome !== 'ignored'),
    }));
  }, [core, monday, today]);

  const swipe = useSwipe((dir) => navigate(`woche/${addDays(monday, dir === 'left' ? 7 : -7)}`));

  if (!core) return <Loading />;

  const all = days.flatMap((d) => d.units);
  // Modus der Woche (Sonntag bzw. heute): ohne Plan Ziele oder Anzahl statt Quote
  const mode = weekMode(core.settings.trainingModes, monday, today);

  return (
    <main class="screen swipe-area" {...swipe}>
      <PageHeader
        title="Woche"
        subtitle={formatWeekRange(monday)}
        actions={
          <>
            <a class="icon-btn" href={href(`woche/${addDays(monday, -7)}`)} aria-label="Vorherige Woche">
              <Icon name="chevronLeft" />
            </a>
            <a class="icon-btn" href={href(`woche/${addDays(monday, 7)}`)} aria-label="Nächste Woche">
              <Icon name="chevronRight" />
            </a>
          </>
        }
      />
      <WocheNav active="woche" />
      {monday !== currentMonday && (
        <a class="text-link" href={href('woche')}>
          Zur aktuellen Woche
        </a>
      )}
      <Section>
        {mode === 'ziele' ? (
          <GoalsCard core={core} monday={monday} />
        ) : mode === 'frei' ? (
          <WeekDoneCard count={weekDoneCount(core.entries, monday)} />
        ) : (
          <PlanProgressCard all={all} />
        )}
      </Section>
      <Section>
        <Card class="day-list">
          {days.map(({ date, units }) => (
            <a class={`day-row ws-${dayStatus(units.map((p) => p.outcome))}${date === today ? ' is-today' : ''}`} href={href(`tag/${date}`)} key={date}>
              <span class="day-label">
                <span class="day-weekday">{weekdayShort(date)}</span>
                <span class="day-number">{Number(date.slice(8))}</span>
              </span>
              <span class="day-units">
                {units.length === 0 ? (
                  <span class="day-rest">{isFreeDay(core, date) ? 'Kein Training' : 'Ruhetag'}</span>
                ) : (
                  units.map((p) => <UnitChip p={p} key={p.unit.id} />)
                )}
              </span>
              <Icon name="chevronRight" size={20} class="day-chevron" />
            </a>
          ))}
        </Card>
      </Section>
      <p class="app-info">Tipp: Zum Blättern nach links oder rechts wischen.</p>
    </main>
  );
}
