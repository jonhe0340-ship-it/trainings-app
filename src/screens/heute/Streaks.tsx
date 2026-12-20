import type { WeekStreak } from '../../domain/modes';
import { streakHint } from '../../domain/overview';
import type { StreakReport, StreakSummary } from '../../domain/streaks';
import type { UnitType } from '../../domain/types';
import { ColorDot } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { weeksLabel, weekStreakStatus } from '../shared/goalsView';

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
  const motivation = streakHint(summary);
  const active = summary.current > 0;
  const record = summary.current >= 2 && summary.current >= summary.record;
  return (
    <div class={`streak-tile${active ? ' is-active' : ''}${record ? ' is-record' : ''}`}>
      <div class="streak-title">{title}</div>
      <div class="streak-value">
        <Icon name="flame" size={22} />
        <span>{days(summary.current)}</span>
      </div>
      <div class="streak-meta">
        <Icon name="trophy" size={16} />
        <span>Rekord {days(summary.record)}</span>
      </div>
      {motivation && <div class="streak-motivation">{motivation}</div>}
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

/** Ohne Plan: Wochen in Folge, die geschafft sind. */
export function WeekStreakTile({ streak, subtitle }: { streak: WeekStreak; subtitle: string }) {
  const status = weekStreakStatus(streak.thisWeek);
  const active = streak.current > 0;
  const record = streak.current >= 2 && streak.current >= streak.record;
  return (
    <div class={`streak-tile gl-week-streak${active ? ' is-active' : ''}${record ? ' is-record' : ''}`}>
      <div class="streak-title">Wochen-Streak</div>
      <div class="gl-streak-sub">{subtitle}</div>
      <div class="streak-value">
        <Icon name="flame" size={22} />
        <span>{weeksLabel(streak.current)}</span>
      </div>
      <div class="streak-meta">
        <Icon name="trophy" size={16} />
        <span>Rekord {weeksLabel(streak.record)}</span>
      </div>
      {status && <div class={`streak-today today-${streak.thisWeek === 'met' ? 'count' : 'pending'}`}>{status}</div>}
    </div>
  );
}

export function TypeStreaks({ report, unitTypes }: { report: StreakReport; unitTypes: UnitType[] }) {
  const rows = unitTypes.filter((u) => report.byType[u.id]);
  if (rows.length === 0) return <p class="hint pad">Noch keine Daten seit dem Startdatum.</p>;
  const max = Math.max(1, ...rows.map((u) => report.byType[u.id].record));
  return (
    <ul class="type-streaks">
      {rows.map((u) => {
        const s = report.byType[u.id];
        return (
          <li key={u.id} style={{ '--unit': u.color }}>
            <span class="type-name">
              <ColorDot color={u.color} />
              {u.name}
            </span>
            <span class={`type-current${s.current > 0 ? ' is-active' : ''}`}>
              <Icon name="flame" size={16} />
              {times(s.current)}
            </span>
            <span class="type-record">Rekord {s.record}</span>
            {/* Balken: aktuelle Serie im Verhältnis zum größten Rekord */}
            <span class="type-bar" aria-hidden="true">
              <span style={{ width: `${(s.current / max) * 100}%` }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
