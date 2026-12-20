import { useState } from 'preact/hooks';
import { deleteBodyWeight, loadBodyWeights, restoreBodyWeight, saveBodyWeight } from '../../db/bodyWeightRepo';
import { PERIODS, periodStart } from '../../domain/analysis';
import type { Period } from '../../domain/analysis';
import { changeOver, formatBodyKg, formatChange, parseBodyKg, weightsInPeriod } from '../../domain/bodyWeight';
import { formatDayMonth, keyToUtc } from '../../domain/dates';
import type { BodyWeight, DateKey } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { LineChart } from '../../ui/charts';
import { Button, Card, IconButton, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { showUndo } from '../../ui/toast';
import { AnalyseNav } from './AnalyseNav';

const LIST_LIMIT = 10;
const fmtTick = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** „17. Dez.“ bzw. „17. Dez. 2025“, wenn es nicht das aktuelle Jahr ist. */
function dayLabel(date: DateKey, today: DateKey): string {
  return date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(date) : `${formatDayMonth(date)} ${date.slice(0, 4)}`;
}

/** Körpergewicht eintragen (ein Wert pro Tag) und als Verlauf ansehen. */
export function Koerpergewicht() {
  const { data: weights } = useQuery('bodyWeights', loadBodyWeights);
  const today = useToday();
  const [period, setPeriod] = useState<Period>('3m');
  const [showAll, setShowAll] = useState(false);
  if (!weights) return <Loading />;

  const inPeriod = weightsInPeriod(weights, periodStart(period, today));
  const latest = weights[weights.length - 1];
  const change = changeOver(inPeriod);
  const newestFirst = [...weights].reverse();
  const visible = showAll ? newestFirst : newestFirst.slice(0, LIST_LIMIT);

  const remove = async (w: BodyWeight) => {
    try {
      await deleteBodyWeight(w.id);
      showUndo(`${formatBodyKg(w.kg)} vom ${dayLabel(w.date, today)} gelöscht`, () => restoreBodyWeight(w));
    } catch {
      // Fehler wird oben angezeigt.
    }
  };

  return (
    <main class="screen">
      <PageHeader title="Analyse" />
      <AnalyseNav active="gewicht" />

      <WeightForm weights={weights} today={today} />

      {weights.length === 0 ? (
        <p class="hint">Noch keine Werte. Trag oben dein Gewicht ein – am besten morgens, immer zur gleichen Zeit.</p>
      ) : (
        <>
          <div class="stat-tiles">
            <div class="stat-tile">
              <span class="stat-label">Aktuell</span>
              <span class="stat-value">{formatBodyKg(latest.kg)}</span>
              <span class="stat-note">{dayLabel(latest.date, today)}</span>
            </div>
            <div class="stat-tile">
              <span class="stat-label">Veränderung</span>
              <span class="stat-value">{change === null ? '–' : formatChange(change)}</span>
              <span class="stat-note">im Zeitraum</span>
            </div>
            <div class="stat-tile">
              <span class="stat-label">Einträge</span>
              <span class="stat-value">{inPeriod.length}</span>
              <span class="stat-note">im Zeitraum</span>
            </div>
          </div>

          <Section title="Verlauf">
            <Card class="pad an-chart-card">
              <Segmented label="Zeitraum" value={period} options={PERIODS} onChange={setPeriod} />
              <LineChart
                ariaLabel="Verlauf Körpergewicht"
                minSpan={2}
                points={inPeriod.map((w) => ({
                  x: keyToUtc(w.date),
                  y: w.kg,
                  label: `${formatDayMonth(w.date)} ${w.date.slice(0, 4)}`,
                  valueText: formatBodyKg(w.kg),
                }))}
                formatTick={(v) => fmtTick.format(v)}
                emptyText="Keine Werte in diesem Zeitraum"
              />
            </Card>
          </Section>

          <Section title="Einträge">
            <Card class="list-card">
              {visible.map((w) => (
                <div class="bw-row" key={w.id}>
                  <span class="bw-date">{dayLabel(w.date, today)}</span>
                  <span class="bw-kg">{formatBodyKg(w.kg)}</span>
                  <IconButton icon="trash" label={`Eintrag vom ${dayLabel(w.date, today)} löschen`} onClick={() => void remove(w)} />
                </div>
              ))}
            </Card>
            {!showAll && newestFirst.length > LIST_LIMIT && (
              <Button variant="plain" block onClick={() => setShowAll(true)}>
                Alle {newestFirst.length} Einträge zeigen
              </Button>
            )}
          </Section>
        </>
      )}
    </main>
  );
}

/** Eingabe: Gewicht und Tag. Ein vorhandener Wert desselben Tages wird ersetzt (mit „Rückgängig“). */
function WeightForm({ weights, today }: { weights: readonly BodyWeight[]; today: DateKey }) {
  const [text, setText] = useState('');
  const [date, setDate] = useState<DateKey>(today);
  const [busy, setBusy] = useState(false);
  const parsed = parseBodyKg(text);
  const invalid = parsed === undefined;
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
  const existing = weights.find((w) => w.date === date);

  const save = async (e: Event) => {
    e.preventDefault();
    if (typeof parsed !== 'number' || !dateValid) return;
    setBusy(true);
    const submitted = text;
    try {
      const { saved, previous } = await saveBodyWeight(date, parsed);
      // Nur leeren, wenn inzwischen nichts Neues eingetippt wurde.
      setText((current) => (current === submitted ? '' : current));
      showUndo(`${formatBodyKg(saved.kg)} gespeichert`, () => (previous ? restoreBodyWeight(previous) : deleteBodyWeight(saved.id)));
    } catch {
      // Fehler wird oben angezeigt.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card class="pad bw-form">
      <form onSubmit={save}>
        <div class="bw-fields">
          <label class="field first">
            <span class="field-label">Gewicht (kg)</span>
            <input
              type="text"
              inputMode="decimal"
              autocomplete="off"
              placeholder="z. B. 72,4"
              value={text}
              aria-invalid={invalid ? 'true' : undefined}
              onInput={(e) => setText(e.currentTarget.value)}
            />
          </label>
          <label class="field first">
            <span class="field-label">Tag</span>
            <input type="date" lang="de" value={date} max={today} onInput={(e) => setDate(e.currentTarget.value)} />
          </label>
        </div>
        {invalid && <p class="field-error">Bitte ein Gewicht zwischen 20 und 400 kg eingeben, z. B. 72,4.</p>}
        {!dateValid && <p class="field-error">Bitte einen Tag bis heute wählen.</p>}
        {existing && dateValid && (
          <p class="hint bw-replace">Ersetzt {formatBodyKg(existing.kg)} vom {formatDayMonth(existing.date)}</p>
        )}
        <Button type="submit" variant="primary" icon="check" block disabled={busy || typeof parsed !== 'number' || !dateValid}>
          Gewicht speichern
        </Button>
      </form>
    </Card>
  );
}
