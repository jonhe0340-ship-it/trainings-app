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
            <strong>Trainingstag:</strong> mindestens eine Einheit abgehakt – die Streak wächst um einen Tag.
          </p>
          <p>
            <strong>Pause:</strong> Ein Tag ohne Training friert die Streak ein, sie ist aber nicht kaputt. Bis zu 3 Tage
            Pause in Folge sind erlaubt; trainierst du danach, geht sie weiter. Nach dem 4. Tag ohne Training endet sie.
          </p>
          <p>
            <strong>Krank oder Verletzt:</strong> Überspringst du eine Einheit mit diesem Grund, zählt der Tag nicht als
            Pause. Mit dem Knopf „Krank / Verletzt“ markierst du den ganzen Tag.
          </p>
          <p>
            <strong>Aktive Wochen:</strong> Eine Woche (Mo–So) zählt, wenn du mindestens eine Kraft- und eine
            Cardio-Einheit abgehakt hast. Die laufende Woche unterbricht nicht. Eine Woche mit mindestens 4 Kranktagen ist
            eingefroren.
          </p>
          <p>Beide Streaks gelten gleich in jedem Trainingsmodus.</p>
        </Card>
      </Section>
    </main>
  );
}
