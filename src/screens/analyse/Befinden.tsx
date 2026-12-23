import { useMemo, useState } from 'preact/hooks';
import { loadDayNotes } from '../../db/dayNoteRepo';
import { loadCore } from '../../db/repo';
import { loadRuns } from '../../db/runRepo';
import { loadWorkouts } from '../../db/workoutRepo';
import { formatDayMonth } from '../../domain/dates';
import { formatPace } from '../../domain/runs';
import { skipReasonLabel } from '../../domain/types';
import type { DateKey, UnitKind } from '../../domain/types';
import {
  buildDays,
  byKind,
  byRating,
  bySkipReason,
  bySleep,
  byWeekday,
  correlations,
  formatR,
  METRIC_LABELS,
  METRICS,
  MIN_N,
  nextDay,
  nextDayByKind,
  ratedDays,
  recordDays,
  sickDaysComparison,
  STRENGTH_ADJ,
  strengthOf,
  summarize,
  trainingVsRest,
} from '../../domain/wellbeing';
import type { Comparison, Correlation, DayRow, LevelRow, Metric } from '../../domain/wellbeing';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { href } from '../../router';
import { LineChart } from '../../ui/charts';
import { Card, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { AnalyseNav } from './AnalyseNav';
import { allEffects, EARLY_DAYS, EARLY_MIN_GROUP, MIN_GROUP, ratedCount, reliableCount, saunaEffects, scoreBySleep, scoreChange, scoreTrend, topPatterns } from '../../domain/patterns';
import { NextDay, Patterns, SaunaDrivers, ScoreBySleep, ScoreHistory, SleepDrivers, TrainingDrivers } from './BefindenMuster';
import {
  BF_PERIODS,
  corrBar,
  daysText,
  firstDataDate,
  formatAvg,
  formatDelta,
  formatKg,
  formatMetricValue,
  formatOne,
  formatPercent,
  hasAnyRating,
  metricPoints,
  rangeFor,
  sortCorrelations,
  trendOf,
} from './befindenView';
import type { BfPeriod } from './befindenView';

const METRIC_OPTIONS = METRICS.map((m) => ({ value: m, label: METRIC_LABELS[m] }));
const fmtTick = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** Analyse: Wie hängen Schlaf, Stimmung und Energie mit dem Training zusammen? */
export function Befinden() {
  const today = useToday();
  const notes = useQuery('dayNotes', loadDayNotes).data;
  const core = useQuery('core', loadCore).data;
  const workouts = useQuery('workouts', loadWorkouts).data;
  const runs = useQuery('runs', loadRuns).data;
  const [period, setPeriod] = useState<BfPeriod>('90');

  const ready = notes && core && workouts && runs;

  const analysis = useMemo(() => {
    if (!notes || !core || !workouts || !runs) return null;
    const kinds = new Map<string, UnitKind>(core.unitTypes.map((u) => [u.id, u.kind]));
    const base = { notes, entries: core.entries, workouts, runs, kindOf: (id: string) => kinds.get(id) };
    const range = rangeFor(period, today, firstDataDate({ notes, entries: core.entries, workouts, runs }));
    const rows = buildDays({ ...base, from: range.from, to: range.to });
    const previous = buildDays({ ...base, from: range.prevFrom, to: range.prevTo });
    // Frühphase richtet sich nach allen je bewerteten Tagen, nicht nach dem gewählten Zeitraum.
    const allRange = rangeFor('alles', today, firstDataDate({ notes, entries: core.entries, workouts, runs }));
    const ratedAll = ratedCount(buildDays({ ...base, from: allRange.from, to: allRange.to }));
    const early = ratedAll < EARLY_DAYS;
    // Muster: Einheitstypen, die im Zeitraum oft genug vorkamen, bekommen einen eigenen „Tag danach“.
    const names = new Map(core.unitTypes.map((u) => [u.id, u.name]));
    const unitCount = new Map<string, number>();
    for (const row of rows) for (const id of row.units) unitCount.set(id, (unitCount.get(id) ?? 0) + 1);
    const unitIds = [...unitCount].filter(([, n]) => n >= (early ? EARLY_MIN_GROUP : MIN_GROUP)).map(([id]) => id);
    const effects = allEffects(rows, { unitName: (id) => names.get(id) ?? 'Einheit', unitIds, early });
    return {
      any: hasAnyRating(notes, workouts),
      range,
      rows,
      rated: ratedDays(rows),
      summary: summarize(rows, previous),
      effects,
      patterns: topPatterns(effects),
      patternCount: reliableCount(effects),
      early,
      ratedAll,
      scoreTrend: scoreTrend(rows),
      scoreChange: scoreChange(rows),
      scoreBySleep: scoreBySleep(rows),
      comparisons: {
        trainingVsRest: trainingVsRest(rows),
        nextDay: nextDay(rows),
        byKind: byKind(rows),
        nextDayByKind: nextDayByKind(rows),
        recordDays: recordDays(rows),
        sickDays: sickDaysComparison(rows),
      },
      bySleep: bySleep(rows),
      byEnergy: byRating(rows, 'energy'),
      byMood: byRating(rows, 'mood'),
      correlations: sortCorrelations(correlations(rows)),
      byWeekday: byWeekday(rows),
      bySkipReason: bySkipReason(rows),
    };
  }, [notes, core, workouts, runs, period, today]);

  const header = (
    <>
      <PageHeader title="Analyse" />
      <AnalyseNav active="befinden" />
    </>
  );

  if (!ready || !analysis) return <Loading />;

  if (!analysis.any) {
    return (
      <main class="screen">
        {header}
        <Card class="pad bf-empty">
          <h2>Noch keine Bewertungen</h2>
          <p>
            Bewerte jeden Tag kurz deinen Schlaf, deine Stimmung und deine Energie. Nach ein paar Tagen siehst du hier, wie dein
            Befinden mit deinem Training zusammenhängt.
          </p>
          <a class="btn btn-primary bf-empty-link" href={href('heute')}>
            <span>Heute bewerten</span>
          </a>
        </Card>
      </main>
    );
  }

  const { range, rows } = analysis;

  return (
    <main class="screen bf">
      {header}
      <div class="bf-period">
        <Segmented label="Zeitraum" value={period} options={BF_PERIODS} onChange={setPeriod} />
      </div>
      <p class="bf-range">
        {formatDayMonth(range.from)} {range.from.slice(0, 4)} bis heute · {daysText(range.days)}
      </p>

      <Overview analysis={analysis} />
      <Patterns list={analysis.patterns} found={analysis.patternCount} rated={analysis.early ? analysis.ratedAll : analysis.rated} early={analysis.early} />
      <ScoreHistory trend={analysis.scoreTrend} change={analysis.scoreChange} today={today} />
      <SleepDrivers effects={analysis.effects} />
      <TrainingDrivers effects={analysis.effects} />
      <NextDay effects={analysis.effects} />
      <SaunaDrivers effects={saunaEffects(analysis.effects)} days={rows.filter((r) => r.sauna).length} early={analysis.early} />
      <ScoreBySleep buckets={analysis.scoreBySleep} />
      <History rows={rows} today={today} />
      <Comparisons comparisons={analysis.comparisons} />

      <LevelSection
        title="Schlaf und Leistung"
        intro="Was an Tagen mit wenig oder viel Schlaf passiert. Schlaf = Stunden in der Nacht vor dem Tag."
        levels={analysis.bySleep}
        prefix="Schlaf"
        omit="sleep"
      />
      <LevelSection
        title="Energie und Leistung"
        intro="Was an Tagen mit Energie 1 (sehr wenig) bis 5 (sehr viel) passiert."
        levels={analysis.byEnergy}
        prefix="Energie"
        omit="energy"
      />
      <LevelSection
        title="Stimmung und Leistung"
        intro="Was an Tagen mit Stimmung 1 (sehr schlecht) bis 5 (sehr gut) passiert."
        levels={analysis.byMood}
        prefix="Stimmung"
        omit="mood"
      />

      <Correlations list={analysis.correlations} />
      <Weekdays levels={analysis.byWeekday} />
      <SkipReasons list={analysis.bySkipReason} />

      <p class="hint bf-footnote">
        Fehlt an einem Tag die Bewertung, zählen Schlaf und Energie aus einem Training dieses Tages, falls du sie dort eingetragen
        hast.
      </p>
    </main>
  );
}

type Analysis = {
  range: { days: number };
  rated: number;
  summary: ReturnType<typeof summarize>;
};

/* ---------- a) Überblick ---------- */

function Overview({ analysis }: { analysis: Analysis }) {
  return (
    <Section title="Überblick">
      <div class="stat-tiles bf-tiles">
        {analysis.summary.map((s) => {
          const diff = s.avg !== null && s.previousAvg !== null ? s.avg - s.previousAvg : null;
          const trend = diff === null ? null : trendOf(diff);
          return (
            <div class="stat-tile bf-tile" key={s.metric} data-metric={s.metric}>
              <span class="stat-label">Ø {METRIC_LABELS[s.metric]}</span>
              <span class="stat-value">{formatMetricValue(s.metric, s.avg)}</span>
              {diff === null ? (
                <span class="stat-note bf-delta">kein Vergleich</span>
              ) : (
                <span class={`stat-note bf-delta bf-delta-${trend}`} aria-label={`${formatDelta(diff)} zum Zeitraum davor`}>
                  {trend === 'up' && <Icon name="chevronUp" size={14} />}
                  {trend === 'down' && <Icon name="chevronDown" size={14} />}
                  {trend === 'flat' && <Icon name="minus" size={14} />}
                  {formatDelta(diff)}
                </span>
              )}
              <span class="stat-note">n = {s.n}</span>
            </div>
          );
        })}
      </div>
      <p class="bf-rated">
        <strong>{analysis.rated}</strong> von {analysis.range.days} {analysis.range.days === 1 ? 'Tag' : 'Tagen'} bewertet
        <span class="bf-muted"> · Pfeil = Veränderung zum gleich langen Zeitraum davor</span>
      </p>
    </Section>
  );
}

/* ---------- b) Erkenntnisse ---------- */


/* ---------- c) Verlauf ---------- */

function History({ rows, today }: { rows: readonly DayRow[]; today: DateKey }) {
  return (
    <Section title="Verlauf" footer="Tippe in ein Diagramm, um einen Tag anzusehen. Dort steht auch, ob und was du trainiert hast.">
      <Card class="pad bf-history">
        {METRICS.map((m) => {
          const points = metricPoints(rows, m, today);
          return (
            <div class="bf-chart" key={m}>
              <h3 class="bf-sub">
                {METRIC_LABELS[m]} <span class="bf-muted">· n = {points.length}</span>
              </h3>
              <LineChart
                points={points}
                ariaLabel={`Verlauf ${METRIC_LABELS[m]}`}
                formatTick={(v) => fmtTick.format(v)}
                minSpan={m === 'sleep' ? 2 : 1}
                height={160}
                emptyText="Keine Bewertungen in diesem Zeitraum."
              />
            </div>
          );
        })}
        <TrainingStrip rows={rows} />
      </Card>
    </Section>
  );
}

/** Eine Leiste mit einem Streifen je Tag: Trainingstage farbig. */
function TrainingStrip({ rows }: { rows: readonly DayRow[] }) {
  const trainedDays = rows.filter((r) => r.trained).length;
  if (rows.length === 0) return null;
  return (
    <div class="bf-strip-wrap">
      <h3 class="bf-sub">
        Trainingstage <span class="bf-muted">· {trainedDays} von {daysText(rows.length)}</span>
      </h3>
      <svg
        class="bf-strip"
        viewBox={`0 0 ${rows.length} 10`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Trainingstage: ${trainedDays} von ${rows.length} Tagen`}
      >
        {rows.map((r, i) => {
          if (!r.trained) return null;
          const cls = r.kraft && r.cardio ? 'bf-strip-both' : r.kraft ? 'bf-strip-kraft' : r.cardio ? 'bf-strip-cardio' : 'bf-strip-other';
          return <rect key={r.date} class={cls} x={i} y={0} width={1} height={10} />;
        })}
      </svg>
      <div class="bf-strip-dates">
        <span>{formatDayMonth(rows[0].date)}</span>
        <span>{formatDayMonth(rows[rows.length - 1].date)}</span>
      </div>
      <ul class="bf-legend">
        <li>
          <span class="bf-dot bf-strip-kraft" /> Kraft
        </li>
        <li>
          <span class="bf-dot bf-strip-cardio" /> Cardio
        </li>
        <li>
          <span class="bf-dot bf-strip-both" /> beides
        </li>
        <li>
          <span class="bf-dot bf-strip-other" /> Sonstiges
        </li>
      </ul>
    </div>
  );
}

/* ---------- d) Training und Befinden ---------- */

const COMPARE_BLOCKS: ReadonlyArray<{ key: keyof ComparisonSet; title: string; text: string }> = [
  {
    key: 'trainingVsRest',
    title: 'Am selben Tag',
    text: 'Tage mit Training gegen Tage ohne Training. Kranktage zählen nicht als „ohne Training“.',
  },
  {
    key: 'nextDay',
    title: 'Am Tag danach',
    text: 'Der Tag nach einem Training gegen den Tag nach einer Pause. Schlaf = die Nacht danach. Kranktage zählen nicht als Pause.',
  },
  {
    key: 'byKind',
    title: 'Nach Art des Trainings',
    text: 'Am selben Tag, getrennt nach Kraft und Cardio. Kranktage zählen nicht als „ohne Training“.',
  },
  { key: 'nextDayByKind', title: 'Am Tag nach Kraft oder Cardio', text: 'Der Tag danach, getrennt nach Art. Kranktage zählen nicht als Pause.' },
  { key: 'recordDays', title: 'Rekordtage', text: 'Krafttrainingstage mit neuem Rekord gegen solche ohne.' },
  { key: 'sickDays', title: 'Kranktage', text: 'Ganze Tage krank oder verletzt gegen gesunde Tage.' },
];

interface ComparisonSet {
  trainingVsRest: Comparison[];
  nextDay: Comparison[];
  byKind: Comparison[];
  nextDayByKind: Comparison[];
  recordDays: Comparison[];
  sickDays: Comparison[];
}

function Comparisons({ comparisons }: { comparisons: ComparisonSet }) {
  const [metric, setMetric] = useState<Metric>('energy');
  return (
    <Section title="Training und Befinden">
      <div class="bf-metric-switch">
        <Segmented label="Wert" value={metric} options={METRIC_OPTIONS} onChange={setMetric} />
      </div>
      <p class="bf-explain">
        Durchschnitt deines Werts für {METRIC_LABELS[metric]} in verschiedenen Gruppen von Tagen. Gruppen mit weniger als {MIN_N}{' '}
        Tagen sind blass – dort ist der Wert noch unsicher.
      </p>
      {COMPARE_BLOCKS.map((b) => {
        const c = comparisons[b.key].find((x) => x.metric === metric)!;
        return (
          <Card class="pad bf-compare" key={b.key}>
            <h3 class="bf-sub">{b.title}</h3>
            <p class="bf-muted bf-small">{b.text}</p>
            <CompareBars comparison={c} />
          </Card>
        );
      })}
    </Section>
  );
}

function CompareBars({ comparison }: { comparison: Comparison }) {
  const { metric, groups } = comparison;
  const max = metric === 'sleep' ? Math.max(10, ...groups.map((g) => g.avg ?? 0)) : 5;
  return (
    <ul class="bf-bars">
      {groups.map((g) => {
        const few = g.n < MIN_N;
        return (
          <li class={`bf-bar-row${few ? ' is-few' : ''}`} key={g.label}>
            <div class="bf-bar-head">
              <span class="bf-bar-label">{g.label}</span>
              <span class="bf-bar-value">
                {formatMetricValue(metric, g.avg)}
                <span class="bf-muted"> · n = {g.n}</span>
              </span>
            </div>
            <div class="bf-bar-track" aria-hidden="true">
              {g.avg !== null && <div class="bf-bar-fill" style={{ width: `${Math.min(100, (g.avg / max) * 100)}%` }} />}
            </div>
            {few && <span class="bf-few">zu wenig Daten</span>}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- e/f) Stufen ---------- */

function LevelSection(props: { title: string; intro: string; levels: readonly LevelRow[]; prefix: string; omit: Metric }) {
  return (
    <Section title={props.title}>
      <p class="bf-explain">{props.intro}</p>
      <div class="bf-levels">
        {props.levels.map((l) => (
          <LevelCard key={l.label} level={l} title={`${props.prefix} ${l.label}`} omit={props.omit} />
        ))}
      </div>
    </Section>
  );
}

function LevelCard({ level, title, omit }: { level: LevelRow; title: string; omit?: Metric }) {
  const few = level.n < MIN_N;
  const stats: Array<[string, string]> = [
    ['Training', formatPercent(level.trainingRate)],
    ['Übersprungen', formatPercent(level.skipRate)],
    ['Ø Volumen', formatKg(level.avgVolume)],
    ['Ø Sätze', formatAvg(level.avgSets)],
    ['Ø Pace', level.avgPace === null ? '–' : formatPace(level.avgPace)],
    ['Rekordquote', formatPercent(level.recordRate)],
  ];
  if (omit !== 'sleep') stats.push(['Ø Schlaf', formatMetricValue('sleep', level.avgSleep)]);
  if (omit !== 'mood') stats.push(['Ø Stimmung', formatAvg(level.avgMood)]);
  if (omit !== 'energy') stats.push(['Ø Energie', formatAvg(level.avgEnergy)]);
  return (
    <Card class={`pad bf-level${few ? ' is-few' : ''}`}>
      <div class="bf-level-head">
        <h3 class="bf-sub">{title}</h3>
        <span class="bf-level-n">{daysText(level.n)}</span>
      </div>
      {few && <p class="bf-few">zu wenig Daten (mind. {MIN_N} Tage)</p>}
      <dl class="bf-stats">
        {stats.map(([k, v]) => (
          <div class="bf-stat" key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/* ---------- g) Zusammenhänge ---------- */

function Correlations({ list }: { list: readonly Correlation[] }) {
  return (
    <Section title="Zusammenhänge">
      <Card class="pad bf-note">
        <p>
          Die Zahl <strong>r</strong> zeigt, wie stark zwei Dinge gemeinsam steigen oder fallen: von −1 (genau gegenläufig) über 0
          (kein Zusammenhang) bis +1 (genau gleichläufig). Ab etwa ±0,3 ist ein Zusammenhang merklich, ab ±0,5 stark.
        </p>
        <p class="bf-warn">Zusammenhang heißt nicht Ursache.</p>
      </Card>
      <ul class="bf-corr-list">
        {list.map((c) => (
          <CorrelationItem key={c.id} c={c} />
        ))}
      </ul>
    </Section>
  );
}

function CorrelationItem({ c }: { c: Correlation }) {
  if (c.r === null) {
    return (
      <li class="bf-corr is-few" data-id={c.id}>
        <div class="bf-corr-head">
          <strong class="bf-corr-title">{c.title}</strong>
          <span class="bf-muted bf-small">{c.basis}</span>
        </div>
        <p class="bf-few">zu wenig Daten ({daysText(c.n)})</p>
      </li>
    );
  }
  const bar = corrBar(c.r);
  const strength = strengthOf(c.r);
  return (
    <li class={`bf-corr bf-corr-${strength}`} data-id={c.id}>
      <div class="bf-corr-head">
        <strong class="bf-corr-title">{c.title}</strong>
        <span class="bf-muted bf-small">{c.basis}</span>
      </div>
      <div class="bf-corr-track" role="img" aria-label={`r = ${formatR(c.r)}`}>
        <span class="bf-corr-mid" />
        <span class={`bf-corr-fill${c.r < 0 ? ' is-neg' : ''}`} style={{ left: `${bar.left}%`, width: `${bar.width}%` }} />
      </div>
      <div class="bf-corr-scale" aria-hidden="true">
        <span>−1</span>
        <span>0</span>
        <span>+1</span>
      </div>
      <p class="bf-corr-meta">
        <span class="bf-corr-r">r = {formatR(c.r)}</span> · {strength === 'keiner' ? 'kein Zusammenhang' : `${STRENGTH_ADJ[strength]} Zusammenhang`} ·{' '}
        n = {c.n}
      </p>
      {strength !== 'keiner' && <p class="bf-corr-text">{c.r > 0 ? c.positive : c.negative}</p>}
    </li>
  );
}

/* ---------- h) Wochentage ---------- */

function Weekdays({ levels }: { levels: readonly LevelRow[] }) {
  return (
    <Section title="Wochentage" footer="Durchschnitt je Wochentag im Zeitraum. Training = Anteil der Tage mit Training.">
      <Card class="bf-table-card">
        <table class="bf-table">
          <thead>
            <tr>
              <th scope="col">Tag</th>
              <th scope="col">Schlaf</th>
              <th scope="col">Stimm.</th>
              <th scope="col">Energie</th>
              <th scope="col">Training</th>
            </tr>
          </thead>
          <tbody>
            {levels.map((l) => (
              <tr key={l.label} class={l.n < MIN_N ? 'is-few' : ''}>
                <th scope="row">
                  {l.label}
                  <span class="bf-table-n">n = {l.n}</span>
                </th>
                <td>{l.avgSleep === null ? '–' : `${formatOne(l.avgSleep)} h`}</td>
                <td>{formatAvg(l.avgMood)}</td>
                <td>{formatAvg(l.avgEnergy)}</td>
                <td>{formatPercent(l.trainingRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Section>
  );
}

/* ---------- i) Gründe fürs Überspringen ---------- */

function SkipReasons({ list }: { list: ReturnType<typeof bySkipReason> }) {
  return (
    <Section title="Gründe fürs Überspringen">
      {list.length === 0 ? (
        <p class="hint">In diesem Zeitraum hast du keine Einheit mit Grund übersprungen.</p>
      ) : (
        <>
          <p class="bf-explain">Dein Befinden an Tagen, an denen du eine Einheit mit diesem Grund übersprungen hast.</p>
          <Card class="list-card bf-reasons">
            {list.map(({ reason, row }) => (
              <div class={`bf-reason${row.n < MIN_N ? ' is-few' : ''}`} key={reason}>
                <div class="bf-level-head">
                  <strong>{skipReasonLabel(reason)}</strong>
                  <span class="bf-level-n">{daysText(row.n)}</span>
                </div>
                <dl class="bf-stats bf-stats-3">
                  <div class="bf-stat">
                    <dt>Ø Energie</dt>
                    <dd>{formatAvg(row.avgEnergy)}</dd>
                  </div>
                  <div class="bf-stat">
                    <dt>Ø Stimmung</dt>
                    <dd>{formatAvg(row.avgMood)}</dd>
                  </div>
                  <div class="bf-stat">
                    <dt>Ø Schlaf</dt>
                    <dd>{formatMetricValue('sleep', row.avgSleep)}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </Card>
        </>
      )}
    </Section>
  );
}
