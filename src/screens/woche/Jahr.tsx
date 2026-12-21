import { useMemo } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { formatMonth } from '../../domain/calendar';
import { formatLong } from '../../domain/dates';
import { doneByDay, heatLevel, parseYear, yearMonths, yearSummary } from '../../domain/heatmap';
import { useQuery } from '../../hooks/useQuery';
import { useSwipe } from '../../hooks/useSwipe';
import { useToday } from '../../hooks/useToday';
import { href, navigate } from '../../router';
import { Card, Loading, PageHeader } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { WocheNav } from './WocheNav';

const yearPath = (year: number) => `woche/jahr/${year}`;
const MONTH_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

function unitsText(n: number): string {
  return n === 1 ? '1 Einheit' : `${n} Einheiten`;
}

/** Jahres-Heatmap: 12 Monate, jeder Tag ein Kästchen; je mehr erledigte Einheiten, desto dunkler. */
export function Jahr({ year: param }: { year?: string }) {
  const today = useToday();
  const year = parseYear(param, today);
  const currentYear = Number(today.slice(0, 4));
  const { data: core } = useQuery('core', loadCore);
  const counts = useMemo(() => doneByDay(core?.entries ?? []), [core]);
  const months = useMemo(() => yearMonths(year), [year]);
  const summary = useMemo(() => yearSummary(year, counts), [year, counts]);
  const swipe = useSwipe((dir) => navigate(yearPath(year + (dir === 'left' ? 1 : -1))));

  return (
    <main class="screen swipe-area hm-screen" {...swipe}>
      <PageHeader
        title={String(year)}
        subtitle={year === currentYear ? 'Laufendes Jahr' : undefined}
        actions={
          <>
            <a class="icon-btn" href={href(yearPath(year - 1))} aria-label="Vorheriges Jahr">
              <Icon name="chevronLeft" />
            </a>
            <a class="icon-btn" href={href(yearPath(year + 1))} aria-label="Nächstes Jahr">
              <Icon name="chevronRight" />
            </a>
          </>
        }
      />
      <WocheNav active="jahr" />
      {year !== currentYear && (
        <a class="text-link" href={href('woche/jahr')}>
          Zum aktuellen Jahr
        </a>
      )}
      {!core ? (
        <Loading />
      ) : (
        <>
          <Card class="pad hm-summary">
            <p class="hm-summary-main">
              <strong>{summary.trainingDays}</strong> {summary.trainingDays === 1 ? 'Trainingstag' : 'Trainingstage'} ·{' '}
              <strong>{unitsText(summary.units)}</strong>
            </p>
            {summary.bestMonth && (
              <p class="hm-summary-sub">
                Aktivster Monat: {formatMonth(summary.bestMonth).split(' ')[0]} ({summary.bestMonthDays} {summary.bestMonthDays === 1 ? 'Tag' : 'Tage'})
              </p>
            )}
          </Card>
          <div class="hm-grid">
            {months.map(({ month, weeks }) => (
              <a class="hm-month" key={month} href={href(`woche/monat/${month}`)} aria-label={`${formatMonth(month)} öffnen`}>
                <span class="hm-month-name">{MONTH_SHORT[Number(month.slice(5, 7)) - 1]}</span>
                <span class="hm-days" aria-hidden="true">
                  {weeks.flat().map((cell) => {
                    if (!cell.inMonth) return <span key={cell.date} class="hm-day hm-out" />;
                    const n = counts.get(cell.date) ?? 0;
                    const future = cell.date > today;
                    return (
                      <span
                        key={cell.date}
                        class={`hm-day hm-l${heatLevel(n)}${future ? ' hm-future' : ''}${cell.date === today ? ' hm-today' : ''}`}
                        title={`${formatLong(cell.date, today)}: ${n > 0 ? unitsText(n) : 'kein Training'}`}
                      />
                    );
                  })}
                </span>
              </a>
            ))}
          </div>
          <div class="hm-legend" aria-hidden="true">
            <span>weniger</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} class={`hm-day hm-l${l}`} />
            ))}
            <span>mehr</span>
          </div>
          <p class="hint hm-hint">Je dunkler, desto mehr Einheiten an dem Tag. Monat antippen öffnet den Kalender.</p>
        </>
      )}
    </main>
  );
}
