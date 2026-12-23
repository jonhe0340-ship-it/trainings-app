import { useMemo } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import { loadDayNotes } from '../../db/dayNoteRepo';
import { sickDays } from '../../domain/dayNotes';
import type { CoreData } from '../../db/repo';
import { daysSince, isBackupDue } from '../../domain/backupReminder';
import { formatLong, startOfWeek } from '../../domain/dates';
import { modeAt, weekDoneCount } from '../../domain/modes';
import { dayProgress, greeting } from '../../domain/overview';
import { computeActiveWeeks, computeStreak } from '../../domain/streaks';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { navigate } from '../../router';
import { Banner, Button, Card, Loading, PageHeader, Section } from '../../ui/components';
import { ProgressRing } from '../../ui/Ring';
import { DayNoteCard } from '../shared/DayNoteCard';
import { DayUnits, plannedUnitsFor } from '../shared/DayUnits';
import { GoalsCard, WeekDoneCard } from '../shared/GoalsCard';
import { DoneCard, NextUp, WeekStrip } from './Overview';
import { ActiveWeeksCard, StreakCard } from './Streaks';
import { ANCHOR_NOTE, ANCHOR_UNITS, DoneTasks, OpenTasks, ScoreRow, taskProgress } from './TodayCheck';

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
  const { data: notes } = useQuery('dayNotes', loadDayNotes);
  const sick = useMemo(() => (notes ? sickDays(notes) : undefined), [notes]);

  const report = useMemo(
    () =>
      core && sick
        ? computeStreak({ today, start: core.settings.streakStart, entries: core.entries, sickDays: sick })
        : undefined,
    [core, sick, today],
  );

  const activeWeeks = useMemo(() => {
    if (!core || !sick) return undefined;
    const kinds = new Map(core.unitTypes.map((u) => [u.id, u.kind]));
    return computeActiveWeeks({
      today,
      start: core.settings.streakStart,
      entries: core.entries,
      sickDays: sick,
      kindOf: (id) => kinds.get(id),
    });
  }, [core, sick, today]);

  const progress = useMemo(
    () => (core ? dayProgress(plannedUnitsFor(core, today, today).map((p) => p.outcome)) : { done: 0, total: 0 }),
    [core, today],
  );

  if (!core || !report || !activeWeeks) return <Loading />;
  const allDone = progress.total > 0 && progress.done === progress.total;
  const mode = modeAt(core.settings.trainingModes, today);
  const monday = startOfWeek(today);
  const todayNote = notes?.find((n) => n.date === today);
  const tasks = taskProgress(core, today, todayNote);

  return (
    <main class="screen">
      <PageHeader
        kicker={greeting(new Date().getHours())}
        title="Heute"
        subtitle={formatLong(today, today)}
        actions={notes && <ProgressRing done={tasks.done} total={tasks.total} />}
      />
      {notes && <ScoreRow today={today} notes={notes} />}
      {notes && <OpenTasks core={core} today={today} note={todayNote} />}
      <BackupReminder core={core} />
      <WeekStrip core={core} today={today} />
      {allDone && <DoneCard />}
      <div id={ANCHOR_UNITS}>
        <Section>
          <Card>
            <DayUnits core={core} date={today} today={today} />
          </Card>
        </Section>
      </div>
      <div id={ANCHOR_NOTE}>
        <Section title="Dein Tag">
          <DayNoteCard date={today} today={today} />
        </Section>
      </div>
      {mode === 'ziele' && (
        <Section title="Ziele dieser Woche">
          <GoalsCard core={core} monday={monday} compact />
        </Section>
      )}
      {mode === 'frei' && (
        <Section title="Diese Woche">
          <WeekDoneCard count={weekDoneCount(core.entries, monday)} />
        </Section>
      )}
      <NextUp core={core} today={today} />
      <Section title="Streaks">
        <div class="streak-stack">
          <StreakCard report={report} sickToday={notes?.find((n) => n.date === today)?.sick} />
          <ActiveWeeksCard report={activeWeeks} />
        </div>
      </Section>
      {notes && <DoneTasks core={core} today={today} note={todayNote} />}
    </main>
  );
}
