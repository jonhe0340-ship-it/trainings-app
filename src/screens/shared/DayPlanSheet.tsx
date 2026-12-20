import { useMemo, useState } from 'preact/hooks';
import { resetDayOverride, saveDayPlan, saveFreeDay } from '../../db/planRepo';
import type { PlanScope } from '../../db/planRepo';
import type { CoreData } from '../../db/repo';
import { formatLong, formatNumeric, isoWeekday, WEEKDAY_LONG } from '../../domain/dates';
import { makeEntryLookup } from '../../domain/outcomes';
import { applyPermanentChange, sameUnits, sortUnitIds, weeklyUnitsFor } from '../../domain/planEdit';
import type { DateKey } from '../../domain/types';
import { href } from '../../router';
import { Banner, Button, Segmented } from '../../ui/components';
import { Sheet } from '../../ui/Sheet';
import { dayResolver, isFreeDay } from './dayResolver';
import { pickableTypes, UnitPicker } from './UnitPicker';

const SCOPES = [
  { value: 'day', label: 'Nur dieser Tag' },
  { value: 'permanent', label: 'Dauerhaft' },
] as const;

function names(ids: readonly string[], core: CoreData): string {
  const byId = new Map(core.unitTypes.map((t) => [t.id, t.name]));
  return ids.map((id) => byId.get(id) ?? 'Unbekannt').join(', ');
}

/** Plan eines Tages ändern: nur dieser Tag oder dauerhaft ab diesem Tag. */
export function DayPlanSheet({
  core,
  date,
  today,
  onClose,
}: {
  core: CoreData;
  date: DateKey;
  today: DateKey;
  onClose: () => void;
}) {
  const current = useMemo(() => dayResolver(core)(date), [core, date]);
  const free = isFreeDay(core, date);
  const weekly = weeklyUnitsFor(core.planVersions, date);
  const override = core.overrides.find((o) => o.date === date && !o.free);
  const past = date < today;
  const weekday = WEEKDAY_LONG[isoWeekday(date) - 1];

  const [ids, setIds] = useState(() => sortUnitIds(current, core.unitTypes));
  const [scope, setScope] = useState<PlanScope>('day');
  const [busy, setBusy] = useState(false);
  const effective: PlanScope = past || free ? 'day' : scope;

  const unchanged = useMemo(() => {
    if (effective === 'day') return sameUnits(ids, current);
    if (override) return false; // Speichern entfernt die Ausnahme
    const change = applyPermanentChange(core.planVersions, date, isoWeekday(date) - 1, ids, { id: '', createdAt: 0 });
    return change.put.length === 0 && change.remove.length === 0;
  }, [effective, ids, current, override, core, date]);

  const lookup = makeEntryLookup(core.entries);
  const losing = current.filter((id) => !ids.includes(id) && lookup(date, id));
  // Ohne Plan bleiben erledigte Einheiten immer sichtbar – zurücknehmen geht über den Haken.
  const doneIds = current.filter((id) => lookup(date, id)?.status === 'done');

  const explanation = free
    ? 'Ohne Wochenplan: Was du hier auswählst, steht nur an diesem Tag. Hake es ab, sobald du es gemacht hast.'
    : past
    ? 'Vergangene Tage änderst du nur einzeln. Der Wochenplan bleibt, wie er ist.'
    : effective === 'day'
      ? `Nur am ${formatNumeric(date)}. Der Wochenplan bleibt, wie er ist.`
      : `Jeden ${weekday} ab ${date === today ? 'heute' : formatNumeric(date)}. Frühere Wochen behalten ihren Plan.`;

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
      onClose();
    } catch {
      setBusy(false); // Fehler wird oben angezeigt; Auswahl bleibt erhalten.
    }
  };

  return (
    <Sheet title={free ? 'Einheiten für diesen Tag' : 'Plan ändern'} onClose={onClose}>
      <p>{formatLong(date, today)}</p>
      <UnitPicker
        label="Einheiten"
        types={pickableTypes(core.unitTypes, current, ids)}
        allTypes={core.unitTypes}
        selected={ids}
        onChange={setIds}
      />
      {ids.length === 0 && !free && <p class="hint">Ohne Einheit ist der Tag ein Ruhetag.</p>}
      {!past && !free && (
        <div class="field">
          <span class="field-label">Gilt für</span>
          <Segmented label="Gilt für" value={scope} options={SCOPES} onChange={setScope} />
        </div>
      )}
      <p class="hint">{explanation}</p>
      {free && doneIds.some((id) => !ids.includes(id)) && (
        <p class="hint">Erledigte Einheiten bleiben stehen. Zum Entfernen erst den Haken zurücknehmen.</p>
      )}
      {!free && losing.length > 0 && (
        <Banner tone="warn" title="Schon eingetragen">
          {names(losing, core)} ist an diesem Tag schon eingetragen. Entfernst du die Einheit, zählt der Eintrag nicht mehr. Er
          bleibt gespeichert und ist wieder da, wenn du die Einheit wieder hinzufügst.
        </Banner>
      )}
      <div class="sheet-actions">
        <Button variant="primary" block disabled={unchanged || busy} onClick={() => run(() => (free ? saveFreeDay(date, ids) : saveDayPlan(date, ids, effective)))}>
          Speichern
        </Button>
        {override && !free && (
          <Button block disabled={busy} onClick={() => run(() => resetDayOverride(date))}>
            Auf Wochenplan zurücksetzen
          </Button>
        )}
      </div>
      {override && !free && <p class="hint">Laut Wochenplan: {weekly.length ? names(weekly, core) : 'Ruhetag'}</p>}
      <a class="text-link sheet-link" href={href('mehr/einheiten')}>
        Einheitstypen verwalten
      </a>
    </Sheet>
  );
}
