import { useMemo } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { daysSince, isBackupDue } from '../../domain/backupReminder';
import { formatLong } from '../../domain/dates';
import { makeEntryLookup } from '../../domain/outcomes';
import { dayProgress, greeting } from '../../domain/overview';
import { makePlanResolver } from '../../domain/plan';
import { computeStreaks } from '../../domain/streaks';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { navigate } from '../../router';
import { Banner, Button, Card, Loading, PageHeader, Section } from '../../ui/components';
import { ProgressRing } from '../../ui/Ring';
import { DayUnits, plannedUnitsFor } from '../shared/DayUnits';
import { DoneCard, NextUp, WeekStrip } from './Overview';
import { StreakOverview, TypeStreaks } from './Streaks';

function BackupReminder({ core }: { core: CoreData }) {
  const now = Date.now();
  const { lastBackupAt, installedAt } = core.settings;
  if (!isBackupDue(lastBackupAt, installedAt, core.entries.length > 0, now)) return null;
  const text =
    lastBackupAt === null ? 'Du hast noch kein Backup gemacht.' : `Dein letztes Backup ist ${daysSince(lastBackupAt, now)} Tage alt.`;
  return (
    <Banner
      tone="warn"
      icon="shield"
      title="Zeit für ein Backup"
      action={
        <Button variant="primary" icon="share" onClick={() => navigate('mehr/daten')}>
          Jetzt sichern
        </Button>
      }
    >
      {text} Ein Backup schützt deine Einträge, falls der Speicher des Geräts verloren geht.
    </Banner>
  );
}

export function Heute() {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);

  const report = useMemo(() => {
    if (!core) return undefined;
    return computeStreaks({
      today,
      start: core.settings.streakStart,
      planned: makePlanResolver(core.planVersions, core.overrides),
      entry: makeEntryLookup(core.entries),
    });
  }, [core, today]);

  const progress = useMemo(
    () => (core ? dayProgress(plannedUnitsFor(core, today, today).map((p) => p.outcome)) : { done: 0, total: 0 }),
    [core, today],
  );

  if (!core || !report) return <Loading />;
  const allDone = progress.total > 0 && progress.done === progress.total;

  return (
    <main class="screen">
      <PageHeader
        kicker={greeting(new Date().getHours())}
        title="Heute"
        subtitle={formatLong(today, today)}
        actions={progress.total > 0 && <ProgressRing done={progress.done} total={progress.total} />}
      />
      <BackupReminder core={core} />
      <WeekStrip core={core} today={today} />
      {allDone && <DoneCard />}
      <Section>
        <Card>
          <DayUnits core={core} date={today} today={today} />
        </Card>
      </Section>
      <NextUp core={core} today={today} />
      <Section title="Streaks">
        <StreakOverview report={report} />
      </Section>
      <Section title="Streaks je Einheit">
        <Card>
          <TypeStreaks report={report} unitTypes={core.unitTypes} />
        </Card>
      </Section>
    </main>
  );
}
