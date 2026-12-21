import { useState } from 'preact/hooks';
import { useBodyweight } from '../../hooks/useBodyweight';
import { loadWorkouts } from '../../db/workoutRepo';
import {
  averagePerWeek,
  describePersonalRecord,
  exerciseHistories,
  recordsOf,
  trainingHints,
  weeklyStats,
} from '../../domain/analysis';
import type { ExerciseHistory, Hint, WeekStats } from '../../domain/analysis';
import { formatDayMonth, formatWeekRange } from '../../domain/dates';
import { formatVolume } from '../../domain/templates';
import type { DateKey } from '../../domain/types';
import { formatDuration } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { href } from '../../router';
import type { Bar } from '../../ui/charts';
import { BarChart } from '../../ui/charts';
import { Card, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { AnalyseNav } from './AnalyseNav';

const WEEKS = 12;
const RECORDS_VISIBLE = 5;

const fmtDecimal = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** Adresse der Auswertung einer Übung. */
export function exercisePath(name: string): string {
  return `analyse/uebung/${encodeURIComponent(name)}`;
}

/** „17. Dez.“ bzw. „17. Dez. 2025“, wenn das Jahr nicht das aktuelle ist. */
export function shortDate(key: DateKey, today: DateKey): string {
  const text = formatDayMonth(key);
  return key.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${key.slice(0, 4)}`;
}

/** „8 Trainings · zuletzt 17. Dez.“ */
export function exerciseMeta(h: ExerciseHistory, today: DateKey): string {
  const n = h.sessions.length;
  const last = h.sessions[n - 1];
  const count = `${n} ${n === 1 ? 'Training' : 'Trainings'}`;
  return last ? `${count} · zuletzt ${shortDate(last.date, today)}` : count;
}

/** Hinweis zu Progression oder Stagnation; mit `link` als ganze Zeile verlinkt. */
export function HintCard({ hint, link }: { hint: Hint; link?: boolean }) {
  const cls = `card an-hint is-${hint.kind}`;
  const body = (
    <>
      <span class="an-hint-icon">
        <Icon name={hint.kind === 'erhoehen' ? 'analyse' : 'info'} size={20} />
      </span>
      <span class="an-hint-text">
        <strong>{hint.exercise}</strong>
        <span>{hint.text}</span>
      </span>
      {link && <Icon name="chevronRight" size={20} class="link-row-chevron" />}
    </>
  );
  return link ? (
    <a class={cls} href={href(exercisePath(hint.exercise))}>
      {body}
    </a>
  ) : (
    <div class={cls} role="note">
      {body}
    </div>
  );
}

type WeekMetric = 'volumen' | 'trainings';

const WEEK_METRICS: ReadonlyArray<{ value: WeekMetric; label: string }> = [
  { value: 'volumen', label: 'Volumen' },
  { value: 'trainings', label: 'Trainings' },
];

function weekBars(weeks: readonly WeekStats[], metric: WeekMetric): Bar[] {
  return weeks.map((w) => {
    const base = { key: w.monday, label: `${Number(w.monday.slice(8))}.${Number(w.monday.slice(5, 7))}.`, title: `Woche ${formatWeekRange(w.monday)}` };
    if (metric === 'volumen') return { ...base, value: w.volume, valueText: `${formatVolume(w.volume)} kg` };
    const count = `${w.trainings} ${w.trainings === 1 ? 'Training' : 'Trainings'}`;
    return {
      ...base,
      value: w.trainings,
      valueText: w.durationMs > 0 ? `${count} · ${formatDuration(w.durationMs)}` : count,
    };
  });
}

/** Analyse-Startseite: Hinweise, Wochenwerte, Rekorde und alle Übungen. */
export function Uebungen() {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const today = useToday();
  const [weekMetric, setWeekMetric] = useState<WeekMetric>('volumen');
  const [allRecords, setAllRecords] = useState(false);
  const bw = useBodyweight();

  if (!workouts || !bw.ready) return <Loading />;

  const hasDone = workouts.some((w) => w.status === 'done');
  if (!hasDone) {
    return (
      <main class="screen">
        <PageHeader title="Analyse" />
        <AnalyseNav active="uebungen" />
        <p class="hint an-empty">
          Noch keine Trainings. Sobald du ein Training beendet hast, siehst du hier Verlauf, Rekorde und Hinweise.
        </p>
      </main>
    );
  }

  // Körpergewichtsübungen: Körpergewicht + Zusatzgewicht (Volumen je Woche bleibt wie eingetragen)
  const histories = exerciseHistories(bw.effective(workouts));
  const hints = trainingHints(histories, today);
  const weeks = weeklyStats(workouts, today, WEEKS);
  const records = histories
    .flatMap((h) => {
      const r = recordsOf(h)[0];
      return r ? [{ h, r }] : [];
    })
    .sort((a, b) => (a.r.date === b.r.date ? a.h.name.localeCompare(b.h.name, 'de-DE') : a.r.date < b.r.date ? 1 : -1));
  const visibleRecords = allRecords ? records : records.slice(0, RECORDS_VISIBLE);

  return (
    <main class="screen">
      <PageHeader title="Analyse" />
      <AnalyseNav active="uebungen" />

      {hints.length > 0 && (
        <Section title="Hinweise">
          <div class="stack an-hints">
            {hints.map((hint) => (
              <HintCard key={`${hint.exercise}-${hint.kind}`} hint={hint} link />
            ))}
          </div>
        </Section>
      )}

      <Section title="Pro Woche" footer={`Ø ${fmtDecimal.format(averagePerWeek(weeks))} Trainings pro Woche (${WEEKS} Wochen)`}>
        <Card class="pad an-chart-card">
          <Segmented label="Kennzahl Woche" value={weekMetric} options={WEEK_METRICS} onChange={setWeekMetric} />
          <BarChart
            bars={weekBars(weeks, weekMetric)}
            ariaLabel={weekMetric === 'volumen' ? 'Volumen pro Woche' : 'Trainings pro Woche'}
            formatTick={(v) => (weekMetric === 'volumen' ? formatVolume(v) : fmtDecimal.format(v))}
          />
        </Card>
      </Section>

      {records.length > 0 && (
        <Section title="Persönliche Rekorde">
          <Card class="list-card an-records">
            {visibleRecords.map(({ h, r }) => (
              <a key={h.key} class="link-row an-record" href={href(exercisePath(h.name))}>
                <span class="record-icon">
                  <Icon name="trophy" size={20} />
                </span>
                <span class="an-record-text">
                  <strong>{h.name}</strong>
                  <span>{describePersonalRecord(r)}</span>
                </span>
                <span class="an-record-date">{shortDate(r.date, today)}</span>
              </a>
            ))}
            {records.length > RECORDS_VISIBLE && (
              <button type="button" class="link-row an-more" aria-expanded={allRecords} onClick={() => setAllRecords(!allRecords)}>
                <span class="link-row-label">{allRecords ? 'Weniger Rekorde zeigen' : 'Alle Rekorde zeigen'}</span>
                <Icon name={allRecords ? 'chevronUp' : 'chevronDown'} size={20} class="link-row-chevron" />
              </button>
            )}
          </Card>
        </Section>
      )}

      <Section title="Übungen">
        <Card class="list-card">
          {histories.map((h) => (
            <a key={h.key} class="link-row an-exercise-row" href={href(exercisePath(h.name))} aria-label={`${h.name} auswerten`}>
              <span class="tpl-text">
                <span class="link-row-label">{h.name}</span>
                <span class="tpl-meta">
                  {exerciseMeta(h, today)}
                  {h.bodyweight && ' · Körpergewicht'}
                </span>
              </span>
              <Icon name="chevronRight" size={20} class="link-row-chevron" />
            </a>
          ))}
        </Card>
      </Section>
    </main>
  );
}
