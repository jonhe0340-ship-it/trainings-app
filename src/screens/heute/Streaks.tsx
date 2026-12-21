import { streakHint } from '../../domain/overview';
import { activeWeekStatus, MAX_PAUSE_DAYS, streakStatus } from '../../domain/streaks';
import type { ActiveWeeksReport, StreakReport } from '../../domain/streaks';
import type { SickReason } from '../../domain/types';
import { Icon } from '../../ui/icons';

function days(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`;
}

/** Die eine Streak: Trainingstage in Folge, bis zu drei Tage Pause dazwischen. */
export function StreakCard({ report, sickToday }: { report: StreakReport; sickToday?: SickReason }) {
  const active = report.current > 0;
  const record = report.current >= 2 && report.current >= report.record;
  const motivation = streakHint(report);
  // Heute krank/verletzt und nicht trainiert: Streak pausiert statt normalem Status
  const sick = !!sickToday && !report.trainedToday;
  const tone = report.trainedToday ? 'count' : sick ? 'pending' : active && report.pauseLeft === 0 ? 'break' : 'pending';
  // Verbrauchte Pausentage inkl. heute (wenn heute noch kein Training)
  const used = active && !report.trainedToday ? report.pauseUsed : 0;
  return (
    <div class={`streak-tile streak-main${active ? ' is-active' : ''}${record ? ' is-record' : ''}`}>
      <div class="streak-title">Trainingstage in Folge</div>
      <div class="streak-value">
        <Icon name="flame" size={22} />
        <span>{days(report.current)}</span>
      </div>
      <div class="streak-meta">
        <Icon name="trophy" size={16} />
        <span>Rekord {days(report.record)}</span>
      </div>
      {motivation && <div class="streak-motivation">{motivation}</div>}
      {active && !report.trainedToday && (
        <div class="streak-pause" aria-label={`Pause: ${used} von ${MAX_PAUSE_DAYS} Tagen verbraucht`} role="img">
          {Array.from({ length: MAX_PAUSE_DAYS }, (_, i) => (
            <span key={i} class={`pause-dot${i < used ? ' is-used' : ''}`} />
          ))}
        </div>
      )}
      <div class={`streak-today today-${tone}`}>{sick ? `Heute ${sickToday} · Streak pausiert` : streakStatus(report)}</div>
    </div>
  );
}

function weeks(n: number): string {
  return n === 1 ? '1 Woche' : `${n} Wochen`;
}

/** Aktive Wochen: mindestens einmal Kraft und einmal Cardio pro Woche. */
export function ActiveWeeksCard({ report }: { report: ActiveWeeksReport }) {
  const active = report.current > 0;
  const record = report.current >= 2 && report.current >= report.record;
  const done = report.thisWeek.kraft && report.thisWeek.cardio;
  return (
    <div class={`streak-tile streak-weeks${active ? ' is-active' : ''}${record ? ' is-record' : ''}`}>
      <div class="streak-title">Aktive Wochen</div>
      <div class="streak-sub">Jede Woche mindestens einmal Kraft und einmal Cardio</div>
      <div class="streak-value">
        <Icon name="flame" size={22} />
        <span>{weeks(report.current)}</span>
      </div>
      <div class="streak-meta">
        <Icon name="trophy" size={16} />
        <span>Rekord {weeks(report.record)}</span>
      </div>
      <ul class="week-checks" aria-label="Diese Woche">
        <li class={report.thisWeek.kraft ? 'is-done' : ''}>
          {report.thisWeek.kraft ? <Icon name="check" size={14} /> : <span class="week-check-empty" />}
          Kraft
        </li>
        <li class={report.thisWeek.cardio ? 'is-done' : ''}>
          {report.thisWeek.cardio ? <Icon name="check" size={14} /> : <span class="week-check-empty" />}
          Cardio
        </li>
      </ul>
      <div class={`streak-today today-${done ? 'count' : 'pending'}`}>{activeWeekStatus(report)}</div>
    </div>
  );
}
