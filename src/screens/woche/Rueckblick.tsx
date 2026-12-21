import { useMemo } from 'preact/hooks';
import { loadDayNotes } from '../../db/dayNoteRepo';
import { loadCore } from '../../db/repo';
import { loadRuns } from '../../db/runRepo';
import { loadWorkouts } from '../../db/workoutRepo';
import { addDays, formatDayMonth, formatWeekRange, isDateKey, startOfWeek, weekdayShort } from '../../domain/dates';
import { addMonths, firstDay, formatMonth, lastDay, monthOf, parseMonth } from '../../domain/calendar';
import { sickCount } from '../../domain/dayNotes';
import { doneCount, isEmptyReview, periodReview } from '../../domain/review';
import type { WeekReview } from '../../domain/review';
import { formatKmShort } from '../../domain/runs';
import { formatVolume } from '../../domain/templates';
import { formatDuration, formatSet } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useSwipe } from '../../hooks/useSwipe';
import { useToday } from '../../hooks/useToday';
import { href, navigate } from '../../router';
import { Card, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { isFreeMode, weekDoneCount } from '../../domain/modes';
import { plannedUnitsFor } from '../shared/DayUnits';
import { GoalsCard, WeekDoneCard } from '../shared/GoalsCard';
import { weekMode } from '../shared/goalsView';
import { WocheNav } from './WocheNav';

const weekPath = (monday: string) => `woche/rueckblick/${monday}`;
const monthPath = (month: string) => `woche/rueckblick/monat/${month}`;

export type ReviewScope = 'woche' | 'monat';
const SCOPE_OPTIONS = [
  { value: 'woche' as const, label: 'Woche' },
  { value: 'monat' as const, label: 'Monat' },
];

/** Texte, die sich zwischen Woche und Monat unterscheiden. */
const WORDS: Record<ReviewScope, { in: string; current: string }> = {
  woche: { in: 'In dieser Woche', current: 'Zur aktuellen Woche' },
  monat: { in: 'In diesem Monat', current: 'Zum aktuellen Monat' },
};

/** Große Quote mit schlichtem Balken. */
function QuoteCard({ r, current, scope }: { r: WeekReview; current: boolean; scope: ReviewScope }) {
  if (r.planned === 0) {
    return (
      <Card class="pad rv-quote">
        <p class="rv-quote-text">{WORDS[scope].in} war keine Einheit geplant.</p>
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

function Tiles({ r, scope }: { r: WeekReview; scope: ReviewScope }) {
  if (r.workouts === 0 && r.runs === 0) {
    return <p class="hint rv-no-training">{WORDS[scope].in} noch kein Training und kein Lauf gespeichert.</p>;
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

function ReasonsCard({ r }: { r: WeekReview }) {
  if (r.due === 0) return null;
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

/** Ohne Plan: ganze Tage krank oder verletzt im Zeitraum. */
function SickDaysCard({ count }: { count: number }) {
  return (
    <Section title="Kranktage">
      <Card class="rv-sick">
        {count === 0 ? (
          <p class="hint pad rv-empty">Keine Kranktage.</p>
        ) : (
          <p class="pad rv-sick-text">
            <strong>{count}</strong> {count === 1 ? 'Tag' : 'Tage'} krank oder verletzt
          </p>
        )}
      </Card>
    </Section>
  );
}

/** Rückblick für eine Woche oder einen ganzen Monat: Quote, Skip-Gründe, Volumen, Trainingszeit, schwerster Satz. */
export function Rueckblick({ scope = 'woche', param }: { scope?: ReviewScope; param?: string }) {
  const today = useToday();
  const isMonth = scope === 'monat';
  // Woche: Montag; Monat: „2026-12“
  const monday = startOfWeek(!isMonth && param && isDateKey(param) ? param : today);
  const month = parseMonth(isMonth ? param : undefined, today);
  const from = isMonth ? firstDay(month) : monday;
  const to = isMonth ? lastDay(month) : addDays(monday, 6);
  const isCurrent = isMonth ? month === monthOf(today) : monday === startOfWeek(today);
  const { data: core } = useQuery('core', loadCore);
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: runs } = useQuery('runs', loadRuns);
  const { data: notes } = useQuery('dayNotes', loadDayNotes);

  const review = useMemo(() => {
    if (!core || !workouts || !runs) return null;
    return periodReview({
      from,
      to,
      today,
      // Nur bekannte Einheitstypen, wie in der Wochenübersicht.
      plannedFor: (date) => plannedUnitsFor(core, date, today).map((p) => p.unit.id),
      entries: core.entries,
      workouts,
      runs,
    });
  }, [core, workouts, runs, from, to, today]);

  // Modus am Ende des Zeitraums bzw. heute (laufender Zeitraum)
  const mode = weekMode(core?.settings.trainingModes ?? [], isMonth ? startOfWeek(to < today ? to : today) : monday, today);

  const go = (step: number) => (isMonth ? monthPath(addMonths(month, step)) : weekPath(addDays(monday, step * 7)));
  const swipe = useSwipe((dir) => navigate(go(dir === 'left' ? 1 : -1)));

  return (
    <main class="screen swipe-area rv-screen" {...swipe}>
      <PageHeader
        title="Rückblick"
        subtitle={
          isMonth
            ? `${formatMonth(month)}${isCurrent ? ' · laufender Monat' : ''}`
            : isCurrent
              ? `${formatWeekRange(monday)} · laufende Woche`
              : formatWeekRange(monday)
        }
        actions={
          <>
            <a class="icon-btn" href={href(go(-1))} aria-label={isMonth ? 'Vorheriger Monat' : 'Vorherige Woche'}>
              <Icon name="chevronLeft" />
            </a>
            <a class="icon-btn" href={href(go(1))} aria-label={isMonth ? 'Nächster Monat' : 'Nächste Woche'}>
              <Icon name="chevronRight" />
            </a>
          </>
        }
      />
      <WocheNav active="rueckblick" />
      <Segmented
        label="Rückblick für"
        value={scope}
        options={SCOPE_OPTIONS}
        onChange={(s) => navigate(s === 'monat' ? monthPath(monthOf(from)) : weekPath(startOfWeek(isMonth ? (isCurrent ? today : from) : monday)))}
      />
      {!isCurrent && (
        <a class="text-link" href={href(isMonth ? monthPath(monthOf(today)) : 'woche/rueckblick')}>
          {WORDS[scope].current}
        </a>
      )}
      {!review || !core || !notes ? (
        <Loading />
      ) : isFreeMode(mode) ? (
        // Ohne Plan ist die Quote sinnlos: Ziele bzw. Anzahl statt Quote
        <>
          <Section>
            {mode === 'ziele' && !isMonth ? (
              <GoalsCard core={core} monday={monday} />
            ) : (
              <WeekDoneCard count={isMonth ? doneCount(core.entries, from, to) : weekDoneCount(core.entries, monday)} />
            )}
          </Section>
          <Tiles r={review} scope={scope} />
          <HeaviestCard r={review} />
          {/* Ohne Plan gibt es keine Skip-Einträge, dafür die Kranktage */}
          <SickDaysCard count={sickCount(notes, from, to)} />
        </>
      ) : isEmptyReview(review) ? (
        <Card class="pad rv-empty-week">
          <Icon name="rest" size={26} />
          <p>{WORDS[scope].in} war nichts geplant und es wurde nichts eingetragen.</p>
        </Card>
      ) : (
        <>
          <Section>
            <QuoteCard r={review} current={isCurrent} scope={scope} />
          </Section>
          <Tiles r={review} scope={scope} />
          <HeaviestCard r={review} />
          <ReasonsCard r={review} />
        </>
      )}
    </main>
  );
}
