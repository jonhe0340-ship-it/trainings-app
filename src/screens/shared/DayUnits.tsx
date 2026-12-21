import { useMemo, useState } from 'preact/hooks';
import { UnitMenuSheet } from './UnitMenuSheet';
import { clearEntry, markDone, restoreEntry } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { loadTemplates } from '../../db/templateRepo';
import { loadRuns } from '../../db/runRepo';
import { loadDayNotes } from '../../db/dayNoteRepo';
import { loadWorkouts } from '../../db/workoutRepo';
import { formatKm, formatPace, paceSecPerKm } from '../../domain/runs';
import { formatVolume } from '../../domain/templates';
import type { Run, Template, Workout } from '../../domain/types';
import { formatDuration, workoutDuration, workoutVolume } from '../../domain/workouts';
import { StartSheet } from '../training/StartSheet';
import { useQuery } from '../../hooks/useQuery';
import { href } from '../../router';
import { showUndo } from '../../ui/toast';
import { formatDayMonth, formatNumeric, formatTime, toDateKey } from '../../domain/dates';
import { makeEntryLookup, unitOutcome } from '../../domain/outcomes';
import type { Outcome } from '../../domain/outcomes';
import { dayResolver, isFreeDay } from './dayResolver';
import { skipReasonLabel } from '../../domain/types';
import type { DateKey, Entry, UnitType } from '../../domain/types';
import { ColorDot } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { DayPlanSheet } from './DayPlanSheet';
import { SkipSheet } from './SkipSheet';
import { SickDayBanner, SickDayButton } from './SickDayButton';

export interface PlannedUnit {
  unit: UnitType;
  entry: Entry | undefined;
  outcome: Outcome;
}

/** Geplante Einheiten eines Tages mit ihrem Zustand. Unbekannte Typ-IDs werden übersprungen. */
export function plannedUnitsFor(core: CoreData, date: DateKey, today: DateKey): PlannedUnit[] {
  const planned = dayResolver(core)(date);
  const lookup = makeEntryLookup(core.entries);
  const types = new Map(core.unitTypes.map((u) => [u.id, u]));
  return planned.flatMap((id) => {
    const unit = types.get(id);
    if (!unit) return [];
    const entry = lookup(date, id);
    return [{ unit, entry, outcome: unitOutcome(entry, date, today) }];
  });
}

function statusText(p: PlannedUnit, date: DateKey): string {
  const { entry, outcome } = p;
  if (entry) {
    const when =
      toDateKey(new Date(entry.at)) === date
        ? formatTime(entry.at)
        : `eingetragen ${formatDayMonth(toDateKey(new Date(entry.at)))}, ${formatTime(entry.at)}`;
    if (entry.status === 'done') return `Erledigt · ${when}`;
    return `Übersprungen: ${skipReasonLabel(entry.reason)}${entry.note ? ` · ${entry.note}` : ''}`;
  }
  if (outcome === 'future') return 'Geplant';
  if (outcome === 'open') return 'Offen';
  return 'Nicht eingetragen';
}

/**
 * Zeile unter einer Einheit: laufendes Training fortsetzen, gespeichertes Training ansehen,
 * heute ein Krafttraining starten – oder die Vorlagen dieser Einheit ansehen.
 */
function UnitActions({
  p,
  date,
  today,
  templates,
  workouts,
  runs,
  onStart,
}: {
  p: PlannedUnit;
  date: DateKey;
  today: DateKey;
  templates: readonly Template[];
  workouts: readonly Workout[];
  runs: readonly Run[];
  onStart: () => void;
}) {
  const running = workouts.find((w) => w.status === 'active' && w.date === date && w.unitTypeId === p.unit.id);
  const linked = p.entry?.workoutId ? workouts.find((w) => w.id === p.entry?.workoutId) : undefined;
  if (running) {
    return (
      <div class="unit-actions">
        <a class="unit-action is-primary" href={href('training/laufend')}>
          <Icon name="play" size={16} />
          <span>Training fortsetzen</span>
        </a>
      </div>
    );
  }
  if (linked) {
    return (
      <div class="unit-actions">
        <a class="unit-action" href={href(`training/verlauf/${linked.id}`)} aria-label={`${p.unit.name}: Training ansehen`}>
          <Icon name="training" size={16} />
          <span>Training ansehen</span>
          <span class="unit-action-meta">
            {formatDuration(workoutDuration(linked, Date.now()))} · {formatVolume(workoutVolume(linked))} kg
          </span>
        </a>
      </div>
    );
  }
  if (p.unit.kind === 'lauf') {
    const run = p.entry?.runId ? runs.find((r) => r.id === p.entry?.runId) : undefined;
    if (run) {
      return (
        <div class="unit-actions">
          <a class="unit-action" href={href(`training/lauf/${run.id}`)} aria-label={`${p.unit.name}: Lauf ansehen`}>
            <Icon name="timer" size={16} />
            <span>Lauf ansehen</span>
            <span class="unit-action-meta">
              {formatKm(run.distanceKm)} · {formatPace(paceSecPerKm(run))}
            </span>
          </a>
        </div>
      );
    }
    // Auch für vergangene Tage: Lauf nachtragen.
    if (date <= today && p.entry?.status !== 'skipped') {
      return (
        <div class="unit-actions">
          <a
            class="unit-action is-primary"
            href={href(`training/lauf-neu/${date}/${p.unit.id}`)}
            aria-label={`${p.unit.name}: Lauf eintragen`}
          >
            <Icon name="plus" size={16} />
            <span>Lauf eintragen</span>
          </a>
        </div>
      );
    }
  }
  if (p.unit.kind === 'kraft' && date === today && p.entry?.status !== 'skipped') {
    return (
      <div class="unit-actions">
        <button type="button" class="unit-action is-primary" aria-label={`${p.unit.name}: Training starten`} onClick={onStart}>
          <Icon name="play" size={16} />
          <span>Training starten</span>
        </button>
      </div>
    );
  }
  if (templates.length === 0) return null;
  return (
    <div class="unit-actions">
      {templates.map((t) => (
        <a
          class="tpl-link"
          key={t.id}
          href={href(`training/vorlage/${t.id}`)}
          aria-label={`Übungen von ${t.name.trim() || 'ohne Namen'} ansehen`}
        >
          <Icon name="note" size={15} />
          <span>{t.name.trim() || 'Ohne Namen'}</span>
        </a>
      ))}
    </div>
  );
}

