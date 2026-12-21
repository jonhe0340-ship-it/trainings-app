import { useState } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { createTemplate, createTraining, loadTemplates } from '../../db/templateRepo';
import { describeStats } from '../../domain/templates';
import type { Template, UnitType } from '../../domain/types';
import { MAX_UNIT_NAME, suggestColor, UNIT_COLOR_OPTIONS, validateUnitName } from '../../domain/unitTypes';
import { useQuery } from '../../hooks/useQuery';
import { href, navigate } from '../../router';
import { Button, Card, ColorDot, Loading, PageHeader } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Sheet';
import { TrainingNav } from './TrainingNav';

/** Eine Zeile je Kraft-Training: Name und seine Übungen. */
function TrainingRow({ type, t, busy, onCreate }: { type: UnitType; t?: Template; busy: boolean; onCreate: () => void }) {
  const names = t?.exercises.map((e) => e.name.trim()).filter(Boolean) ?? [];
  const body = (
    <>
      <ColorDot color={type.color} />
      <span class="tpl-text">
        <span class="link-row-label">{type.name}</span>
        <span class="tpl-meta">{t ? describeStats(t) : 'Noch keine Übungen'}</span>
        {names.length > 0 && <span class="tpl-preview">{names.join(' · ')}</span>}
      </span>
      <Icon name="chevronRight" size={20} class="link-row-chevron" />
    </>
  );
  return t ? (
    <a class="link-row tpl-row" href={href(`training/vorlage/${t.id}`)} aria-label={`${type.name} bearbeiten`}>
      {body}
    </a>
  ) : (
    <button type="button" class="link-row tpl-row" disabled={busy} aria-label={`${type.name} bearbeiten`} onClick={onCreate}>
      {body}
    </button>
  );
}

/** Neues Kraft-Training anlegen: Name und Farbe, danach geht es zu den Übungen. */
function NewTrainingSheet({ types, onClose }: { types: UnitType[]; onClose: () => void }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(suggestColor(types));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const error = validateUnitName(name, types);

  const save = async (e?: Event) => {
    e?.preventDefault();
    setTouched(true);
    if (error) return;
    setBusy(true);
    try {
      const { template } = await createTraining(name, color);
      onClose();
      navigate(`training/vorlage/${template.id}`);
    } catch {
      setBusy(false); // Fehler wird oben angezeigt; Eingaben bleiben erhalten.
    }
  };

  return (
    <Sheet title="Neues Training" onClose={onClose}>
      {/* Formular: „Fertig“ auf der iPhone-Tastatur legt direkt an. */}
      <form onSubmit={save}>
      <label class="field">
        <span class="field-label">Name</span>
        <input
          type="text"
          value={name}
          maxLength={MAX_UNIT_NAME}
          autocomplete="off" autocorrect="off" spellcheck={false}
          placeholder="z. B. Oberkörper"
          enterkeyhint="done"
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
        {UNIT_COLOR_OPTIONS.map((c) => (
          <label class={`swatch${c.value === color ? ' selected' : ''}`} key={c.value} title={c.label}>
            <input type="radio" name="training-color" aria-label={c.label} checked={c.value === color} onChange={() => setColor(c.value)} />
            <span class="swatch-dot" style={{ background: c.value }} />
          </label>
        ))}
      </fieldset>
      <p class="hint">Danach legst du die Übungen fest. In den Wochenplan kommt es unter Mehr › Plan.</p>
      <div class="sheet-actions">
        <Button variant="primary" type="submit" block disabled={busy}>
          Anlegen
        </Button>
      </div>
      </form>
    </Sheet>
  );
}

/** Training-Tab: alle Kraft-Trainings mit ihren Übungen. */
export function Vorlagen() {
  const { data: core } = useQuery('core', loadCore);
  const { data: templates } = useQuery('templates', loadTemplates);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  if (!core || !templates) return <Loading />;

  const first = new Map<string, Template>();
  for (const t of templates) if (!first.has(t.unitTypeId)) first.set(t.unitTypeId, t);
  const shown = core.unitTypes.filter((u) => u.kind === 'kraft' && !u.archived);

  /** Training ohne Übungsliste: beim ersten Antippen anlegen. */
  const open = async (type: UnitType) => {
    setBusy(true);
    try {
      const t = await createTemplate(type.id, type.name);
      navigate(`training/vorlage/${t.id}`);
    } catch {
      setBusy(false); // Fehler wird oben angezeigt.
    }
  };

  return (
    <main class="screen">
      <PageHeader title="Training" />
      <TrainingNav active="vorlagen" />
      <Card class="list-card">
        {shown.map((type) => (
          <TrainingRow key={type.id} type={type} t={first.get(type.id)} busy={busy} onCreate={() => open(type)} />
        ))}
        {shown.length === 0 && <p class="hint pad">Noch kein Training.</p>}
        <button type="button" class="link-row add-row" onClick={() => setCreating(true)}>
          <Icon name="plus" size={20} />
          <span class="link-row-label">Neues Training</span>
        </button>
      </Card>
      <p class="app-info">Ein Training startest du unter „Heute“ direkt an der Kraft-Einheit.</p>
      {creating && <NewTrainingSheet types={core.unitTypes} onClose={() => setCreating(false)} />}
    </main>
  );
}
