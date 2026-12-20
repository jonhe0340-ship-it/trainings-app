import { loadCore } from '../../db/repo';
import { formatLong, isDateKey, startOfWeek } from '../../domain/dates';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { Card, Loading, PageHeader, Section } from '../../ui/components';
import { DayUnits } from '../shared/DayUnits';

/** Ein einzelner Tag: ansehen, nachtragen, überspringen. */
export function Tag({ date }: { date: string }) {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);
  const valid = isDateKey(date);
  const back = { path: valid ? `woche/${startOfWeek(date)}` : 'woche', label: 'Woche' };

  if (!valid) {
    return (
      <main class="screen">
        <PageHeader title="Unbekannter Tag" back={back} />
      </main>
    );
  }
  if (!core) return <Loading />;

  const subtitle = date === today ? 'Heute' : date < today ? 'Vergangener Tag – hier kannst du nachtragen' : 'Zukünftiger Tag';

  return (
    <main class="screen">
      <PageHeader title={formatLong(date, today)} subtitle={subtitle} back={back} />
      <Section>
        <Card>
          <DayUnits core={core} date={date} today={today} />
        </Card>
      </Section>
    </main>
  );
}