function UnitRow({
  p,
  date,
  today,
  templates,
  workouts,
  runs,
  onSkip,
  onStart,
}: {
  p: PlannedUnit;
  date: DateKey;
  today: DateKey;
  templates: readonly Template[];
  workouts: readonly Workout[];
  runs: readonly Run[];
  /** Fehlt ohne Wochenplan: dort gibt es nichts zu überspringen. */
  onSkip?: () => void;
  onStart: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const future = p.outcome === 'future';
  // Kraft: kein Abhak-Kreis (zu leicht aus Versehen getroffen) – erledigt durch „Training starten“ und Beenden;
  // Löschen, Neu anfangen und Überspringen im ⋯-Menü.
  const kraft = p.unit.kind === 'kraft';
  const linked = p.entry?.workoutId ? workouts.find((w) => w.id === p.entry?.workoutId) : undefined;
  const done = p.entry?.status === 'done';
  const skipped = p.entry?.status === 'skipped';
  // Menü nur, wenn es etwas anzubieten hat
  const hasMenu = done || onSkip !== undefined || (!p.entry && date < today);

  const toggle = async () => {
    setBusy(true);
    const previous = p.entry;
    const name = p.unit.name;
    try {
      if (done) {
        await clearEntry(date, p.unit.id);
        // Die ursprüngliche Uhrzeit ginge sonst verloren – daher „Rückgängig“.
        showUndo(`${name}: Abhaken zurückgenommen`, () => restoreEntry(date, p.unit.id, previous));
      } else {
        await markDone(date, p.unit.id);
        if (previous) showUndo(`${name} abgehakt`, () => restoreEntry(date, p.unit.id, previous));
      }
    } catch {
      // Fehler wird oben angezeigt.
    } finally {
      setBusy(false);
    }
  };

  const state = done ? 'done' : skipped ? 'skipped' : p.outcome === 'missed' ? 'missed' : 'open';

  return (
    <li class={`unit-row state-${state}`} data-unit={p.unit.id} style={{ '--unit': p.unit.color }}>
      {/* Kraft: kein Kreis – Stand steht im Text, alles Weitere im ⋯-Menü */}
      {kraft ? null : (
        <button
          type="button"
          class={`check check-${state}`}
          aria-pressed={done}
          aria-label={done ? `${p.unit.name}: Abhaken zurücknehmen` : `${p.unit.name} abhaken`}
          disabled={future || busy}
          onClick={toggle}
        >
          {done && <Icon name="check" size={22} />}
          {skipped && <Icon name="skip" size={20} />}
        </button>
      )}
      <div class="unit-main">
        <div class="unit-name">
          <ColorDot color={p.unit.color} />
          <span>{p.unit.name}</span>
        </div>
        <div class="unit-status">{statusText(p, date)}</div>
        <UnitActions p={p} date={date} today={today} templates={templates} workouts={workouts} runs={runs} onStart={onStart} />
      </div>
      {kraft
        ? hasMenu && (
            <button
              type="button"
              class="icon-btn"
              aria-label={`${p.unit.name}: Optionen`}
              title="Optionen"
              disabled={future}
              onClick={() => setMenu(true)}
            >
              <Icon name="more" />
            </button>
          )
        : onSkip && (
            <button
              type="button"
              class="icon-btn"
              aria-label={skipped ? `${p.unit.name}: Überspringen bearbeiten` : `${p.unit.name} überspringen`}
              title="Überspringen"
              disabled={future || busy}
              onClick={onSkip}
            >
              <Icon name="skip" />
            </button>
          )}
      {menu && (
        <UnitMenuSheet
          unit={p.unit}
          date={date}
          today={today}
          entry={p.entry}
          workout={linked}
          onSkip={onSkip}
          onStart={onStart}
          onClose={() => setMenu(false)}
        />
      )}
    </li>
  );
}

/** Liste der Einheiten eines Tages mit Abhaken, Überspringen und „Plan ändern“. */
export function DayUnits({ core, date, today }: { core: CoreData; date: DateKey; today: DateKey }) {
  const units = useMemo(() => plannedUnitsFor(core, date, today), [core, date, today]);
  const { data: templates } = useQuery('templates', loadTemplates);
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: runs } = useQuery('runs', loadRuns);
  const [skipFor, setSkipFor] = useState<string | null>(null);
  const [startFor, setStartFor] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const skipUnit = units.find((u) => u.unit.id === skipFor);
  const startUnit = units.find((u) => u.unit.id === startFor);
  const free = isFreeDay(core, date);
  // Vor „Zählung beginnt am“ (Mehr › Streaks): kein Plan, nichts auszuwerten, nichts zu ändern
  const beforeStart = date < core.settings.streakStart;
  const changed = !free && core.overrides.some((o) => o.date === date && !o.free);
  const { data: notes } = useQuery('dayNotes', loadDayNotes);
  const canSick = date <= today && notes !== undefined;
  const sick = canSick ? notes.find((n) => n.date === date)?.sick : undefined;
  // Mit Plan: noch nicht eingetragene Einheiten werden beim Markieren übersprungen.
  const openUnitIds = free ? [] : units.filter((u) => !u.entry).map((u) => u.unit.id);
  const autoSkippedIds = units.filter((u) => u.entry?.sickDay).map((u) => u.unit.id);
  const trained = core.entries.some((e) => e.date === date && e.status === 'done');

  return (
    <>
      {sick && <SickDayBanner date={date} today={today} reason={sick} trained={trained} autoSkippedIds={autoSkippedIds} />}
      {units.length === 0 && sick ? null : units.length === 0 ? (
        <div class="rest-day">
          <span class="rest-icon">
            <Icon name="rest" size={26} />
          </span>
          <div>
            {beforeStart ? (
              <>
                <strong>Vor Beginn der Zählung</strong>
                <p>Ausgewertet wird ab {formatNumeric(core.settings.streakStart)} (Mehr › Streaks).</p>
              </>
            ) : (
              <>
                <strong>{free ? 'Noch nichts eingetragen' : 'Ruhetag'}</strong>
                <p>{free ? 'Füge hinzu, was du trainiert hast oder trainieren willst.' : 'An diesem Tag ist nichts geplant.'}</p>
              </>
            )}
          </div>
        </div>
      ) : (
        <ul class="unit-list">
          {units.map((p) => (
            <UnitRow
              key={p.unit.id}
              p={p}
              date={date}
              today={today}
              templates={(templates ?? []).filter((t) => t.unitTypeId === p.unit.id)}
              workouts={workouts ?? []}
              runs={runs ?? []}
              onSkip={
                // Ohne Plan gibt es nichts zu überspringen – vorhandene Einträge bleiben bearbeitbar.
                !free || (p.entry?.status === 'skipped' && !p.entry.sickDay) ? () => setSkipFor(p.unit.id) : undefined
              }
              onStart={() => setStartFor(p.unit.id)}
            />
          ))}
        </ul>
      )}
      {date > today && units.length > 0 && <p class="hint">Zukünftige Tage können erst an dem Tag abgehakt werden.</p>}
      {!beforeStart && (
        <div class="day-footer">
          <span class="day-note">{changed ? 'Nur für diesen Tag geändert' : ''}</span>
          <div class="sk-footer-actions">
            {canSick && !sick && <SickDayButton date={date} today={today} openUnitIds={openUnitIds} />}
            <button type="button" class="btn btn-plain day-edit" onClick={() => setEditing(true)}>
              <Icon name={free ? 'plus' : 'pencil'} size={18} />
              <span>{free ? 'Einheit hinzufügen' : 'Plan ändern'}</span>
            </button>
          </div>
        </div>
      )}
      {skipUnit && <SkipSheet date={date} unit={skipUnit.unit} entry={skipUnit.entry} onClose={() => setSkipFor(null)} />}
      {startUnit && (
        <StartSheet
          unit={startUnit.unit}
          date={date}
          templates={templates ?? []}
          workouts={workouts ?? []}
          onClose={() => setStartFor(null)}
        />
      )}
      {editing && <DayPlanSheet core={core} date={date} today={today} onClose={() => setEditing(false)} />}
    </>
  );
}
