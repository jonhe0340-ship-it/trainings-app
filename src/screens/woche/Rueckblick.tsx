import { useMemo } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { loadRuns } from '../../db/runRepo';
import { loadWorkouts } from '../../db/workoutRepo';
import { addDays, formatDayMonth, formatWeekRange, isDateKey, startOfWeek, weekdayShort } from '../../domain/dates';
import { isEmptyReview, weekReview } from '../../domain/review';
import type { WeekReview } from '../../domain/review';
import { formatKmShort } from '../../domain/runs';
import { formatVolume } from '../../domain/templates';
import { formatDuration, formatSet } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useSwipe } from '../../hooks/useSwipe';
import { useToday } from '../../hooks/useToday';
import { href, navigate } from '../../router';
import { Card, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { isFreeMode, weekDoneCount } from '../../domain/modes';
import { plannedUnitsFor } from '../shared/DayUnits';
import { GoalsCard, WeekDoneCard } from '../shared/GoalsCard';
import { weekMode } from '../shared/goalsView';
import { WocheNav } from './WocheNav';

const weekPath = (monday: string) => `woche/rueckblick/${monday}`;

/** Große Quote mit schlichtem Balken. */
function QuoteCard({ r, current }: { r: WeekReview; current: boolean }) {
  if (r.planned === 0) {
    return (
      <Card class="pad rv-quote">
        <p class="rv-quote-text">In dieser Woche war keine Einheit geplant.</p>
      </Card>
    );
  }
  if (r.percent === null) {
    return (
      <Card class="pad rv-quote">
        <p class="rv-quote-text">
          {r.planned} {r.planned === 1 ? 'Einheit' : 'Einheiten'} geplant – noch nichts fällig.
        </p>
      </Card>
    );
  }
  const details = [
    r.skipped > 0 && `${r.skipped} übersprungen${r.excused > 0 ? ` (davon ${r.excused} krank/verletzt)` : ''}`,
    r.missed > 0 && `${r.missed} ohne Eintrag`,
    r.open > 0 && `${r.open} noch offen`,
  ].filter(Boolean);
  return (
    <Card class="pad rv-quote">
      <div class="rv-quote-head">
        <span class="rv-percent">{r.percent} %</span>
        {current && <span class="rv-so-far">bisher</span>}
      </div>
      <p class="rv-quote-text">
        <strong>
          {r.done} von {r.due}
        </strong>{' '}
        {current && r.open > 0 ? 'fälligen Einheiten erledigt' : 'Einheiten erledigt'}
      </p>
      <div
        class="progress rv-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={r.percent}
        aria-label={`${r.percent} % erledigt`}
      >
        <div class="progress-bar" style={{ width: `${r.percent}%` }} />
      </div>
      {details.length > 0 && <p class="rv-quote-details">{details.join(' · ')}</p>}
    </Card>
  );
}

function Tiles({ r }: { r: WeekReview }) {
  if (r.workouts === 0 && r.runs === 0) {
    return <p class="hint rv-no-training">In dieser Woche noch kein Training und kein Lauf gespeichert.</p>;
  }
  const split = [
    r.workouts > 0 && `Kraft ${formatDuration(r.workoutMs)}`,
    r.runs > 0 && `Lauf ${formatDuration(r.runMs)}`,
  ].filter(Boolean);
  return (
    <div class="stat-tiles rv-tiles">
      <div class="stat-tile rv-tile-volume">
        <span class="stat-label">Volumen</span>
        <span class="stat-value">{formatVolume(r.volume)} kg</span>
        <span class="stat-note">Arbeitssätze</span>
      </div>
      <div class="stat-tile rv-tile-time">
        <span class="stat-label">Trainingszeit</span>
        <span class="stat-value">{formatDuration(r.workoutMs + r.runMs)}</span>
        <span class="stat-note">{split.join(' · ')}</span>
      </div>
      <div class="stat-tile rv-tile-count">
        <span class="stat-label">Trainings · Läufe</span>
        <span class="stat-value">
          {r.workouts} · {r.runs}
        </span>
        <span class="stat-note">{r.runs > 0 ? formatKmShort(r.runKm) : 'keine Läufe'}</span>
      </div>
    </div>
  );
}

function HeaviestCard({ r }: { r: WeekReview }) {
  if (r.workouts === 0) return null;
  const h = r.heaviest;
  return (
    <Section title="Schwerster Satz">
      <Card class="rv-heaviest">
        {h ? (
          <a class="rv-row rv-heaviest-link" href={href(`analyse/uebung/${encodeURIComponent(h.exercise)}`)}>
            <span class="rv-row-main">
              <span class="rv-row-title">{h.exercise || 'Ohne Namen'}</span>
              <span class="rv-row-meta">
                {weekdayShort(h.date)}, {formatDayMonth(h.date)}
              </span>
            </span>
            <span class="rv-heaviest-value">{formatSet(h)}</span>
            <Icon name="chevronRight" size={20} class="rv-chevron" />
          </a>
        ) : (
          <p class="hint pad rv-empty">Nur Sätze ohne Zusatzgewicht.</p>
        )}
      </Card>
    </Section>
  );
}

function ReasonsCard({ r, free }: { r: WeekReview; free: boolean }) {
  if (r.due === 0) return null;
  // Ohne Plan nur, wenn wirklich etwas übersprungen wurde
  if (free && r.reasons.length === 0) return null;
  return (
    <Section title="Skip-Gründe">
      <Card class="rv-reasons">
        {r.reasons.length === 0 ? (
          <p class="hint pad rv-empty">Keine Einheit übersprungen.</p>
        ) : (
          <ul class="rv-reason-list">
            {r.reasons.map((x) => (
              <li class="rv-row rv-reason" key={x.reason ?? 'ohne'}>
                <span class="rv-row-title">{x.label}</span>
                <span class="rv-count">{x.count}×</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Section>
  );
}

/** Wochenrückblick: Quote, Skip-Gründe, Volumen, Trainingszeit, schwerster Satz. */
export function Rueckblick({ week }: { week?: string }) {
  const today = useToday();
  const monday = startOfWeek(week && isDateKey(week) ? week : today);
  const currentMonday = startOfWeek(today);
  const isCurrent = monday === currentMonday;
  const { data: core } = useQuery('core', loadCore);
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: runs } = useQuery('runs', loadRuns);

  const review = useMemo(() => {
    if (!core || !workouts || !runs) return null;
    return weekReview({
      monday,
      today,
      // Nur bekannte Einheitstypen, wie in der Wochenübersicht.
      plannedFor: (date) => plannedUnitsFor(core, date, today).map((p) => p.unit.id),
      entries: core.entries,
      workouts,
      runs,
    });
  }, [core, workouts, runs, monday, today]);

  const mode = weekMode(core?.settings.trainingModes ?? [], monday, today);

  const swipe = useSwipe((dir) => navigate(weekPath(addDays(monday, dir === 'left' ? 7 : -7))));

  return (
    <main class="screen swipe-area rv-screen" {...swipe}>
      <PageHeader
        title="Rückblick"
        subtitle={isCurrent ? `${formatWeekRange(monday)} · laufende Woche` : formatWeekRange(monday)}
        actions={
          <>
            <a class="icon-btn" href={href(weekPath(addDays(monday, -7)))} aria-label="Vorherige Woche">
              <Icon name="chevronLeft" />
            </a>
            <a class="icon-btn" href={href(weekPath(addDays(monday, 7)))} aria-label="Nächste Woche">
              <Icon name="chevronRight" />
            </a>
          </>
        }
      />
      <WocheNav active="rueckblick" />
      {!isCurrent && (
        <a class="text-link" href={href('woche/rueckblick')}>
          Zur aktuellen Woche
        </a>
      )}
      {!review || !core ? (
        <Loading />
      ) : isFreeMode(mode) ? (
        // Ohne Plan ist die Quote sinnlos: Ziele bzw. Anzahl statt Quote
        <>
          <Section>
            {mode === 'ziele' ? (
              <GoalsCard core={core} monday={monday} />
            ) : (
              <WeekDoneCard count={weekDoneCount(core.entries, monday)} />
            )}
          </Section>
          <Tiles r={review} />
          <HeaviestCard r={review} />
          <ReasonsCard r={review} free />
        </>
      ) : isEmptyReview(review) ? (
        <Card class="pad rv-empty-week">
          <Icon name="rest" size={26} />
          <p>In dieser Woche war nichts geplant und es wurde nichts eingetragen.</p>
        </Card>
      ) : (
        <>
          <Section>
            <QuoteCard r={review} current={isCurrent} />
          </Section>
          <Tiles r={review} />
          <HeaviestCard r={review} />
          <ReasonsCard r={review} free={false} />
        </>
      )}
    </main>
  );
}
