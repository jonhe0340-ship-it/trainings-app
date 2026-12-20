import { loadSettings } from '../../db/repo';
import { MAX_REST, MIN_REST, REST_STEP, formatClock } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useRestSeconds } from '../../hooks/useRestSeconds';
import { Button, Card, IconButton, Loading, PageHeader, Section } from '../../ui/components';
import { playRestDone, unlockAudio } from '../../ui/sound';

/** Mehr › Pausen-Timer: Standard-Pausenzeit und Ton ausprobieren. */
export function TimerSettings() {
  const { data: settings } = useQuery('settings', loadSettings);
  if (!settings) return <Loading />;
  return <TimerSettingsView stored={settings.restSeconds} />;
}

function TimerSettingsView({ stored }: { stored: number }) {
  const [seconds, adjust] = useRestSeconds(stored);
  return (
    <main class="screen">
      <PageHeader title="Pausen-Timer" back={{ path: 'mehr', label: 'Mehr' }} />
      <Section title="Pause nach jedem Satz" footer="Im Training kannst du die laufende Pause zusätzlich um 15 Sekunden verlängern oder kürzen.">
        <Card class="pad stepper">
          <IconButton
            icon="minus"
            label="15 Sekunden kürzer"
            disabled={seconds <= MIN_REST}
            onClick={() => adjust(-REST_STEP)}
          />
          <span class="stepper-value" aria-live="polite">
            {formatClock(seconds)}
            <span class="stepper-unit"> min</span>
          </span>
          <IconButton icon="plus" label="15 Sekunden länger" disabled={seconds >= MAX_REST} onClick={() => adjust(REST_STEP)} />
        </Card>
      </Section>
      <Section title="Signalton">
        <Card class="pad rules">
          <p>Am Ende der Pause spielt die App drei kurze Töne. Probier aus, ob du sie hörst:</p>
          <Button
            icon="sound"
            block
            onClick={() => {
              unlockAudio();
              playRestDone();
            }}
          >
            Ton testen
          </Button>
          <p>
            <strong>Gut zu wissen:</strong> Der Timer rechnet mit der Uhrzeit und stimmt deshalb auch, wenn das iPhone gesperrt war.
            Den Ton kann die App aber nur spielen, solange sie geöffnet ist. Während des Trainings hält sie den Bildschirm dafür wach.
          </p>
          <p>Ist der Lautlos-Schalter an, bleibt der Ton auf dem iPhone möglicherweise stumm – die Anzeige zeigt das Ende der Pause trotzdem deutlich.</p>
        </Card>
      </Section>
    </main>
  );
}
