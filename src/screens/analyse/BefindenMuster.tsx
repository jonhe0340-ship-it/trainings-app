import { formatLong } from '../../domain/dates';
import { CONFIDENCE_LABELS, EARLY_DAYS, EARLY_MIN_GROUP, effectsFor, formatEffect, isReliable, MIN_EFFECT } from '../../domain/patterns';
import type { Effect, Pattern, PatternTopic } from '../../domain/patterns';
import type { DateKey } from '../../domain/types';
import { BarChart, LineChart } from '../../ui/charts';
import { Card, Section } from '../../ui/components';
import { Icon } from '../../ui/icons';
import type { IconName } from '../../ui/icons';

/*
 * Neue Befinden-Analyse: wichtigste Muster als Sätze, Befindens-Wert über die Zeit
 * und Diagramme, was auf Schlaf, Training und den Tag danach wirkt.
 */

const TOPIC: Record<PatternTopic, { label: string; icon: IconName }> = {
  schlaf: { label: 'Schlaf', icon: 'moon' },
  training: { label: 'Training', icon: 'training' },
  befinden: { label: 'Befinden', icon: 'heute' },
};

/* ---------- Muster in Sätzen ---------- */

export function Patterns({ list, found, rated, early }: { list: readonly Pattern[]; found: number; rated: number; early: boolean }) {
  return (
    <Section
      title="Deine Muster"
      footer={
        early
          ? 'Erste Eindrücke aus wenigen Tagen – vieles davon kann noch Zufall sein. Mit jeder Woche wird es genauer. Ein Zusammenhang heißt nicht, dass das eine das andere verursacht.'
          : 'Nur Muster, die kaum Zufall sein dürften. Ein Zusammenhang heißt nicht, dass das eine das andere verursacht.'
      }
    >
      {list.length === 0 ? (
        <Card class="pad bf-note">
          <p>
            {early
              ? `Noch keine Muster. Erste Eindrücke gibt es nach etwa einer Woche mit Bewertungen (mindestens ${EARLY_MIN_GROUP} passende Tage je Gruppe), genauer wird es ab 2–3 Wochen.`
              : 'Gerade keine Muster, die sicher genug sind.'}{' '}
            Bisher bewertet: {rated} {rated === 1 ? 'Tag' : 'Tage'}.
          </p>
        </Card>
      ) : (
        <Card class="pt-card">
          {early && (
            <p class="pt-early">
              Erster Eindruck aus {rated} {rated === 1 ? 'Tag' : 'Tagen'} – noch ungenau. Ab {EARLY_DAYS} Tagen werden die Muster strenger
              geprüft.
            </p>
          )}
          <ul class="pt-list">
            {list.map((p) => (
              <li class="pt-item" key={p.id}>
                <span class={`pt-icon pt-${p.topic}`} aria-hidden="true">
                  <Icon name={TOPIC[p.topic].icon} size={18} />
                </span>
                <span class="pt-body">
                  <span class="pt-text">{p.text}</span>
                  <span class="pt-meta">
                    <span class={`pt-conf pt-conf-${p.confidence}`}>{CONFIDENCE_LABELS[p.confidence]}</span>
                    <span>
                      {p.nA} + {p.nB} Tage
                    </span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {found > list.length && (
            <p class="pt-more">
              {list.length} von {found} gefundenen Mustern – die deutlichsten.
            </p>
          )}
        </Card>
      )}
    </Section>
  );
}

/* ---------- Befindens-Wert über die Zeit ---------- */

const fmtInt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

export function ScoreHistory({
  trend,
  change,
  today,
}: {
  trend: ReadonlyArray<{ date: DateKey; score: number; avg7: number | null }>;
  change: { recent: number; before: number; diff: number } | null;
  today: DateKey;
}) {
  const avg = trend.length ? trend.reduce((s, p) => s + p.score, 0) / trend.length : null;
  const points = trend.map((p) => ({
    x: Date.parse(`${p.date}T12:00:00`),
    y: p.avg7 ?? p.score,
    label: formatLong(p.date, today),
    valueText: `${p.score} Punkte${p.avg7 !== null ? ` · 7-Tage-Schnitt ${fmtInt.format(p.avg7)}` : ''}`,
  }));
  return (
    <Section title="Befinden-Wert" footer="Linie = Schnitt der letzten 7 Tage (1–100). Tippe in das Diagramm für einen Tag.">
      <Card class="pad">
        <div class="pt-score-head">
          <span class="pt-score-big">{avg !== null ? fmtInt.format(avg) : '–'}</span>
          <span class="pt-score-sub">
            Schnitt im Zeitraum
            {change && Math.abs(change.diff) >= 2 && (
              <span class={change.diff > 0 ? 'pt-up' : 'pt-down'}>
                {' · '}letzte 30 Tage {change.diff > 0 ? '+' : '−'}
                {fmtInt.format(Math.abs(change.diff))} Punkte
              </span>
            )}
          </span>
        </div>
        <LineChart
          points={points}
          ariaLabel="Verlauf Befinden-Wert"
          formatTick={(v) => fmtInt.format(v)}
          minSpan={20}
          height={170}
          emptyText="Noch keine Tage mit Schlaf, Stimmung und Energie."
        />
      </Card>
    </Section>
  );
}

/* ---------- Wirkungen als Balken ---------- */

function EffectChart({ effects, ariaLabel }: { effects: readonly Effect[]; ariaLabel: string }) {
  if (effects.length === 0) return <p class="hint pad">Noch zu wenig Tage für einen Vergleich.</p>;
  // Gleiche Skala für alle Balken eines Diagramms, gemessen an der „spürbaren“ Größe.
  const max = Math.max(...effects.map((e) => Math.abs(e.effect) / MIN_EFFECT[e.kind]), 1);
  return (
    <ul class="ef-list" aria-label={ariaLabel}>
      {effects.map((e) => {
        const share = (Math.abs(e.effect) / MIN_EFFECT[e.kind] / max) * 50;
        const sure = isReliable(e);
        return (
          <li class={`ef-row${sure ? '' : ' is-unsure'}`} key={e.id}>
            <span class="ef-label">{e.label}</span>
            <span class="ef-track" aria-hidden="true">
              <span class="ef-axis" />
              <span
                class={`ef-bar ${(e.kind === 'pace' ? e.effect <= 0 : e.effect >= 0) ? 'is-pos' : 'is-neg'}`}
                style={e.effect >= 0 ? { left: '50%', width: `${share}%` } : { right: '50%', width: `${share}%` }}
              />
            </span>
            <span class="ef-value">
              {formatEffect(e.kind, e.effect)}
              {!sure && <span class="visually-hidden"> (noch unsicher)</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function SleepDrivers({ effects }: { effects: readonly Effect[] }) {
  const list = effectsFor(effects, (e) => e.kind === 'sleep');
  return (
    <Section title="Was wirkt auf deinen Schlaf?" footer="Längerer (+) oder kürzerer (−) Schlaf in der Nacht danach, verglichen mit der jeweiligen Gegengruppe. Blasse Balken: noch unsicher.">
      <Card class="pad">
        <EffectChart effects={list} ariaLabel="Wirkungen auf den Schlaf" />
      </Card>
    </Section>
  );
}

export function TrainingDrivers({ effects }: { effects: readonly Effect[] }) {
  const rate = effectsFor(effects, (e) => e.topic === 'training' && e.kind === 'rate' && e.id !== 'rekord-schlaf', 6);
  const volume = effectsFor(effects, (e) => e.kind === 'volume' || e.kind === 'pace', 4);
  return (
    <Section title="Was wirkt auf dein Training?" footer="Wie oft du an Tagen mit Training wirklich trainierst (Prozentpunkte) und wie viel du bewegst, je nach Schlaf, Energie, Stimmung und Pausen. Blasse Balken: noch unsicher.">
      <Card class="pad">
        <h3 class="bf-sub">Wie oft du geplantes Training durchziehst</h3>
        <EffectChart effects={rate} ariaLabel="Wirkungen darauf, wie oft du trainierst" />
        {volume.length > 0 && (
          <>
            <h3 class="bf-sub ef-sub">Wie stark: Volumen und Pace</h3>
            <EffectChart effects={volume} ariaLabel="Wirkungen auf Volumen und Pace" />
          </>
        )}
      </Card>
    </Section>
  );
}

export function NextDay({ effects }: { effects: readonly Effect[] }) {
  const list = effectsFor(effects, (e) => e.kind === 'score' && e.id.startsWith('score-nach-'), 8);
  return (
    <Section title="Wie geht's dir am Tag danach?" footer="Befinden-Wert am Folgetag im Vergleich zu einem Tag nach einer Pause (in Punkten). Blasse Balken: noch unsicher.">
      <Card class="pad">
        <EffectChart effects={list} ariaLabel="Befinden am Tag nach einem Training" />
      </Card>
    </Section>
  );
}

export function ScoreBySleep({ buckets }: { buckets: ReadonlyArray<{ label: string; avg: number | null; n: number }> }) {
  const bars = buckets
    .filter((b) => b.avg !== null)
    .map((b) => ({ key: b.label, label: b.label.replace(' h', ''), title: `${b.label} Schlaf · ${b.n} Tage`, value: b.avg!, valueText: `${fmtInt.format(b.avg!)} Punkte` }));
  return (
    <Section title="Befinden je Schlafdauer" footer="Durchschnittlicher Befinden-Wert nach Stunden Schlaf in der Nacht davor.">
      <Card class="pad">
        <BarChart bars={bars} ariaLabel="Befinden-Wert je Schlafdauer" formatTick={(v) => fmtInt.format(v)} height={170} emptyText="Noch keine Tage mit Schlaf, Stimmung und Energie." />
      </Card>
    </Section>
  );
}

