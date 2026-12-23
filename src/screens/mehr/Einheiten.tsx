import { useEffect, useState } from 'preact/hooks';
import {
  createUnitType,
  deleteUnitType,
  isUnused,
  setUnitTypeArchived,
  unitTypeUsage,
  updateUnitType,
} from '../../db/planRepo';
import type { UnitTypeUsage } from '../../db/planRepo';
import { loadCore } from '../../db/repo';
import type { UnitKind, UnitType } from '../../domain/types';
import { kindLabel, MAX_UNIT_NAME, suggestColor, UNIT_COLOR_OPTIONS, UNIT_KINDS, validateUnitName } from '../../domain/unitTypes';
import { useQuery } from '../../hooks/useQuery';
import { Button, Card, ColorDot, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Sheet';

const KIND_HINTS: Record<UnitKind, string> = {
  kraft: 'Kraft-Einheiten bekommen unter Training eine Übungsliste mit Sätzen.',
  lauf: 'Bei Cardio-Einheiten trägst du Distanz und Zeit ein.',
  sonstiges: 'Wird über das Menü ⋯ als erledigt eingetragen oder übersprungen.',
};

function UnitTypeSheet({ types, unit, onClose }: { types: UnitType[]; unit: UnitType | null; onClose: () => void }) {
  const [name, setName] = useState(unit?.name ?? '');
  const [color, setColor] = useState(unit?.color ?? suggestColor(types));
  const [kind, setKind] = useState<UnitKind>(unit?.kind ?? 'kraft');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<UnitTypeUsage | null>(null);

  useEffect(() => {
    if (unit) unitTypeUsage(unit.id).then(setUsage, () => undefined);
  }, [unit?.id]);

  const error = validateUnitName(name, types, unit?.id);
  const colors = UNIT_COLOR_OPTIONS.some((c) => c.value === color)
    ? UNIT_COLOR_OPTIONS
    : [...UNIT_COLOR_OPTIONS, { value: color, label: 'Bisherige Farbe' }];

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await task();
      onClose();
    } catch {
      setBusy(false); // Fehler wird oben angezeigt; Eingaben bleiben erhalten.
    }
  };

  const save = () => {
    setTouched(true);
    if (error) return;
    const input = { name, color, kind };
    void run(() => (unit ? updateUnitType(unit.id, input) : createUnitType(input)));
  };

  return (
    <Sheet title={unit ? 'Einheitstyp bearbeiten' : 'Neuer Einheitstyp'} onClose={onClose}>
      <label class="field">
        <span class="field-label">Name</span>
        <input
          type="text"
          value={name}
          maxLength={MAX_UNIT_NAME}
          autocomplete="off" autocorrect="off" spellcheck={false}
          aria-invalid={touched && error ? 'true' : undefined}
          onInput={(e) => setName(e.currentTarget.value)}
          onBlur={() => setTouched(true)}
        />
      </label>
      {touched && error && (
        <p class="field-error" role="alert">
          {error}
        </p>
      )}
      <fieldset class="swatches">
        <legend class="field-label">Farbe</legend>
        {colors.map((c) => (
          <label class={`swatch${c.value === color ? ' selected' : ''}`} key={c.value} title={c.label}>
            <input type="radio" name="unit-color" aria-label={c.label} checked={c.value === color} onChange={() => setColor(c.value)} />
            <span class="swatch-dot" style={{ background: c.value }} />
          </label>
        ))}
      </fieldset>
      <div class="field">
        <span class="field-label">Art</span>
        <Segmented label="Art" value={kind} options={UNIT_KINDS} onChange={setKind} />
      </div>
      <p class="hint">{KIND_HINTS[kind]}</p>
      <div class="sheet-actions">
        <Button variant="primary" block disabled={busy} onClick={save}>
          Speichern
        </Button>
        {unit && (
          <Button block disabled={busy} onClick={() => run(() => setUnitTypeArchived(unit.id, !unit.archived))}>
            {unit.archived ? 'Wiederherstellen' : 'Archivieren'}
          </Button>
        )}
        {unit && usage && isUnused(usage) && (
          <Button variant="danger" block disabled={busy} onClick={() => run(() => deleteUnitType(unit.id))}>
            Löschen
          </Button>
        )}
      </div>
      {unit && !unit.archived && (
        <p class="hint">
          Archivierte Typen stehen nicht mehr zur Auswahl. Bisherige Einträge und Pläne bleiben, wie sie sind.
          {usage && !isUnused(usage) && ' Löschen geht nicht, weil der Typ schon verwendet wird.'}
        </p>
      )}
    </Sheet>
  );
}

function TypeRow({ t, onClick }: { t: UnitType; onClick: () => void }) {
  return (
    <button type="button" class="link-row" onClick={onClick} aria-label={`${t.name} bearbeiten`}>
      <ColorDot color={t.color} />
      <span class="link-row-label">{t.name}</span>
      <span class="link-row-detail">{kindLabel(t.kind)}</span>
      <Icon name="chevronRight" size={20} class="link-row-chevron" />
    </button>
  );
}

/** Einheitstypen verwalten: anlegen, umbenennen, Farbe, Art, archivieren. */
export function Einheiten() {
  const { data: core } = useQuery('core', loadCore);
  const [editing, setEditing] = useState<UnitType | 'new' | null>(null);
  if (!core) return <Loading />;

  const active = core.unitTypes.filter((t) => !t.archived);
  const archived = core.unitTypes.filter((t) => t.archived);

  return (
    <main class="screen">
      <PageHeader title="Einheitstypen" back={{ path: 'mehr', label: 'Mehr' }} />
      <Section>
        <Card class="list-card">
          {active.map((t) => (
            <TypeRow key={t.id} t={t} onClick={() => setEditing(t)} />
          ))}
        </Card>
      </Section>
      <Section>
        <Button variant="primary" icon="plus" block onClick={() => setEditing('new')}>
          Neuer Einheitstyp
        </Button>
      </Section>
      {archived.length > 0 && (
        <Section title="Archiviert">
          <Card class="list-card">
            {archived.map((t) => (
              <TypeRow key={t.id} t={t} onClick={() => setEditing(t)} />
            ))}
          </Card>
        </Section>
      )}
      {editing && (
        <UnitTypeSheet types={core.unitTypes} unit={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}
