import { useState } from 'preact/hooks';
import { useBodyweight } from '../../hooks/useBodyweight';
import { loadWorkouts } from '../../db/workoutRepo';
import {
  METRIC_LABELS,
  exerciseHistories,
  findHistory,
  formatMetric,
  metricSeries,
  metricsFor,
  periodStart,
  trainingHints,
} from '../../domain/analysis';
import type { ExerciseHistory, ExerciseSession, Hint, Metric, Period } from '../../domain/analysis';
import { formatDayMonth, keyToUtc } from '../../domain/dates';
import { formatKg, formatVolume } from '../../domain/templates';
import type { DateKey } from '../../domain/types';
import { formatSet } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { href } from '../../router';
import type { LinePoint } from '../../ui/charts';
import { LineChart } from '../../ui/charts';
import { Card, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { PeriodPicker } from './PeriodPicker';
import { HintCard, exerciseMeta, shortDate } from './Uebungen';

const BACK = { path: 'analyse', label: 'Analyse' };
const LAST_SESSIONS = 5;
const HOUR_MS = 3_600_000;

const fmtTick = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** Erste Session mit dem höchsten Wert (Rekorde zählen ab dem ersten Erreichen). */
function bestSession(h: ExerciseHistory, pick: (s: ExerciseSession) => number | null): { value: number; session: ExerciseSession } | null {
  let best: { value: number; session: ExerciseSession } | null = null;
  for (const s of h.sessions) {
    const v = pick(s);
    if (v !== null && (best === null || v > best.value)) best = { value: v, session: s };
  }
  return best;
}

/** Punkte fürs Diagramm; zwei Trainings am selben Tag bekommen einen kleinen Zeitversatz. */
function chartPoints(h: ExerciseHistory, metric: Metric, from: DateKey | null): LinePoint[] {
  const out: LinePoint[] = [];
  let lastX = -Infinity;
  for (const p of metricSeries(h, metric, from)) {
    let x = keyToUtc(p.date);
    if (x <= lastX) x = lastX + HOUR_MS;
    lastX = x;
    out.push({ x, y: p.value, label: `${formatDayMonth(p.date)} ${p.date.slice(0, 4)}`, valueText: formatMetric(p.value, metric) });
  }
  return out;
}

function Tile({ label, value, date }: { label: string; value: string; date?: string }) {
  return (
    <div class="stat-tile an-tile">
      <span class="stat-label">{label}</span>
      <span class="stat-value">
        {value}
      </span>
      {date && <span class="an-tile-date">{date}</span>}
    </div>
  );
}

function BestTiles({ h, today }: { h: ExerciseHistory; today: DateKey }) {
  const reps = bestSession(h, (s) => s.bestReps);
  const repsTile = (
    <Tile label="Beste Wdh" value={reps ? `${reps.value}` : '–'} date={reps ? shortDate(reps.session.date, today) : undefined} />
  );
  if (h.bodyweight && !h.withBodyKg) {
    const last = h.sessions[h.sessions.length - 1];
    return (
      <div class="stat-tiles an-tiles-2">
        {repsTile}
        <Tile label="Trainings" value={String(h.sessions.length)} date={last ? `zuletzt ${shortDate(last.date, today)}` : undefined} />
      </div>
    );
  }
  const kg = bestSession(h, (s) => s.maxKg);
  const orm = bestSession(h, (s) => s.best1RM);
  // Körpergewichtsübung: Werte sind Zusatzgewicht
  const plus = h.withBodyKg ? '+' : '';
  return (
    <div class="stat-tiles">
      <Tile
        label="Max-Gewicht"
        value={kg ? `${plus}${formatKg(kg.value)} kg` : '–'}
        // Wiederholungen in der Zeile darunter, damit das Gewicht auf schmalen Handys ganz sichtbar bleibt
        date={kg ? [kg.session.repsAtMax !== null ? `× ${kg.session.repsAtMax}` : '', shortDate(kg.session.date, today)].filter(Boolean).join(' · ') : undefined}
      />
      <Tile
        label="1RM geschätzt"
        value={orm ? `${plus}${formatKg(orm.value)} kg` : '–'}
        date={orm ? shortDate(orm.session.date, today) : undefined}
      />
      {repsTile}
    </div>
  );
}

function sessionAmount(s: ExerciseSession): string {
  if (s.volume > 0) return `${formatVolume(s.volume)} kg`;
  const reps = s.sets.reduce((sum, x) => sum + (x.reps ?? 0), 0);
  return `${reps} Wdh`;
}

function Detail({ h, hints }: { h: ExerciseHistory; hints: readonly Hint[] }) {
  const today = useToday();
  const metrics = metricsFor(h);
  const [picked, setPicked] = useState<Metric>(metrics[0]);
  const [period, setPeriod] = useState<Period>('3m');
  const metric = metrics.includes(picked) ? picked : metrics[0];
  const points = chartPoints(h, metric, periodStart(period, today));
  const hint = hints.find((x) => x.exercise === h.name);
  const recent = h.sessions.slice(-LAST_SESSIONS).reverse();

  return (
    <main class="screen">
      <PageHeader
        title={h.name}
        subtitle={h.bodyweight ? 'Körpergewicht · nach Wiederholungen bewertet' : exerciseMeta(h, today)}
        back={BACK}
      />

      <BestTiles h={h} today={today} />

      {hint && (
        <div class="an-detail-hint">
          <HintCard hint={hint} />
        </div>
      )}

      <Section title="Verlauf" footer={metric === '1rm' ? 'Geschätzt nach Epley: Gewicht × (1 + Wdh/30).' : undefined}>
        <Card class="pad an-chart-card">
          <div class="an-controls">
            {metrics.length > 1 && (
              <div class="an-metric">
                <Segmented
                  label="Kennzahl"
                  value={metric}
                  options={metrics.map((m) => ({ value: m, label: METRIC_LABELS[m] }))}
                  onChange={setPicked}
                />
              </div>
            )}
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
          <LineChart
            points={points}
            ariaLabel={`Verlauf ${METRIC_LABELS[metric]} ${h.name}`}
            formatTick={(v) => fmtTick.format(v)}
            emptyText="Keine Werte in diesem Zeitraum"
          />
        </Card>
      </Section>

      <Section title="Letzte Trainings">
        <Card class="list-card">
          {recent.map((s) => (
            <a key={s.workoutId} class="link-row an-session-row" href={href(`training/verlauf/${s.workoutId}`)}>
              <span class="tpl-text">
                <span class="link-row-label">{shortDate(s.date, today)}</span>
                <span class="an-session-sets">{s.sets.map(formatSet).join(' · ')}</span>
              </span>
              <span class="an-session-amount">{sessionAmount(s)}</span>
              <Icon name="chevronRight" size={20} class="link-row-chevron" />
            </a>
          ))}
        </Card>
      </Section>
    </main>
  );
}

/** Auswertung einer Übung: Bestwerte, Verlauf als Diagramm, Hinweis und letzte Trainings. */
export function UebungDetail({ name }: { name: string }) {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const today = useToday();
  const bw = useBodyweight();
  if (!workouts || !bw.ready) return <Loading />;

  // Körpergewichtsübungen: 1RM mit Körpergewicht gerechnet, angezeigt als Zusatzgewicht
  const histories = exerciseHistories(workouts, bw.bodyKgFor);
  const h = findHistory(histories, name);
  if (!h) {
    return (
      <main class="screen">
        <PageHeader title={name || 'Übung'} back={BACK} />
        <p class="hint">Zu dieser Übung gibt es noch keine abgeschlossenen Sätze.</p>
        <a class="text-link" href={href('analyse')}>
          Zurück zur Analyse
        </a>
      </main>
    );
  }
  return <Detail key={h.key} h={h} hints={trainingHints(histories, today)} />;
}
