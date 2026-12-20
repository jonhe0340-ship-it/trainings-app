import { useEffect, useState } from 'preact/hooks';
import { getDb } from './db/db';
import { ensurePersistence } from './db/persist';
import { loadSettings } from './db/repo';
import { AppDbError } from './db/open';
import { describeError } from './db/errors';
import { href, useRoute } from './router';
import { Heute } from './screens/heute/Heute';
import { Daten } from './screens/mehr/Daten';
import { Darstellung } from './screens/mehr/Darstellung';
import { Mehr } from './screens/mehr/Mehr';
import { Modus } from './screens/mehr/Modus';
import { Einheiten } from './screens/mehr/Einheiten';
import { Plan } from './screens/mehr/Plan';
import { StreakSettings } from './screens/mehr/StreakSettings';
import { Rekorde } from './screens/mehr/Rekorde';
import { TimerSettings } from './screens/mehr/TimerSettings';
import { Befinden } from './screens/analyse/Befinden';
import { Erfolge } from './screens/analyse/Erfolge';
import { Koerpergewicht } from './screens/analyse/Koerpergewicht';
import { Laeufe } from './screens/analyse/Laeufe';
import { UebungDetail } from './screens/analyse/UebungDetail';
import { Uebungen } from './screens/analyse/Uebungen';
import { RunDetail } from './screens/laeufe/RunDetail';
import { RunForm } from './screens/laeufe/RunForm';
import { RestBeeper } from './screens/training/RestTimer';
import { Training } from './screens/training/Training';
import { Verlauf } from './screens/training/Verlauf';
import { VorlageEditor } from './screens/training/VorlageEditor';
import { Vorlagen } from './screens/training/Vorlagen';
import { WorkoutDetail } from './screens/training/WorkoutDetail';
import { loadWorkouts } from './db/workoutRepo';
import { useQuery } from './hooks/useQuery';
import { Tag } from './screens/woche/Tag';
import { Monat } from './screens/woche/Monat';
import { Rueckblick } from './screens/woche/Rueckblick';
import { Woche } from './screens/woche/Woche';
import { setThemePref } from './theme';
import { BottomStack, ErrorBanners } from './ui/Banners';
import { Button } from './ui/components';
import { Icon } from './ui/icons';
import type { IconName } from './ui/icons';
import { downloadFile } from './ui/files';
import { backupFileName } from './db/backup';

const TABS: ReadonlyArray<{ id: string; path: string; label: string; icon: IconName }> = [
  { id: 'heute', path: 'heute', label: 'Heute', icon: 'heute' },
  { id: 'woche', path: 'woche', label: 'Woche', icon: 'woche' },
  { id: 'training', path: 'training', label: 'Training', icon: 'training' },
  { id: 'analyse', path: 'analyse', label: 'Analyse', icon: 'analyse' },
  { id: 'mehr', path: 'mehr', label: 'Mehr', icon: 'mehr' },
];

function activeTab(route: string[]): string {
  const first = route[0] ?? 'heute';
  if (first === 'tag') return 'woche';
  return first;
}

