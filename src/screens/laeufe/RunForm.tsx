import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { addRun, loadRuns, RunAlreadyExists } from '../../db/runRepo';
import { formatLong, isDateKey } from '../../domain/dates';
import { brokenRunRecords } from '../../domain/records';
import { describeRun, formatKm } from '../../domain/runs';
import type { Run, UnitType } from '../../domain/types';
import { formatClock } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { href, navigate } from '../../router';
import { showToast } from '../../ui/toast';
import { Button, Card, Loading, PageHeader, Section } from '../../ui/components';
import { checkRunTexts, EMPTY_TEXTS, RunFields } from './RunFields';
import type { RunTexts } from './RunFields';

function Message({ title, back, children }: { title: string; back: { path: string; label: string }; children: ComponentChildren }) {
  return (
    <main class="screen">
      <PageHeader title={title} back={back} />
      {children}
    </main>
  );
}

/** Rekord-Hinweis zum neuen Lauf (schnellste 5 km, längster Lauf) oder `null`. */
function runRecordText(run: Run, runs: readonly Run[]): string | null {
  const broken = brokenRunRecords(run, runs);
  if (broken.length === 0) return null;
  const texts = broken.map((b) => (b === 'longest' ? `längster Lauf (${formatKm(run.distanceKm)})` : 'schnellste 5 km'));
  return `Neuer Rekord! ${texts.join(' und ')}`;
}

/** Zur Seite wechseln und danach den Hinweis zeigen – ein Seitenwechsel blendet Hinweise sonst aus. */
function navigateWithToast(route: string, text: string | null) {
  if (text) window.addEventListener('hashchange', () => setTimeout(() => showToast(text)), { once: true });
  navigate(route);
}

function Form({ unit, date, back, subtitle }: { unit: UnitType; date: string; back: { path: string; label: string }; subtitle: string }) {
  const [texts, setTexts] = useState<RunTexts>(EMPTY_TEXTS);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Run | null>(null);
  const withIntervals = unit.runKind === 'intervall';
  const check = checkRunTexts(texts, withIntervals);

  const save = async (e: Event) => {
    e.preventDefault();
    if (!check.input || busy) return;
    setBusy(true);
    try {
      const run = await addRun({ date, unitTypeId: unit.id, kind: unit.runKind ?? 'short', input: check.input });
      navigateWithToast(`training/lauf/${run.id}`, runRecordText(run, await loadRuns().catch(() => [])));
    } catch (err) {
      // Fehler zeigt die Datenbankschicht oben an. Gibt es den Lauf schon, Hinweis mit Link zeigen.
      if (err instanceof RunAlreadyExists) {
        const other = (await loadRuns().catch(() => [])).find((r) => r.date === date && r.unitTypeId === unit.id);
        if (other) {
          setFound(other);
          return;
        }
      }
      setBusy(false);
    }
  };

  if (found) return <Existing run={found} unit={unit} back={back} subtitle={subtitle} />;

  return (
    <main class="screen">
      <PageHeader title={`${unit.name} eintragen`} subtitle={subtitle} back={back} />
      <form onSubmit={save} noValidate>
        <Card class="pad">
          <RunFields texts={texts} check={check} withIntervals={withIntervals} onChange={setTexts} />
        </Card>
        <div class="run-submit">
          <Button type="submit" variant="primary" icon="check" block disabled={!check.input || busy}>
            Lauf speichern
          </Button>
          <p class="section-footer">Die Einheit wird dabei automatisch abgehakt.</p>
        </div>
      </form>
    </main>
  );
}

function Existing({ run, unit, back, subtitle }: { run: Run; unit: UnitType; back: { path: string; label: string }; subtitle: string }) {
  return (
    <main class="screen">
      <PageHeader title={`${unit.name} eintragen`} subtitle={subtitle} back={back} />
      <Section>
        <Card class="pad run-exists">
          <p>Für diese Einheit ist an diesem Tag schon ein Lauf eingetragen:</p>
          <p class="run-exists-meta">{describeRun(run, formatClock)}</p>
        </Card>
      </Section>
      <a class="btn btn-secondary btn-block" href={href(`training/lauf/${run.id}`)}>
        <span>Vorhandenen Lauf ansehen</span>
      </a>
    </main>
  );
}

/** Neuen Lauf für eine Lauf-Einheit an einem Tag eintragen (auch nachträglich). */
export function RunForm({ date, unitTypeId }: { date: string; unitTypeId: string }) {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);
  const { data: runs } = useQuery('runs', loadRuns);
  const back = date === today ? { path: 'heute', label: 'Heute' } : { path: `tag/${date}`, label: 'Tag' };

  if (!isDateKey(date)) {
    return (
      <Message title="Lauf eintragen" back={{ path: 'heute', label: 'Heute' }}>
        <p class="hint">Diesen Tag gibt es nicht.</p>
      </Message>
    );
  }
  if (!core || !runs) return <Loading />;

  const unit = core.unitTypes.find((u) => u.id === unitTypeId);
  if (!unit || unit.kind !== 'lauf') {
    return (
      <Message title="Lauf eintragen" back={back}>
        <p class="hint">
          {unit
            ? `„${unit.name}“ ist keine Cardio-Einheit. Läufe kannst du nur bei Cardio-Einheiten eintragen.`
            : 'Diese Einheit gibt es nicht mehr. Wähle den Tag und eine Cardio-Einheit aus.'}
        </p>
      </Message>
    );
  }
  const subtitle = formatLong(date, today);
  if (date > today) {
    return (
      <Message title={`${unit.name} eintragen`} back={back}>
        <p class="hint">Läufe kannst du erst an dem Tag eintragen.</p>
      </Message>
    );
  }

  const entry = core.entries.find((e) => e.date === date && e.unitTypeId === unit.id);
  const existing =
    (entry?.runId ? runs.find((r) => r.id === entry.runId) : undefined) ??
    runs.find((r) => r.date === date && r.unitTypeId === unit.id);
  if (existing) return <Existing run={existing} unit={unit} back={back} subtitle={subtitle} />;

  return <Form key={`${date}-${unit.id}`} unit={unit} date={date} back={back} subtitle={subtitle} />;
}
