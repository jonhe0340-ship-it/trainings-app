import { useEffect, useState } from 'preact/hooks';
import { getDb } from './db/db';
import { ensurePersistence } from './db/persist';
import { loadSettings } from './db/repo';
import { AppDbError } from './db/open';
import { describeError } from './db/errors';
import { href, useRoute } from './router';
import { Heute } from './screens/heute/Heute';
import { Mehr } from './screens/mehr/Mehr';
import { RunForm } from './screens/laeufe/RunForm';
import { RestBeeper } from './screens/training/RestTimer';
import { Training } from './screens/training/Training';
import { loadWorkouts } from './db/workoutRepo';
import { useQuery } from './hooks/useQuery';
import { Tag } from './screens/woche/Tag';
import { Woche } from './screens/woche/Woche';
import { setThemePref } from './theme';
import { BottomStack, ErrorBanners } from './ui/Banners';
import { Button } from './ui/components';
import { Icon } from './ui/icons';
import type { IconName } from './ui/icons';
import { downloadFile } from './ui/files';
import { backupFileName } from './db/backup';
import { lazyScreen, preloadScreens } from './lazy';

// Selten gebrauchte Seiten: erst bei Bedarf laden (siehe lazy.tsx)
const Daten = lazyScreen(() => import('./screens/mehr/Daten').then((m) => m.Daten));
const Darstellung = lazyScreen(() => import('./screens/mehr/Darstellung').then((m) => m.Darstellung));
const Modus = lazyScreen(() => import('./screens/mehr/Modus').then((m) => m.Modus));
const Einheiten = lazyScreen(() => import('./screens/mehr/Einheiten').then((m) => m.Einheiten));
const Plan = lazyScreen(() => import('./screens/mehr/Plan').then((m) => m.Plan));
const StreakSettings = lazyScreen(() => import('./screens/mehr/StreakSettings').then((m) => m.StreakSettings));
const Rekorde = lazyScreen(() => import('./screens/mehr/Rekorde').then((m) => m.Rekorde));
const TimerSettings = lazyScreen(() => import('./screens/mehr/TimerSettings').then((m) => m.TimerSettings));
const Befinden = lazyScreen(() => import('./screens/analyse/Befinden').then((m) => m.Befinden));
const Erfolge = lazyScreen(() => import('./screens/analyse/Erfolge').then((m) => m.Erfolge));
const Koerpergewicht = lazyScreen(() => import('./screens/analyse/Koerpergewicht').then((m) => m.Koerpergewicht));
const Laeufe = lazyScreen(() => import('./screens/analyse/Laeufe').then((m) => m.Laeufe));
const UebungDetail = lazyScreen(() => import('./screens/analyse/UebungDetail').then((m) => m.UebungDetail));
const Uebungen = lazyScreen(() => import('./screens/analyse/Uebungen').then((m) => m.Uebungen));
const RunDetail = lazyScreen(() => import('./screens/laeufe/RunDetail').then((m) => m.RunDetail));
const Verlauf = lazyScreen(() => import('./screens/training/Verlauf').then((m) => m.Verlauf));
const VorlageEditor = lazyScreen(() => import('./screens/training/VorlageEditor').then((m) => m.VorlageEditor));
const Vorlagen = lazyScreen(() => import('./screens/training/Vorlagen').then((m) => m.Vorlagen));
const WorkoutDetail = lazyScreen(() => import('./screens/training/WorkoutDetail').then((m) => m.WorkoutDetail));
const Monat = lazyScreen(() => import('./screens/woche/Monat').then((m) => m.Monat));
const Jahr = lazyScreen(() => import('./screens/woche/Jahr').then((m) => m.Jahr));
const Rueckblick = lazyScreen(() => import('./screens/woche/Rueckblick').then((m) => m.Rueckblick));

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
      if (second === 'jahr') return <Jahr year={third} />;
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
        // Rest der App still nachladen, wenn der Start erledigt ist
        setTimeout(preloadScreens, 1500);
      },
      (error: unknown) => setStatus({ error }),
    );
  }, []);

  // Startbild aus index.html ausblenden, sobald die App (oder eine Fehlermeldung) steht
  useEffect(() => {
    if (status === 'loading') return;
    const boot = document.getElementById('boot');
    if (!boot) return;
    boot.classList.add('is-hidden');
    setTimeout(() => boot.remove(), 300);
  }, [status]);

  if (status === 'loading') return <div class="splash" aria-busy="true" />;
  if (status !== 'ready') return <FatalScreen error={status.error} />;

  return <ReadyApp route={route} />;
}

/** Läuft ein Training, ist es von überall erreichbar; der Trainingsmodus selbst hat keine Tab-Leiste. */
function ReadyApp({ route }: { route: string[] }) {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: settings } = useQuery('settings', loadSettings);
  const active = workouts?.find((w) => w.status === 'active');
  const trainingMode = route[0] === 'training' && route[1] === 'laufend';
  const restEnabled = settings?.restEnabled ?? true;
  // Pausen-Leiste sichtbar? (Timer aus und keine Pause mehr offen → keine Leiste, Hinweise rutschen nach unten)
  const restBarShown = trainingMode && !!active && (restEnabled || !!active.rest);

  return (
    <>
      <ErrorBanners />
      <Screen route={route} />
      <RestBeeper rest={active?.rest ?? null} enabled={restEnabled} />
      <BottomStack overRestBar={restBarShown} resume={!trainingMode ? active : undefined} />
      {!trainingMode && <TabBar active={activeTab(route)} route={route} />}
    </>
  );
}
