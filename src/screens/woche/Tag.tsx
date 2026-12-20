import { loadCore } from '../../db/repo';
import { addDays, formatLong, isDateKey, startOfWeek } from '../../domain/dates';
import { useQuery } from '../../hooks/useQuery';
import { useSwipe } from '../../hooks/useSwipe';
import { useToday } from '../../hooks/useToday';
import { href, navigate } from '../../router';
import { Card, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { DayNoteCard } from '../shared/DayNoteCard';
import { DayUnits } from '../shared/DayUnits';

/** Ein einzelner Tag: ansehen, nachtragen, überspringen. */
export function Tag({ date }: { date: string }) {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);
  const valid = isDateKey(date);
  const back = { path: valid ? `woche/${startOfWeek(date)}` : 'woche', label: 'Woche' };
  const swipe = useSwipe((dir) => valid && navigate(`tag/${addDays(date, dir === 'left' ? 1 : -1)}`));

  if (!valid) {
    return (
      <main class="screen">
        <PageHeader title="Unbekannter Tag" back={back} />
      </main>
    );
  }
  if (!core) return <Loading />;

  const subtitle = date === today ? 'Heute' : date < today ? 'Vergangener Tag – hier kannst du nachtragen' : 'Zukünftiger Tag';

  // Vor/zurück, um mehrere Tage nacheinander nachzutragen.
  const actions = (
    <>
      <a class="icon-btn" href={href(`tag/${addDays(date, -1)}`)} aria-label="Vorheriger Tag">
        <Icon name="chevronLeft" />
      </a>
      <a class="icon-btn" href={href(`tag/${addDays(date, 1)}`)} aria-label="Nächster Tag">
        <Icon name="chevronRight" />
      </a>
    </>
  );

  return (
    <main class="screen swipe-area" {...swipe}>
      <PageHeader title={formatLong(date, today)} subtitle={subtitle} back={back} actions={actions} />
      <Section>
        <Card>
          <DayUnits core={core} date={date} today={today} />
        </Card>
      </Section>
      {date <= today && (
        <Section title="Dein Tag">
          <DayNoteCard date={date} today={today} />
        </Section>
      )}
    </main>
  );
}
