import { useState } from 'preact/hooks';
import { loadRuns } from '../../db/runRepo';
import { PERIODS, periodStart } from '../../domain/analysis';
import type { Period } from '../../domain/analysis';
import { formatDayMonth, formatWeekRange, keyToUtc } from '../../domain/dates';
import {
  formatKm,
  formatKmShort,
  formatPace,
  paceSecPerKm,
  RUN_KIND_LABELS,
  runsInPeriod,
  runTotals,
  weeklyKm,
} from '../../domain/runs';
import type { DateKey, Run, RunKind } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { BarChart, LineChart } from '../../ui/charts';
import type { Bar, LinePoint } from '../../ui/charts';
import { Card, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { AnalyseNav } from './AnalyseNav';

type KindFilter = 'alle' | RunKind;

const KIND_OPTIONS: ReadonlyArray<{ value: KindFilter; label: string }> = [
  { value: 'alle', label: 'Alle Arten' },
  { value: 'intervall', label: RUN_KIND_LABELS.intervall },
  { value: 'short', label: RUN_KIND_LABELS.short },
  { value: 'long', label: RUN_KIND_LABELS.long },
];

const WEEKS = 12;
/** Mehrere Läufe am selben Tag liegen leicht versetzt nebeneinander. */
const SAME_DAY_OFFSET_MS = 2 * 3600_000;

const fmtTick = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** 329 → „5:29“ */
function paceTick(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** „19. Dez.“, aus anderen Jahren „19. Dez. 2025“. */
function dayLabel(date: DateKey, today: DateKey): string {
  return date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(date) : `${formatDayMonth(date)} ${date.slice(0, 4)}`;
}

/** „14.12.“ */
function shortDate(date: DateKey): string {
  return `${Number(date.slice(8))}.${Number(date.slice(5, 7))}.`;
}

function weekBars(runs: readonly Run[], today: DateKey): Bar[] {
  return weeklyKm(runs, today, WEEKS).map((w) => ({
    key: w.monday,
    label: shortDate(w.monday),
    title: `Woche ${formatWeekRange(w.monday)}`,
    value: w.km,
    valueText: w.runs > 0 ? `${formatKmShort(w.km)} · ${w.runs} ${w.runs === 1 ? 'Lauf' : 'Läufe'}` : formatKmShort(w.km),
  }));
}

/** Läufe (älteste zuerst) als Punkte für den Pace-Verlauf. */
function pacePoints(runs: readonly Run[], today: DateKey): LinePoint[] {
  const perDay = new Map<DateKey, number>();
  return runs.map((r) => {
    const n = perDay.get(r.date) ?? 0;
    perDay.set(r.date, n + 1);
    const pace = paceSecPerKm(r);
    return {
      x: keyToUtc(r.date) + n * SAME_DAY_OFFSET_MS,
      y: pace,
      // Laufart in der Anzeige oben, nicht an der Achse (dort wäre sie abgeschnitten)
      label: dayLabel(r.date, today),
      valueText: `${formatPace(pace)} · ${formatKm(r.distanceKm)} · ${RUN_KIND_LABELS[r.kind]}`,
    };
  });
}

function Bests({ runs, today }: { runs: readonly Run[]; today: DateKey }) {
  // Bei Gleichstand zählt der frühere Lauf (wer zuerst da war).
  let fastest = runs[0];
  let longest = runs[0];
  for (const r of runs) {
    if (paceSecPerKm(r) < paceSecPerKm(fastest)) fastest = r;
    if (r.distanceKm > longest.distanceKm) longest = r;
  }
  return (
    <Section title="Bestwerte">
      <Card class="list-card">
        <div class="record-row run-best">
          <span class="record-icon">
            <Icon name="trophy" size={20} />
          </span>
          <span class="record-text">
            <strong>Schnellste Pace</strong>
            <span>
              {formatPace(paceSecPerKm(fastest))} · {formatKm(fastest.distanceKm)} · {dayLabel(fastest.date, today)}
            </span>
          </span>
        </div>
        <div class="record-row run-best">
          <span class="record-icon">
            <Icon name="trophy" size={20} />
          </span>
          <span class="record-text">
            <strong>Längster Lauf</strong>
            <span>
              {formatKm(longest.distanceKm)} · {formatPace(paceSecPerKm(longest))} · {dayLabel(longest.date, today)}
            </span>
          </span>
        </div>
      </Card>
    </Section>
  );
}

/** Analyse der Läufe: Kennzahlen, Wochenkilometer, Pace-Verlauf, Bestwerte. */
export function Laeufe() {
  const today = useToday();
  const { data: runs } = useQuery('runs', loadRuns);
  const [period, setPeriod] = useState<Period>('3m');
  const [kind, setKind] = useState<KindFilter>('alle');

  if (!runs) return <Loading />;

  const header = (
    <>
      <PageHeader title="Analyse" />
      <AnalyseNav active="laeufe" />
    </>
  );

  if (runs.length === 0) {
    return (
      <main class="screen">
        {header}
        <p class="hint">Noch keine Läufe. Trag einen Lauf unter „Heute“ an einer Cardio-Einheit ein.</p>
      </main>
    );
  }

  const kindFilter = kind === 'alle' ? undefined : kind;
  const inPeriod = runsInPeriod(runs, periodStart(period, today), kindFilter);
  const totals = runTotals(inPeriod);
  const bars = weekBars(runsInPeriod(runs, null, kindFilter), today);

  return (
    <main class="screen">
      {header}
      <div class="run-filters">
        <Segmented label="Zeitraum" value={period} options={PERIODS} onChange={setPeriod} />
        <Segmented label="Laufart" value={kind} options={KIND_OPTIONS} onChange={setKind} />
      </div>

      <div class="stat-tiles">
        <div class="stat-tile">
          <span class="stat-label">Läufe</span>
          <span class="stat-value">{totals.count}</span>
        </div>
        <div class="stat-tile">
          <span class="stat-label">Kilometer</span>
          <span class="stat-value">{formatKmShort(totals.km)}</span>
        </div>
        <div class="stat-tile">
          <span class="stat-label">Ø Pace</span>
          <span class="stat-value">{totals.avgPace === null ? '–' : formatPace(totals.avgPace)}</span>
        </div>
      </div>

      {/* Der Zeitraum steht im Titel, weil das Diagramm dem Zeitraum-Filter oben nicht folgt. */}
      <Section title={`Wochenkilometer · letzte ${WEEKS} Wochen`}>
        <Card class="pad">
          <BarChart bars={bars} ariaLabel="Wochenkilometer der letzten 12 Wochen" formatTick={(v) => fmtTick.format(v)} />
        </Card>
      </Section>

      <Section title="Pace-Verlauf" footer="Weiter oben = schneller.">
        <Card class="pad">
          <LineChart
            points={pacePoints(inPeriod, today)}
            ariaLabel="Pace-Verlauf"
            formatTick={paceTick}
            invert
            minSpan={30}
            emptyText="Keine Läufe in diesem Zeitraum."
          />
        </Card>
      </Section>

      {inPeriod.length > 0 && <Bests runs={inPeriod} today={today} />}
    </main>
  );
}
