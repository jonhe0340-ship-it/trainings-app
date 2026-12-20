import { useMemo, useState } from 'preact/hooks';
import { clearEntry, markDone } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { formatDayMonth, formatTime, toDateKey } from '../../domain/dates';
import { makeEntryLookup, unitOutcome } from '../../domain/outcomes';
import type { Outcome } from '../../domain/outcomes';
import { makePlanResolver } from '../../domain/plan';
import { skipReasonLabel } from '../../domain/types';
import type { DateKey, Entry, UnitType } from '../../domain/types';
import { ColorDot } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { DayPlanSheet } from './DayPlanSheet';
import { SkipSheet } from './SkipSheet';

export interface PlannedUnit {
  unit: UnitType;
  entry: Entry | undefined;
  outcome: Outcome;
}

/** Geplante Einheiten eines Tages mit ihrem Zustand. Unbekannte Typ-IDs werden übersprungen. */
export function plannedUnitsFor(core: CoreData, date: DateKey, today: DateKey): PlannedUnit[] {
  const planned = makePlanResolver(core.planVersions, core.overrides)(date);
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

function UnitRow({ p, date, onSkip }: { p: PlannedUnit; date: DateKey; onSkip: () => void }) {
  const [busy, setBusy] = useState(false);
  const future = p.outcome === 'future';
  const done = p.entry?.status === 'done';
  const skipped = p.entry?.status === 'skipped';

  const toggle = async () => {
    setBusy(true);
    try {
      if (done) await clearEntry(date, p.unit.id);
      else await markDone(date, p.unit.id);
    } catch {
      // Fehler wird oben angezeigt.
    } finally {
      setBusy(false);
    }
  };

  const state = done ? 'done' : skipped ? 'skipped' : p.outcome === 'missed' ? 'missed' : 'open';

  return (
    <li class={`unit-row state-${state}`} data-unit={p.unit.id}>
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
      <div class="unit-main">
        <div class="unit-name">
          <ColorDot color={p.unit.color} />
          <span>{p.unit.name}</span>
        </div>
        <div class="unit-status">{statusText(p, date)}</div>
      </div>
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
    </li>
  );
}

/** Liste der Einheiten eines Tages mit Abhaken, Überspringen und „Plan ändern“. */
export function DayUnits({ core, date, today }: { core: CoreData; date: DateKey; today: DateKey }) {
  const units = useMemo(() => plannedUnitsFor(core, date, today), [core, date, today]);
  const [skipFor, setSkipFor] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const skipUnit = units.find((u) => u.unit.id === skipFor);
  const changed = core.overrides.some((o) => o.date === date);

  return (
    <>
      {units.length === 0 ? (
        <div class="rest-day">
          <Icon name="rest" size={28} />
          <div>
            <strong>Ruhetag</strong>
            <p>An diesem Tag ist nichts geplant.</p>
          </div>
        </div>
      ) : (
        <ul class="unit-list">
          {units.map((p) => (
            <UnitRow key={p.unit.id} p={p} date={date} onSkip={() => setSkipFor(p.unit.id)} />
          ))}
        </ul>
      )}
      {date > today && units.length > 0 && <p class="hint">Zukünftige Tage können erst an dem Tag abgehakt werden.</p>}
      <div class="day-footer">
        <span class="day-note">{changed ? 'Nur für diesen Tag geändert' : ''}</span>
        <button type="button" class="btn btn-plain day-edit" onClick={() => setEditing(true)}>
          <Icon name="pencil" size={18} />
          <span>Plan ändern</span>
        </button>
      </div>
      {skipUnit && <SkipSheet date={date} unit={skipUnit.unit} entry={skipUnit.entry} onClose={() => setSkipFor(null)} />}
      {editing && <DayPlanSheet core={core} date={date} today={today} onClose={() => setEditing(false)} />}
    </>
  );
}
