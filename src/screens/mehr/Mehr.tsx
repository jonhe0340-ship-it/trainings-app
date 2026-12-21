import { SCHEMA_VERSION } from '../../db/migrations';
import { useOnline } from '../../hooks/useOnline';
import { loadSettings } from '../../db/repo';
import { modeAt } from '../../domain/modes';
import type { TrainingMode } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { Card, LinkRow, PageHeader, Section } from '../../ui/components';

/** Kurzform des aktuellen Modus für die Zeile „Trainingsmodus“. */
const MODE_SHORT: Record<TrainingMode, string> = {
  plan: 'Wochenplan',
  frei: 'Ohne Plan',
  ziele: 'Wochenziele',
};

export function Mehr() {
  const today = useToday();
  const online = useOnline();
  const { data: settings } = useQuery('settings', loadSettings);
  const mode = settings ? MODE_SHORT[modeAt(settings.trainingModes, today)] : undefined;
  return (
    <main class="screen">
      <PageHeader title="Mehr" />
      <Section title="Training">
        <Card class="list-card">
          <LinkRow path="mehr/modus" icon="calendarCheck" label="Trainingsmodus" detail={mode} />
          <LinkRow path="mehr/plan" icon="list" label="Wochenplan" />
          <LinkRow path="mehr/einheiten" icon="tag" label="Einheitstypen" />
          <LinkRow path="mehr/rekorde" icon="trophy" label="Rekorde" />
        </Card>
      </Section>
      <Section title="Daten">
        <Card class="list-card">
          <LinkRow path="mehr/daten" icon="shield" label="Daten & Backup" />
        </Card>
      </Section>
      <Section title="Einstellungen">
        <Card class="list-card">
          <LinkRow path="mehr/darstellung" icon="contrast" label="Darstellung" />
          <LinkRow path="mehr/timer" icon="timer" label="Pausen-Timer" />
          <LinkRow path="mehr/streaks" icon="flame" label="Streaks" />
        </Card>
      </Section>
      <p class="app-info">
        Training · Version {__APP_VERSION__} · Stand {__APP_BUILD__} · Datenschema {SCHEMA_VERSION}
        <br />
        <span class="app-online">{online ? 'Online' : 'Offline'}</span> · Alle Daten bleiben auf diesem Gerät.
      </p>
    </main>
  );
}
