import { useMemo } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { addMonths, calendarState, dayAriaLabel, formatMonth, monthGrid, monthOf, parseMonth, STATE_LABEL, summarizeMonth } from '../../domain/calendar';
import type { CalendarState } from '../../domain/calendar';
import { WEEKDAY_SHORT } from '../../domain/dates';
import type { DateKey, UnitType } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { useSwipe } from '../../hooks/useSwipe';
import { useToday } from '../../hooks/useToday';
import { href, navigate } from '../../router';
import { Card, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { plannedUnitsFor } from '../shared/DayUnits';
import { WocheNav } from './WocheNav';

interface CalUnit {
  unit: UnitType;
  state: CalendarState;
}

/** Kleiner Punkt je geplanter Einheit in der Farbe des Typs. */
function Dot({ color, state }: { color: string; state: CalendarState }) {
  return <span class={`cal-dot cal-${state}`} style={{ '--unit': color }} aria-hidden="true" />;
}

export function Monat({ month: param }: { month?: string }) {
  const today = useToday();
  const month = parseMonth(param, today);
  const currentMonth = monthOf(today);
  const { data: core } = useQuery('core', loadCore);
  const weeks = useMemo(() => monthGrid(month), [month]);

  // Einheiten je Tag des Monats; „An anderem Tag gemacht“ fällt heraus.
  const byDay = useMemo(() => {
    const map = new Map<DateKey, CalUnit[]>();
    if (!core) return map;
    for (const cell of weeks.flat()) {
      if (!cell.inMonth) continue;
      map.set(
        cell.date,
        plannedUnitsFor(core, cell.date, today).flatMap((p) => {
          const state = calendarState(p.outcome, p.entry?.status);
          return state ? [{ unit: p.unit, state }] : [];
        }),
      );
    }
    return map;
  }, [core, weeks, today]);

  const swipe = useSwipe((dir) => navigate(`woche/monat/${addMonths(month, dir === 'left' ? 1 : -1)}`));

  if (!core) return <Loading />;

  const summary = summarizeMonth([...byDay.values()].flat().map((u) => u.state));

  return (
    <main class="screen swipe-area" {...swipe}>
      <PageHeader
        title={formatMonth(month)}
        subtitle={`${summary.done} von ${summary.total} Einheiten erledigt`}
        actions={
          <>
            <a class="icon-btn" href={href(`woche/monat/${addMonths(month, -1)}`)} aria-label="Vorheriger Monat">
              <Icon name="chevronLeft" />
            </a>
            <a class="icon-btn" href={href(`woche/monat/${addMonths(month, 1)}`)} aria-label="Nächster Monat">
              <Icon name="chevronRight" />
            </a>
          </>
        }
      />
      <WocheNav active="monat" />
      {month !== currentMonth && (
        <a class="text-link" href={href('woche/monat')}>
          Zum aktuellen Monat
        </a>
      )}
      <Section>
        <Card class="cal-card">
          <div class="cal-grid cal-head" aria-hidden="true">
            {WEEKDAY_SHORT.map((d) => (
              <span class="cal-weekday" key={d}>
                {d}
              </span>
            ))}
          </div>
          <div class="cal-grid cal-days">
            {weeks.flat().map((cell) => {
              if (!cell.inMonth) return <span class="cal-cell cal-out" key={cell.date} aria-hidden="true" />;
              const units = byDay.get(cell.date) ?? [];
              const label = dayAriaLabel(
                cell.date,
                units.map((u) => ({ name: u.unit.name, state: u.state })),
                today,
              );
              return (
                <a
                  key={cell.date}
                  class={`cal-cell${cell.date === today ? ' is-today' : ''}${units.length === 0 ? ' cal-rest' : ''}`}
                  href={href(`tag/${cell.date}`)}
                  aria-label={label}
                  aria-current={cell.date === today ? 'date' : undefined}
                  data-date={cell.date}
                >
                  <span class="cal-num">{Number(cell.date.slice(8))}</span>
                  <span class="cal-dots">
                    {units.map((u) => (
                      <Dot key={u.unit.id} color={u.unit.color} state={u.state} />
                    ))}
                  </span>
                </a>
              );
            })}
          </div>
        </Card>
      </Section>
      {/* Legende mit den Zahlen des Monats */}
      <ul class="cal-legend" aria-label="Legende">
        <li>
          <Dot color="var(--text-2)" state="done" />
          {STATE_LABEL.done} {summary.done}
        </li>
        <li>
          <Dot color="var(--text-2)" state="skipped" />
          {STATE_LABEL.skipped} {summary.skipped}
        </li>
        <li>
          <Dot color="var(--text-2)" state="future" />
          {STATE_LABEL.future} {summary.planned}
        </li>
      </ul>
      <p class="app-info">Tipp: Zum Blättern nach links oder rechts wischen.</p>
    </main>
  );
}
