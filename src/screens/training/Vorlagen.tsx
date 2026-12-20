import { useState } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { createTemplate, loadTemplates, moveTemplate } from '../../db/templateRepo';
import { describeStats, nextTemplateName } from '../../domain/templates';
import type { Template, UnitType } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { href, navigate } from '../../router';
import { Button, Card, ColorDot, IconButton, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { TrainingNav } from './TrainingNav';

function TemplateRow({ t }: { t: Template }) {
  const names = t.exercises.map((e) => e.name.trim()).filter(Boolean);
  return (
    <a class="link-row tpl-row" href={href(`training/vorlage/${t.id}`)}>
      <span class="tpl-text">
        <span class="link-row-label">{t.name.trim() || 'Ohne Namen'}</span>
        <span class="tpl-meta">{describeStats(t)}</span>
        {names.length > 0 && <span class="tpl-preview">{names.join(' · ')}</span>}
      </span>
      <Icon name="chevronRight" size={20} class="link-row-chevron" />
    </a>
  );
}

function SortRow({ t, first, last }: { t: Template; first: boolean; last: boolean }) {
  const name = t.name.trim() || 'Ohne Namen';
  const move = (delta: number) => moveTemplate(t.id, delta).catch(() => undefined);
  return (
    <div class="link-row sort-row">
      <span class="link-row-label">{name}</span>
      <IconButton icon="chevronUp" label={`${name} nach oben`} disabled={first} onClick={() => move(-1)} />
      <IconButton icon="chevronDown" label={`${name} nach unten`} disabled={last} onClick={() => move(1)} />
    </div>
  );
}

/** Training-Tab: Vorlagen je Kraft-Einheit. */
export function Vorlagen() {
  const { data: core } = useQuery('core', loadCore);
  const { data: templates } = useQuery('templates', loadTemplates);
  const [sorting, setSorting] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!core || !templates) return <Loading />;

  const byType = new Map<string, Template[]>();
  for (const t of templates) byType.set(t.unitTypeId, [...(byType.get(t.unitTypeId) ?? []), t]);
  const shown = core.unitTypes.filter((u) => (u.kind === 'kraft' && !u.archived) || byType.has(u.id));
  const canSort = [...byType.values()].some((list) => list.length > 1);

  const create = async (type: UnitType) => {
    setBusy(true);
    try {
      const t = await createTemplate(type.id, nextTemplateName(type.name, templates.map((x) => x.name)));
      navigate(`training/vorlage/${t.id}`);
    } catch {
      setBusy(false); // Fehler wird oben angezeigt.
    }
  };

  return (
    <main class="screen">
      <PageHeader
        title="Training"
        actions={
          canSort && (
            <Button variant="plain" icon={sorting ? 'check' : 'sort'} onClick={() => setSorting(!sorting)}>
              {sorting ? 'Fertig' : 'Sortieren'}
            </Button>
          )
        }
      />
      <TrainingNav active="vorlagen" />
      {shown.length === 0 && (
        <p class="hint">Es gibt noch keine Kraft-Einheit. Lege eine unter Mehr › Einheitstypen an.</p>
      )}
      {shown.map((type) => {
        const list = byType.get(type.id) ?? [];
        return (
          <Section key={type.id}>
            <h2 class="section-title type-title">
              <ColorDot color={type.color} />
              <span>{type.name}</span>
            </h2>
            <Card class="list-card">
              {list.map((t, i) =>
                sorting ? (
                  <SortRow key={t.id} t={t} first={i === 0} last={i === list.length - 1} />
                ) : (
                  <TemplateRow key={t.id} t={t} />
                ),
              )}
              {list.length === 0 && <p class="hint pad">Noch keine Vorlage.</p>}
              {!sorting && (
                <button
                  type="button"
                  class="link-row add-row"
                  disabled={busy}
                  aria-label={`Neue Vorlage für ${type.name}`}
                  onClick={() => create(type)}
                >
                  <Icon name="plus" size={20} />
                  <span class="link-row-label">Neue Vorlage</span>
                </button>
              )}
            </Card>
          </Section>
        );
      })}
      <p class="app-info">Ein Training startest du unter „Heute“ direkt an der Kraft-Einheit.</p>
    </main>
  );
}