function TabBar({ active, route }: { active: string; route: string[] }) {
  // Wie in iOS-Apps: Tippt man auf den schon offenen Tab, geht es sanft nach oben.
  const onTap = (path: string) => (e: MouseEvent) => {
    if (route.join('/') === path || (route.length === 0 && path === 'heute')) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  return (
    <nav class="tabbar" aria-label="Hauptnavigation">
      {TABS.map((t) => (
        <a key={t.id} href={href(t.path)} aria-current={t.id === active ? 'page' : undefined} onClick={onTap(t.path)}>
          <span class="tab-icon">
            <Icon name={t.icon} size={24} />
          </span>
          <span>{t.label}</span>
        </a>
      ))}
    </nav>
  );
}

/** Übungsnamen stehen URL-kodiert in der Adresse (#/analyse/uebung/Bankdr%C3%BCcken). */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function Screen({ route }: { route: string[] }) {
  const [first, second, third, fourth] = route;
  switch (first) {
    case undefined:
    case 'heute':
      return <Heute />;
    case 'woche':
      if (second === 'monat') return <Monat month={third} />;
      if (second === 'rueckblick') {
        if (third === 'monat') return <Rueckblick scope="monat" param={fourth} />;
        return <Rueckblick param={third} />;
      }
      return <Woche week={second} />;
    case 'tag':
      return <Tag date={second ?? ''} />;
    case 'training':
      if (second === 'vorlage' && third) return <VorlageEditor id={third} />;
      if (second === 'laufend') return <Training />;
      if (second === 'verlauf' && third) return <WorkoutDetail id={third} />;
      if (second === 'verlauf') return <Verlauf />;
      if (second === 'lauf-neu' && third && route[3]) return <RunForm date={third} unitTypeId={route[3]} />;
      if (second === 'lauf' && third) return <RunDetail id={third} />;
      return <Vorlagen />;
    case 'analyse':
      if (second === 'uebung' && third) return <UebungDetail name={safeDecode(third)} />;
      if (second === 'laeufe') return <Laeufe />;
      if (second === 'gewicht') return <Koerpergewicht />;
      if (second === 'erfolge') return <Erfolge />;
      if (second === 'befinden') return <Befinden />;
      return <Uebungen />;
    case 'mehr':
      if (second === 'daten') return <Daten />;
      if (second === 'darstellung') return <Darstellung />;
      if (second === 'plan') return <Plan />;
      if (second === 'modus') return <Modus />;
      if (second === 'streaks') return <StreakSettings />;
      if (second === 'rekorde') return <Rekorde />;
      if (second === 'timer') return <TimerSettings />;
      if (second === 'einheiten') return <Einheiten />;
      return <Mehr />;
    default:
      return <Heute />;
  }
}

function FatalScreen({ error }: { error: unknown }) {
  const dbError = error instanceof AppDbError ? error : undefined;
  const rescue = dbError?.rescue;
  return (
    <main class="screen fatal">
      <Icon name="alert" size={40} />
      <h1>Die Daten konnten nicht geöffnet werden</h1>
      <p>{dbError ? dbError.message : describeError(error)}</p>
      {dbError?.cause !== undefined && <p class="hint">Technisch: {describeError(dbError.cause)}</p>}
      <div class="stack">
        {rescue && (
          <Button
            variant="primary"
            icon="download"
            block
            onClick={() =>
              downloadFile(new File([JSON.stringify(rescue, null, 1)], backupFileName(), { type: 'application/json' }))
            }
          >
            Daten als Datei sichern
          </Button>
        )}
        <Button block icon="refresh" onClick={() => location.reload()}>
          Erneut versuchen
        </Button>
      </div>
    </main>
  );
}

export function App() {
  const [status, setStatus] = useState<'loading' | 'ready' | { error: unknown }>('loading');
  const route = useRoute();

  useEffect(() => {
    getDb().then(
      () => {
        setStatus('ready');
        // Fehler hierbei meldet die Datenbankschicht bereits; die App bleibt benutzbar.
        loadSettings()
          .then((s) => setThemePref(s.theme))
          .catch(() => undefined);
        void ensurePersistence();
      },
      (error: unknown) => setStatus({ error }),
    );
  }, []);

  if (status === 'loading') return <div class="splash" aria-busy="true" />;
  if (status !== 'ready') return <FatalScreen error={status.error} />;

  return <ReadyApp route={route} />;
}

/** Läuft ein Training, ist es von überall erreichbar; der Trainingsmodus selbst hat keine Tab-Leiste. */
function ReadyApp({ route }: { route: string[] }) {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const active = workouts?.find((w) => w.status === 'active');
  const trainingMode = route[0] === 'training' && route[1] === 'laufend';

  return (
    <>
      <ErrorBanners />
      <Screen route={route} />
      <RestBeeper rest={active?.rest ?? null} />
      <BottomStack overRestBar={trainingMode && !!active} resume={!trainingMode ? active : undefined} />
      {!trainingMode && <TabBar active={activeTab(route)} route={route} />}
    </>
  );
}
