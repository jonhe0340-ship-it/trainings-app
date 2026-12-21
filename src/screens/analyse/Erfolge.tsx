import { useMemo } from 'preact/hooks';
import { loadDayNotes } from '../../db/dayNoteRepo';
import { loadCore } from '../../db/repo';
import { loadWorkouts } from '../../db/workoutRepo';
import {
  BADGE_TITLES,
  computeBadges,
  progressRatio,
  progressText,
  tierAriaLabel,
  tierShort,
  tierUnit,
  valueText,
} from '../../domain/badges';
import type { BadgeCategory, BadgeTrack } from '../../domain/badges';
import { formatDayMonth, formatNumeric } from '../../domain/dates';
import { sickDays } from '../../domain/dayNotes';
import type { DateKey } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { Card, Loading, PageHeader } from '../../ui/components';
import { Icon } from '../../ui/icons';
import type { IconName } from '../../ui/icons';
import { AnalyseNav } from './AnalyseNav';

const ICONS: Record<BadgeCategory, IconName> = {
  einheiten: 'check',
  streak: 'flame',
  trainings: 'training',
  volumen: 'analyse',
};

/** „17. Dez.“ im aktuellen Jahr, sonst „17.12.2025“. */
function shortDate(date: DateKey, today: DateKey): string {
  return date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(date) : formatNumeric(date);
}

/** Erfolge: werden bei jedem Öffnen aus Einträgen und Trainings berechnet, nichts gespeichert. */
export function Erfolge() {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: notes } = useQuery('dayNotes', loadDayNotes);

  const report = useMemo(() => {
    if (!core || !workouts || !notes) return undefined;
    return computeBadges({
      today,
      streakStart: core.settings.streakStart,
      entries: core.entries,
      workouts,
      // Kranktage unterbrechen den Streak nicht
      sickDays: sickDays(notes),
    });
  }, [core, workouts, notes, today]);

  return (
    <main class="screen">
      <PageHeader title="Analyse" />
      <AnalyseNav active="erfolge" />
      {!report ? (
        <Loading />
      ) : (
        <>
          <Card class="pad bd-summary">
            <span class="bd-summary-icon">
              <Icon name="trophy" size={24} />
            </span>
            <span class="bd-summary-text">
              {report.reached} von {report.total} Erfolgen
            </span>
            <span class="bd-bar" aria-hidden="true">
              <span style={{ width: `${(report.reached / report.total) * 100}%` }} />
            </span>
          </Card>
          {report.tracks.map((t) => (
            <TrackCard key={t.category} track={t} today={today} />
          ))}
        </>
      )}
    </main>
  );
}

function TrackCard({ track, today }: { track: BadgeTrack; today: DateKey }) {
  const { category } = track;
  return (
    <section class={`card pad bd-card bd-${category}`}>
      <h2 class="bd-title">
        <Icon name={ICONS[category]} size={20} />
        <span>{BADGE_TITLES[category]}</span>
      </h2>
      <p class="bd-value">{valueText(category, track.value)}</p>
      <div class="bd-progress">
        <span class="bd-bar" aria-hidden="true">
          <span style={{ width: `${progressRatio(track) * 100}%` }} />
        </span>
        <span class="bd-progress-text">{progressText(track)}</span>
      </div>
      <div class="bd-grid">
        {track.tiers.map((tier) => (
          <div
            key={tier.threshold}
            class={`bd-badge${tier.reachedOn ? ' is-reached' : ''}`}
            role="img"
            aria-label={tierAriaLabel(category, tier)}
          >
            <span class="bd-badge-value" aria-hidden="true">
              {tierShort(category, tier.threshold)}
            </span>
            <span class="bd-badge-unit" aria-hidden="true">
              {tierUnit(category, tier.threshold)}
            </span>
            <span class="bd-badge-date" aria-hidden="true">
              {tier.reachedOn ? shortDate(tier.reachedOn, today) : 'offen'}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
