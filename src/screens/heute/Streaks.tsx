import { streakHint } from '../../domain/overview';
import { MAX_PAUSE_DAYS, streakStatus } from '../../domain/streaks';
import type { StreakReport } from '../../domain/streaks';
import { Icon } from '../../ui/icons';

function days(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`;
}

/** Die eine Streak: Trainingstage in Folge, bis zu drei Tage Pause dazwischen. */
export function StreakCard({ report }: { report: StreakReport }) {
  const active = report.current > 0;
  const record = report.current >= 2 && report.current >= report.record;
  const motivation = streakHint(report);
  const tone = report.trainedToday ? 'count' : active && report.pauseLeft === 0 ? 'break' : 'pending';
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
      <div class={`streak-today today-${tone}`}>{streakStatus(report)}</div>
    </div>
  );
}
