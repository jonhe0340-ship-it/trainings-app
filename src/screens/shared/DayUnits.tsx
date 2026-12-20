import { useMemo, useState } from 'preact/hooks';
import { clearEntry, markDone, restoreEntry } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { loadTemplates } from '../../db/templateRepo';
import type { Template } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { href } from '../../router';
import { showUndo } from '../../ui/toast';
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

function UnitRow({
  p,
  date,
  templates,
  onSkip,
}: {
  p: PlannedUnit;
  date: DateKey;
  templates: readonly Template[];
  onSkip: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const future = p.outcome === 'future';
  const done = p.entry?.status === 'done';
  const skipped = p.entry?.status === 'skipped';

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
        {templates.length > 0 && (
          <div class="unit-templates">
            {templates.map((t) => (
              <a class="tpl-link" key={t.id} href={href(`training/vorlage/${t.id}`)} aria-label={`Vorlage ${t.name.trim() || 'ohne Namen'} ansehen`}>
                <Icon name="note" size={15} />
                <span>{t.name.trim() || 'Ohne Namen'}</span>
              </a>
            ))}
          </div>
        )}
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
  const { data: templates } = useQuery('templates', loadTemplates);
  const [skipFor, setSkipFor] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const skipUnit = units.find((u) => u.unit.id === skipFor);
  const changed = core.overrides.some((o) => o.date === date);

  return (
    <>
      {units.length === 0 ? (
        <div class="rest-day">
          <span class="rest-icon">
            <Icon name="rest" size={26} />
          </span>
          <div>
            <strong>Ruhetag</strong>
            <p>An diesem Tag ist nichts geplant.</p>
          </div>
        </div>
      ) : (
        <ul class="unit-list">
          {units.map((p) => (
            <UnitRow
              key={p.unit.id}
              p={p}
              date={date}
              templates={(templates ?? []).filter((t) => t.unitTypeId === p.unit.id)}
              onSkip={() => setSkipFor(p.unit.id)}
            />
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
