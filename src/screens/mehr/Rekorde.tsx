import { useMemo } from 'preact/hooks';
import { useBodyweight } from '../../hooks/useBodyweight';
import { loadRuns } from '../../db/runRepo';
import { loadWorkouts } from '../../db/workoutRepo';
import { formatNumeric } from '../../domain/dates';
import { exerciseRecords, runRecords } from '../../domain/records';
import { formatKm, formatPace, paceSecPerKm } from '../../domain/runs';
import { formatClock, formatRecordSet } from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { href } from '../../router';
import { Card, Loading, PageHeader, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';

function RecordRow({ title, value, detail, link }: { title: string; value: string; detail: string; link?: string }) {
  const body = (
    <>
      <span class="record-icon">
        <Icon name="trophy" size={20} />
      </span>
      <span class="record-text">
        <strong>{title}</strong>
        <span class="pr-detail">{detail}</span>
      </span>
      <span class="pr-value">{value}</span>
    </>
  );
  return link ? (
    <a class="record-row pr-row" href={href(link)}>
      {body}
    </a>
  ) : (
    <div class="record-row pr-row">{body}</div>
  );
}

/** Persönliche Rekorde: bester Satz je Übung, schnellste 5 km und längster Lauf. */
export function Rekorde() {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: runs } = useQuery('runs', loadRuns);
  const bw = useBodyweight();
  // Körpergewichtsübungen: Körpergewicht + Zusatzgewicht
  const exercises = useMemo(() => (workouts ? exerciseRecords(bw.effective(workouts)) : []), [workouts, bw.names, bw.ready]);
  const running = useMemo(() => runRecords(runs ?? []), [runs]);
  if (!workouts || !runs || !bw.ready) return <Loading />;

  return (
    <main class="screen">
      <PageHeader title="Rekorde" back={{ path: 'mehr', label: 'Mehr' }} />
      <Section title="Läufe" footer="Schnellste 5 km: aus der Durchschnittspace eines Laufs ab 5 km.">
        <Card class="list-card">
          <RecordRow
            title="Schnellste 5 km"
            value={running.fastest5k ? formatClock(running.fastest5k.seconds) : '–'}
            detail={
              running.fastest5k
                ? `${formatPace(paceSecPerKm(running.fastest5k.run))} · ${formatKm(running.fastest5k.run.distanceKm)} · ${formatNumeric(running.fastest5k.run.date)}`
                : 'Noch kein Lauf ab 5 km'
            }
            link={running.fastest5k ? `training/lauf/${running.fastest5k.run.id}` : undefined}
          />
          <RecordRow
            title="Längster Lauf"
            value={running.longest ? formatKm(running.longest.distanceKm) : '–'}
            detail={
              running.longest
                ? `${formatPace(paceSecPerKm(running.longest))} · ${formatNumeric(running.longest.date)}`
                : 'Noch kein Lauf eingetragen'
            }
            link={running.longest ? `training/lauf/${running.longest.id}` : undefined}
          />
        </Card>
      </Section>
      <Section
        title="Übungen"
        footer="Das schwerste Gewicht zählt. Bei gleichem Gewicht gewinnen mehr Wiederholungen. Aufwärmsätze zählen nicht."
      >
        {exercises.length === 0 ? (
          <Card class="pad">
            <p class="hint">Noch keine Rekorde. Sie entstehen, sobald du ein Krafttraining mit abgehakten Sätzen beendest.</p>
          </Card>
        ) : (
          <Card class="list-card">
            {exercises.map((r) => (
              <RecordRow
                key={r.name}
                title={r.name}
                value={formatRecordSet(r.best)}
                detail={formatNumeric(r.date)}
                link={`analyse/uebung/${encodeURIComponent(r.name)}`}
              />
            ))}
          </Card>
        )}
      </Section>
    </main>
  );
}
