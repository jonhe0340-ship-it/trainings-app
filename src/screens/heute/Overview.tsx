import type { CoreData } from '../../db/repo';
import { addDays, eachDay, formatDayMonth, startOfWeek, WEEKDAY_LONG, WEEKDAY_SHORT } from '../../domain/dates';
import { dayStatus, nextTraining, relativeDay } from '../../domain/overview';
import type { DayStatus } from '../../domain/overview';
import type { DateKey } from '../../domain/types';
import { href } from '../../router';
import { ColorDot, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { plannedUnitsFor } from '../shared/DayUnits';
import { dayResolver, isFreeDay } from '../shared/dayResolver';

const STATUS_LABEL: Record<DayStatus, string> = {
  rest: 'Ruhetag',
  done: 'alles erledigt',
  partial: 'teilweise erledigt',
  open: 'offen',
  missed: 'verpasst',
  excused: 'krank oder verletzt',
  future: 'geplant',
};

/** Status eines Tages aus den geplanten Einheiten. */
export function statusOf(core: CoreData, date: DateKey, today: DateKey): DayStatus {
  return dayStatus(plannedUnitsFor(core, date, today).map((p) => p.outcome));
}

/** Die laufende Woche als Streifen: ein Blick, wie die Woche läuft. */
export function WeekStrip({ core, today }: { core: CoreData; today: DateKey }) {
  const monday = startOfWeek(today);
  return (
    <nav class="week-strip card" aria-label="Diese Woche">
      {eachDay(monday, addDays(monday, 6)).map((date, i) => {
        const status = statusOf(core, date, today);
        // Ohne Plan gibt es keine Ruhetage, nur Tage ohne Training.
        const label = status === 'rest' && isFreeDay(core, date) ? 'kein Training' : STATUS_LABEL[status];
        return (
          <a
            key={date}
            href={href(`tag/${date}`)}
            class={`ws-day ws-${status}${date === today ? ' is-today' : ''}`}
            aria-label={`${WEEKDAY_LONG[i]}, ${formatDayMonth(date)}: ${label}`}
            aria-current={date === today ? 'date' : undefined}
          >
            <span class="ws-name">{WEEKDAY_SHORT[i]}</span>
            <span class="ws-mark">
              {status === 'done' && <Icon name="check" size={16} />}
              {status === 'excused' && <span class="ws-dash" />}
            </span>
            <span class="ws-num">{Number(date.slice(8))}</span>
          </a>
        );
      })}
    </nav>
  );
}

/** Ruhige Bestätigung, wenn heute alles erledigt ist. */
export function DoneCard() {
  return (
    <div class="done-card" role="status">
      <span class="done-icon">
        <Icon name="trophy" size={26} />
      </span>
      <div>
        <strong>Tag geschafft</strong>
        <p>Alle Einheiten für heute sind erledigt.</p>
      </div>
    </div>
  );
}

/** Der nächste Tag mit Training – hilft beim Planen, besonders an Ruhetagen. */
export function NextUp({ core, today }: { core: CoreData; today: DateKey }) {
  const next = nextTraining(dayResolver(core), today);
  if (!next) return null;
  const types = new Map(core.unitTypes.map((u) => [u.id, u]));
  return (
    <Section title="Als Nächstes">
      <a class="card next-card" href={href(`tag/${next.date}`)}>
        <span class="next-day">{relativeDay(next.date, today)}</span>
        <span class="next-units">
          {next.ids.map((id) => {
            const u = types.get(id);
            return (
              <span class="chip" key={id}>
                <ColorDot color={u?.color ?? '#888'} />
                <span>{u?.name ?? 'Unbekannt'}</span>
              </span>
            );
          })}
        </span>
        <Icon name="chevronRight" size={20} class="day-chevron" />
      </a>
    </Section>
  );
}
