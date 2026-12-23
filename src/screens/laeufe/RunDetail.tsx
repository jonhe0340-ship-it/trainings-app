import { useState } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { deleteRun, loadRuns, updateRun } from '../../db/runRepo';
import { formatDayMonth, formatLong } from '../../domain/dates';
import { formatIntervals, formatKm, formatPace, paceSecPerKm, RUN_KIND_LABELS } from '../../domain/runs';
import type { Run } from '../../domain/types';
import { formatClock } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { href, navigate, useBackTarget } from '../../router';
import { Button, Card, Loading, PageHeader, Section } from '../../ui/components';
import { ConfirmSheet } from '../../ui/ConfirmSheet';
import { Icon } from '../../ui/icons';
import { checkRunTexts, RunFields, textsFromRun } from './RunFields';
import type { RunTexts } from './RunFields';


function Editor({ run, onDone }: { run: Run; onDone: () => void }) {
  const [texts, setTexts] = useState<RunTexts>(() => textsFromRun(run));
  const [busy, setBusy] = useState(false);
  const withIntervals = run.kind === 'intervall' || run.intervals !== undefined;
  const check = checkRunTexts(texts, withIntervals);

  const save = async (e: Event) => {
    e.preventDefault();
    if (!check.input || busy) return;
    setBusy(true);
    try {
      await updateRun(run.id, check.input);
      onDone();
    } catch {
      setBusy(false); // Fehler wird oben angezeigt.
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <Section title="Lauf bearbeiten">
        <Card class="pad">
          <RunFields texts={texts} check={check} withIntervals={withIntervals} onChange={setTexts} />
        </Card>
      </Section>
      <div class="run-edit-actions">
        <Button type="submit" variant="primary" icon="check" block disabled={!check.input || busy}>
          Speichern
        </Button>
        <Button block disabled={busy} onClick={onDone}>
          Abbrechen
        </Button>
      </div>
    </form>
  );
}

function Detail({ run, unitName }: { run: Run; unitName: string }) {
  const today = useToday();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const back = useBackTarget();

  const remove = async () => {
    await deleteRun(run.id);
    navigate(back.path);
  };

  return (
    <main class="screen">
      <PageHeader
        title={unitName}
        subtitle={formatLong(run.date, today)}
        back={back}
        actions={
          !editing && (
            <Button variant="plain" icon="pencil" onClick={() => setEditing(true)}>
              Bearbeiten
            </Button>
          )
        }
      />

      {editing ? (
        <Editor run={run} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div class="stat-tiles">
            <div class="stat-tile">
              <span class="stat-label">Distanz</span>
              <span class="stat-value">{formatKm(run.distanceKm)}</span>
            </div>
            <div class="stat-tile">
              <span class="stat-label">Zeit</span>
              <span class="stat-value">{formatClock(run.durationSec)}</span>
            </div>
            <div class="stat-tile">
              <span class="stat-label">Pace</span>
              <span class="stat-value">{formatPace(paceSecPerKm(run))}</span>
            </div>
          </div>
          {run.intervals && (
            <p class="run-intervals">
              <Icon name="timer" size={18} />
              <span>
                <span class="visually-hidden">Intervalle: </span>
                {formatIntervals(run.intervals)}
              </span>
            </p>
          )}
          {run.note && (
            <Section title="Notiz">
              <Card class="pad">
                <p class="run-note">{run.note}</p>
              </Card>
            </Section>
          )}
          <Section>
            <div class="stack">
              <a class="btn btn-secondary btn-block" href={href(`tag/${run.date}`)}>
                <Icon name="woche" size={20} />
                <span>Zum Tag ({formatDayMonth(run.date)})</span>
              </a>
              <Button variant="danger" icon="trash" block onClick={() => setConfirmDelete(true)}>
                Lauf löschen
              </Button>
            </div>
          </Section>
        </>
      )}

      {confirmDelete && (
        <ConfirmSheet title="Lauf löschen?" confirmLabel="Löschen" onConfirm={remove} onClose={() => setConfirmDelete(false)}>
          Der Lauf vom {formatDayMonth(run.date)} wird gelöscht. Die Einheit bleibt abgehakt; das kannst du im Tag ändern. Das
          Löschen lässt sich nicht rückgängig machen.
        </ConfirmSheet>
      )}
    </main>
  );
}

/** Ein gespeicherter Lauf: Werte ansehen, bearbeiten, löschen. */
export function RunDetail({ id }: { id: string }) {
  const back = useBackTarget();
  const runs = useQuery('runs', loadRuns);
  const { data: core } = useQuery('core', loadCore);
  const found = runs.data?.find((r) => r.id === id);

  if (!core || !runs.data || (!found && runs.loading)) return <Loading />;
  if (!found) {
    return (
      <main class="screen">
        <PageHeader title="Lauf" back={back} />
        <p class="hint">Diesen Lauf gibt es nicht mehr.</p>
        <a class="text-link" href={href('training/verlauf')}>
          Zum Verlauf
        </a>
      </main>
    );
  }
  const unit = core.unitTypes.find((u) => u.id === found.unitTypeId);
  return <Detail key={id} run={found} unitName={unit?.name ?? RUN_KIND_LABELS[found.kind]} />;
}
