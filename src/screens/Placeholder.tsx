import { PageHeader, Section, Card } from '../ui/components';
import { Icon } from '../ui/icons';
import type { IconName } from '../ui/icons';

/** Platzhalter für Bereiche, die in einer späteren Etappe kommen. */
export function Placeholder({ title, icon, text }: { title: string; icon: IconName; text: string }) {
  return (
    <main class="screen">
      <PageHeader title={title} />
      <Section>
        <Card class="placeholder">
          <Icon name={icon} size={32} />
          <p>{text}</p>
        </Card>
      </Section>
    </main>
  );
}
