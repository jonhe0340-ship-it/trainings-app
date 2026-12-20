import { useMemo, useState } from 'preact/hooks';
import { saveWeekdayPlan } from '../../db/planRepo';
import { loadCore } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { formatNumeric, WEEKDAY_LONG } from '../../domain/dates';
import { DEFAULT_PLAN_VALID_FROM } from '../../domain/defaults';
import { isFreeMode, modeAt } from '../../domain/modes';
import { sortVersions, versionForDate } from '../../domain/plan';
import { applyPermanentChange, sortUnitIds } from '../../domain/planEdit';
import type { DateKey } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { href } from '../../router';
import { Banner, Button, Card, ColorDot, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Sheet';
import { pickableTypes, UnitPicker } from '../shared/UnitPicker';

/** Einen Wochentag dauerhaft ab heute ändern. */
function WeekdaySheet({
  core,
  weekday,
  today,
  initial,
  onClose,
}: {
  core: CoreData;
  weekday: number;
  today: DateKey;
  initial: string[];
  onClose: () => void;
}) {
  const [ids, setIds] = useState(() => sortUnitIds(initial, core.unitTypes));
  const [busy, setBusy] = useState(false);
  const unchanged = useMemo(() => {
    const change = applyPermanentChange(core.planVersions, today, weekday, ids, { id: '', createdAt: 0 });
    return change.put.length === 0 && change.remove.length === 0;
  }, [core, today, weekday, ids]);

  const save = async () => {
    setBusy(true);
    try {
      await saveWeekdayPlan(weekday, ids, today);
      onClose();
    } catch {
      setBusy(false);
    }
  };

  return (
    <Sheet title={`${WEEKDAY_LONG[weekday]} ändern`} onClose={onClose}>
      <UnitPicker
        label="Einheiten"
        types={pickableTypes(core.unitTypes, initial, ids)}
        allTypes={core.unitTypes}
        selected={ids}
        onChange={setIds}
      />
      {ids.length === 0 && <p class="hint">Ohne Einheit ist der Tag ein Ruhetag.</p>}
      <p class="hint">
        Gilt ab heute für jeden {WEEKDAY_LONG[weekday]}. Frühere Wochen behalten ihren Plan, Änderungen an einzelnen Tagen bleiben
        bestehen.
      </p>
      <div class="sheet-actions">
        <Button variant="primary" block disabled={unchanged || busy} onClick={save}>
          Speichern
        </Button>
      </div>
    </Sheet>
  );
}

/** Der aktuell gültige Wochenplan; ein Tipp auf einen Tag ändert ihn ab heute. */
export function Plan() {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);
  const [editing, setEditing] = useState<number | null>(null);
  if (!core) return <Loading />;

  const version = versionForDate(core.planVersions, today);
  const types = new Map(core.unitTypes.map((u) => [u.id, u]));
  const since =
    version && version.validFrom !== DEFAULT_PLAN_VALID_FROM ? `Gültig seit ${formatNumeric(version.validFrom)}` : 'Standardplan';
  const upcoming = sortVersions(core.planVersions).filter((v) => v.validFrom > today);

  return (
    <main class="screen">
      <PageHeader title="Wochenplan" subtitle={since} back={{ path: 'mehr', label: 'Mehr' }} />
      {isFreeMode(modeAt(core.settings.trainingModes, today)) && (
        <Banner
          tone="info"
          title="Gerade trainierst du ohne Wochenplan."
          action={
            <a class="btn btn-secondary" href={href('mehr/modus')}>
              Zum Trainingsmodus
            </a>
          }
        >
          Der Plan bleibt gespeichert und gilt wieder, sobald du unter Trainingsmodus zurückwechselst.
        </Banner>
      )}
      <Section footer="Tippe auf einen Tag, um ihn ab heute dauerhaft zu ändern. Einzelne Tage änderst du unter Heute oder in der Woche mit „Plan ändern“.">
        <Card class="plan-list">
          {WEEKDAY_LONG.map((name, i) => {
            const ids = version?.days[i] ?? [];
            return (
              <button type="button" class="plan-row" key={name} aria-label={`${name} ändern`} onClick={() => setEditing(i)}>
                <span class="plan-day">{name}</span>
                <span class="plan-units">
                  {ids.length === 0 ? (
                    <span class="day-rest">Ruhetag</span>
                  ) : (
                    ids.map((id) => {
                      const u = types.get(id);
                      return (
                        <span class="chip" key={id}>
                          <ColorDot color={u?.color ?? '#888'} />
                          <span>{u?.name ?? 'Unbekannt'}</span>
                        </span>
                      );
                    })
                  )}
                </span>
                <Icon name="chevronRight" size={20} class="day-chevron" />
              </button>
            );
          })}
        </Card>
      </Section>
      {upcoming.length > 0 && (
        <Section title="Geplante Änderungen">
          <Card class="pad">
            {upcoming.map((v) => (
              <p class="hint" key={v.id}>
                Ab {formatNumeric(v.validFrom)} gilt ein geänderter Plan (über die Woche festgelegt).
              </p>
            ))}
          </Card>
        </Section>
      )}
      {editing !== null && (
        <WeekdaySheet
          core={core}
          weekday={editing}
          today={today}
          initial={version?.days[editing] ?? []}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  );
}
