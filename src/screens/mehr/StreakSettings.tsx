import { loadSettings, saveSetting } from '../../db/repo';
import { formatNumeric, isDateKey } from '../../domain/dates';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { Card, Loading, PageHeader, Section } from '../../ui/components';

export function StreakSettings() {
  const today = useToday();
  const { data: settings } = useQuery('settings', loadSettings);
  if (!settings) return <Loading />;

  // iOS meldet die Auswahl im Datumswähler je nach Version per „input“ oder „change“.
  const change = async (value: string) => {
    if (!isDateKey(value) || value === settings.streakStart) return;
    try {
      await saveSetting('streakStart', value, 'Startdatum der Streaks');
    } catch {
      // Fehler wird oben angezeigt.
    }
  };

  return (
    <main class="screen">
      <PageHeader title="Streaks" back={{ path: 'mehr', label: 'Mehr' }} />
      <Section title="Zählung beginnt am" footer={`Aktuell: ${formatNumeric(settings.streakStart)}. Tage davor zählen nicht.`}>
        <Card class="pad">
          <label class="field">
            <span class="visually-hidden">Startdatum</span>
            <input
              type="date"
              value={settings.streakStart}
              max={today}
              onInput={(e) => change(e.currentTarget.value)}
              onChange={(e) => change(e.currentTarget.value)}
            />
          </label>
        </Card>
      </Section>
      <Section title="So wird gezählt">
        <Card class="pad rules">
          <p>
            <strong>Alles erledigt:</strong> ein Tag zählt, wenn alle geplanten Einheiten erledigt sind.
          </p>
          <p>
            <strong>Mindestens eine:</strong> ein Tag zählt, wenn mindestens eine Einheit erledigt ist.
          </p>
          <p>
            <strong>Je Einheit:</strong> zählt jede geplante Einheit dieses Typs in Folge.
          </p>
          <p>Ruhetage zählen nie und unterbrechen nichts. Krank und Verletzt unterbrechen keine Streak. „An anderem Tag gemacht“ zählt nirgends.</p>
          <p>Geplante Tage ohne Eintrag gelten als verpasst – du kannst sie in der Woche nachtragen. Der heutige Tag unterbricht erst, wenn nichts mehr offen ist.</p>
        </Card>
      </Section>
    </main>
  );
}
