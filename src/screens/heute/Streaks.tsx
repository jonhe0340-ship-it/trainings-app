import type { StreakReport, StreakSummary } from '../../domain/streaks';
import type { UnitType } from '../../domain/types';
import { ColorDot } from '../../ui/components';
import { Icon } from '../../ui/icons';

function days(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`;
}

function times(n: number): string {
  return `${n}× in Folge`;
}

function todayHint(s: StreakSummary): string | null {
  if (s.today === 'pending') return 'Heute noch offen';
  if (s.today === 'count') return 'Heute geschafft';
  if (s.today === 'break') return 'Heute unterbrochen';
  return null;
}

function StreakTile({ title, summary }: { title: string; summary: StreakSummary }) {
  const hint = todayHint(summary);
  return (
    <div class="streak-tile">
      <div class="streak-title">{title}</div>
      <div class="streak-value">
        <Icon name="flame" size={22} />
        <span>{days(summary.current)}</span>
      </div>
      <div class="streak-meta">
        <Icon name="trophy" size={16} />
        <span>Rekord {days(summary.record)}</span>
      </div>
      {hint && <div class={`streak-today today-${summary.today}`}>{hint}</div>}
    </div>
  );
}

export function StreakOverview({ report }: { report: StreakReport }) {
  return (
    <div class="streak-grid">
      <StreakTile title="Alles erledigt" summary={report.all} />
      <StreakTile title="Mindestens eine" summary={report.any} />
    </div>
  );
}

export function TypeStreaks({ report, unitTypes }: { report: StreakReport; unitTypes: UnitType[] }) {
  const rows = unitTypes.filter((u) => report.byType[u.id]);
  if (rows.length === 0) return <p class="hint">Noch keine Daten seit dem Startdatum.</p>;
  return (
    <ul class="type-streaks">
      {rows.map((u) => {
        const s = report.byType[u.id];
        return (
          <li key={u.id}>
            <span class="type-name">
              <ColorDot color={u.color} />
              {u.name}
            </span>
            <span class="type-current">
              <Icon name="flame" size={16} />
              {times(s.current)}
            </span>
            <span class="type-record">Rekord {s.record}</span>
          </li>
        );
      })}
    </ul>
  );
}
