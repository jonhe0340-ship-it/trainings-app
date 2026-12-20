import { loadCore } from '../../db/repo';
import { formatNumeric, WEEKDAY_LONG } from '../../domain/dates';
import { DEFAULT_PLAN_VALID_FROM } from '../../domain/defaults';
import { versionForDate } from '../../domain/plan';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { Card, ColorDot, Loading, PageHeader, Section } from '../../ui/components';

/** Der aktuell gültige Wochenplan (Ändern folgt in Etappe 2). */
export function Plan() {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);
  if (!core) return <Loading />;

  const version = versionForDate(core.planVersions, today);
  const types = new Map(core.unitTypes.map((u) => [u.id, u]));
  const since = version && version.validFrom !== DEFAULT_PLAN_VALID_FROM ? `Gültig seit ${formatNumeric(version.validFrom)}` : 'Standardplan';

  return (
    <main class="screen">
      <PageHeader title="Wochenplan" subtitle={since} back={{ path: 'mehr', label: 'Mehr' }} />
      <Section footer="Ändern einzelner Tage und eigene Einheitstypen kommen in Etappe 2.">
        <Card class="plan-list">
          {WEEKDAY_LONG.map((name, i) => {
            const ids = version?.days[i] ?? [];
            return (
              <div class="plan-row" key={name}>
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
              </div>
            );
          })}
        </Card>
      </Section>
    </main>
  );
}
