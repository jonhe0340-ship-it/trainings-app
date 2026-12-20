import { sortUnitIds } from '../../domain/planEdit';
import type { UnitType } from '../../domain/types';
import { kindLabel } from '../../domain/unitTypes';
import { ColorDot } from '../../ui/components';
import { Icon } from '../../ui/icons';

/**
 * Auswahl mehrerer Einheitstypen für einen Tag.
 * `types` = angezeigte Typen, `allTypes` = alle (für die Sortierung der Auswahl).
 */
export function UnitPicker({
  label,
  types,
  allTypes,
  selected,
  onChange,
}: {
  label: string;
  types: readonly UnitType[];
  allTypes: readonly UnitType[];
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    onChange(sortUnitIds(next, allTypes));
  };

  return (
    <fieldset class="pick-list">
      <legend class="field-label">{label}</legend>
      {types.map((t) => {
        const on = selected.includes(t.id);
        return (
          <label class={`pick-row${on ? ' selected' : ''}`} key={t.id}>
            <input type="checkbox" aria-label={t.name} checked={on} onChange={() => toggle(t.id)} />
            <ColorDot color={t.color} />
            <span class="pick-name">{t.name}</span>
            <span class="pick-kind">{t.archived ? 'Archiviert' : kindLabel(t.kind)}</span>
            <span class="pick-box" aria-hidden="true">
              {on && <Icon name="check" size={18} />}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** Typen, die zur Auswahl stehen: alle aktiven plus archivierte, die schon gewählt sind. */
export function pickableTypes(all: readonly UnitType[], ...keep: ReadonlyArray<readonly string[]>): UnitType[] {
  const keepIds = new Set(keep.flat());
  return all.filter((t) => !t.archived || keepIds.has(t.id));
}
