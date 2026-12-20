import { SCHEMA_VERSION } from '../../db/migrations';
import { Card, LinkRow, PageHeader, Section } from '../../ui/components';

export function Mehr() {
  return (
    <main class="screen">
      <PageHeader title="Mehr" />
      <Section title="Training">
        <Card class="list-card">
          <LinkRow path="mehr/plan" icon="list" label="Wochenplan" />
          <LinkRow path="mehr/einheiten" icon="tag" label="Einheitstypen" />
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
        Training · Version {__APP_VERSION__} · Datenschema {SCHEMA_VERSION}
        <br />
        Alle Daten bleiben auf diesem Gerät.
      </p>
    </main>
  );
}
