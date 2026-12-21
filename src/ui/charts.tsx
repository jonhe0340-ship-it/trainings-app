// Selbst gezeichnete SVG-Diagramme (Linie und Balken) – ohne Bibliotheken.
// Gezeichnet wird in echten Pixeln der gemessenen Containerbreite, damit die
// Schrift scharf und unverzerrt bleibt. Farben kommen nur aus Design-Tokens.
import type { JSX } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import { nearestIndex, niceScale, project } from './chartMath';

export interface LinePoint {
  x: number; // Zeitpunkt in ms (Zeitachse ist proportional)
  y: number;
  label: string; // z. B. "17. Dez. 2026"
  valueText: string; // z. B. "62,5 kg"
}

export interface Bar {
  key: string;
  label: string; // kurz, unter dem Balken, z. B. "14.12."
  title: string; // lang, für die Anzeige, z. B. "Woche ab 14. Dez."
  value: number;
  valueText: string;
}

const FALLBACK_WIDTH = 342;
const CHAR_PX = 6.8; // grobe Zeichenbreite bei Schrift 12px (siehe charts.css) für Platzberechnungen

/** Misst die Breite eines Elements per ResizeObserver (Fallback 342 px). */
function useWidth(): [(el: HTMLDivElement | null) => void, number] {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, width > 0 ? width : FALLBACK_WIDTH];
}

/** Auswahl-Zustand: standardmäßig der letzte Eintrag; Tastatursteuerung. */
function useSelection(count: number) {
  const [picked, setPicked] = useState<number | null>(null);
  // Bei geänderter Datenmenge wieder den letzten Eintrag zeigen
  useEffect(() => setPicked(null), [count]);
  const selected = picked === null || picked >= count ? count - 1 : picked;

  const onKeyDown = (e: KeyboardEvent) => {
    if (count === 0) return;
    let next = selected;
    if (e.key === 'ArrowLeft') next = Math.max(0, selected - 1);
    else if (e.key === 'ArrowRight') next = Math.min(count - 1, selected + 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = count - 1;
    else return;
    e.preventDefault();
    setPicked(next);
  };
  return { selected, setPicked, onKeyDown };
}

/** Kürzt Text auf eine Pixelbreite (grob geschätzt). */
function fit(text: string, maxPx: number): string {
  const maxChars = Math.max(3, Math.floor(maxPx / CHAR_PX));
  return text.length <= maxChars ? text : text.slice(0, maxChars - 1).trimEnd() + '…';
}

/** Breite der linken Achse aus den längsten Tick-Beschriftungen. */
function axisWidth(labels: string[]): number {
  const longest = labels.reduce((m, l) => Math.max(m, l.length), 0);
  return Math.max(24, Math.ceil(longest * CHAR_PX) + 10);
}

function Empty(props: { text: string; height: number }) {
  return (
    <figure class="chart">
      <div class="chart-empty-box" style={{ height: `${props.height}px` }}>
        <p class="chart-empty">{props.text}</p>
      </div>
    </figure>
  );
}

function Readout(props: { value: string; label: string }) {
  return (
    <p class="chart-readout" aria-live="polite">
      <span class="chart-readout-value">{props.value}</span>
      <span class="chart-readout-label">{props.label}</span>
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Liniendiagramm                                                      */
/* ------------------------------------------------------------------ */

export function LineChart(props: {
  points: readonly LinePoint[];
  ariaLabel: string;
  formatTick: (v: number) => string;
  invert?: boolean;
  zero?: boolean;
  /** Mindestspanne der y-Achse, damit kleine Schwankungen nicht wie große Sprünge aussehen. */
  minSpan?: number;
  emptyText?: string;
  height?: number;
}): JSX.Element {
  const { points, ariaLabel, formatTick, invert = false, zero = false } = props;
  const height = props.height ?? 200;
  const [measure, width] = useWidth();
  const { selected, setPicked, onKeyDown } = useSelection(points.length);
  const gradId = `chart-grad-${useId()}`;

  if (points.length === 0) return <Empty text={props.emptyText ?? 'Noch keine Daten'} height={height} />;

  // y-Skala
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const p of points) {
    yMin = Math.min(yMin, p.y);
    yMax = Math.max(yMax, p.y);
  }
  const span = props.minSpan ?? 0;
  if (yMax - yMin < span) {
    const mid = (yMin + yMax) / 2;
    yMin = mid - span / 2;
    yMax = mid + span / 2;
  }
  const scale = niceScale(yMin, yMax, { zero });
  const tickLabels = scale.ticks.map(formatTick);

  // Ränder: links Achse, unten Datumsbeschriftung, rechts/oben Platz für den Halo
  const left = axisWidth(tickLabels);
  const right = 16; // Platz für den Ring des ausgewählten Punkts am rechten Rand
  const top = 10;
  const bottom = 26;
  const plotW = Math.max(10, width - left - right);
  const baseY = height - bottom;

  // Bei invert liegt der kleinste Wert oben
  const toY = (v: number) =>
    invert ? project(v, scale.min, scale.max, top, baseY) : project(v, scale.min, scale.max, baseY, top);
  const firstX = points[0].x;
  const lastX = points[points.length - 1].x;
  const toX = (v: number) => project(v, firstX, lastX, left, left + plotW); // gleiche x → Mitte

  const xs = points.map((p) => toX(p.x));
  const ys = points.map((p) => toY(p.y));
  const line = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ');
  const area =
    points.length > 1 && !invert
      ? `${line} L${xs[xs.length - 1].toFixed(1)},${baseY} L${xs[0].toFixed(1)},${baseY} Z`
      : null;
  // Liegen Punkte zu dicht, nur Linie + ausgewählten Punkt zeichnen
  const showDots = points.length === 1 || plotW / (points.length - 1) >= 10;

  const onPointerDown = (e: PointerEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = nearestIndex(xs, e.clientX - rect.left);
    if (i >= 0) setPicked(i);
  };

  const sel = points[selected];
  const selX = xs[selected];
  const selY = ys[selected];
  const half = plotW / 2 - 4;

  return (
    <figure class="chart">
      <Readout value={sel.valueText} label={sel.label} />
      <div
        class="chart-plot"
        ref={measure}
        tabIndex={0}
        role="group"
        aria-label={ariaLabel}
        onPointerDown={onPointerDown}
        // Mit dem Finger seitlich über das Diagramm fahren zeigt die Werte nacheinander.
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' || e.buttons) onPointerDown(e);
        }}
        onKeyDown={onKeyDown}
        style={{ height: `${height}px` }}
      >
        <svg class="chart-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {area && (
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="var(--accent)" stop-opacity="0.12" />
                <stop offset="1" stop-color="var(--accent)" stop-opacity="0" />
              </linearGradient>
            </defs>
          )}

          {/* Gitter und y-Achse */}
          {scale.ticks.map((t, i) => {
            const y = Math.round(toY(t)) + 0.5;
            return (
              <g key={t}>
                <line class="chart-grid" x1={left} x2={left + plotW} y1={y} y2={y} />
                <text class="chart-tick" x={left - 8} y={y} text-anchor="end" dominant-baseline="middle">
                  {tickLabels[i]}
                </text>
              </g>
            );
          })}

          {/* x-Achse: erstes und letztes Datum */}
          {points.length === 1 ? (
            <text class="chart-tick" x={xs[0]} y={height - 6} text-anchor="middle">
              {fit(points[0].label, plotW)}
            </text>
          ) : (
            <>
              <text class="chart-tick" x={left} y={height - 6} text-anchor="start">
                {fit(points[0].label, half)}
              </text>
              <text class="chart-tick" x={left + plotW} y={height - 6} text-anchor="end">
                {fit(points[points.length - 1].label, half)}
              </text>
            </>
          )}

          {area && <path class="chart-area" d={area} fill={`url(#${gradId})`} />}

          {/* Senkrechte Hilfslinie am ausgewählten Punkt */}
          <line class="chart-guide" x1={selX} x2={selX} y1={top} y2={baseY} />

          {points.length > 1 && <path class="chart-line" d={line} />}

          {showDots &&
            points.map((_, i) =>
              i === selected ? null : (
                <circle key={i} class="chart-point" data-index={i} cx={xs[i]} cy={ys[i]} r={3.5} />
              ),
            )}

          {/* Ausgewählter Punkt mit Halo */}
          <circle class="chart-halo" cx={selX} cy={selY} r={11} />
          <circle class="chart-point is-selected" data-index={selected} cx={selX} cy={selY} r={6} />
        </svg>
      </div>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* Balkendiagramm                                                      */
/* ------------------------------------------------------------------ */

export function BarChart(props: {
  bars: readonly Bar[];
  ariaLabel: string;
  formatTick: (v: number) => string;
  emptyText?: string;
  height?: number;
}): JSX.Element {
  const { bars, ariaLabel, formatTick } = props;
  const height = props.height ?? 180;
  const [measure, width] = useWidth();
  const { selected, setPicked, onKeyDown } = useSelection(bars.length);
  const clipId = `chart-clip-${useId()}`;

  if (bars.length === 0) return <Empty text={props.emptyText ?? 'Noch keine Daten'} height={height} />;

  const maxV = bars.reduce((m, b) => Math.max(m, b.value), 0);
  const scale = niceScale(0, maxV, { zero: true });
  const tickLabels = scale.ticks.map(formatTick);

  const left = axisWidth(tickLabels);
  const right = 4;
  const top = 10;
  const bottom = 24;
  const plotW = Math.max(10, width - left - right);
  const baseY = height - bottom;
  const toY = (v: number) => project(v, scale.min, scale.max, baseY, top);

  // Jeder Balken bekommt einen gleich breiten Streifen („Slot“)
  const slot = plotW / bars.length;
  const barW = Math.max(2, Math.min(slot * 0.62, 40));
  const radius = Math.min(4, barW / 2);
  // Nur jede n-te Beschriftung, damit nichts überlappt (der letzte Balken immer)
  const labelEvery = Math.max(1, Math.ceil(34 / slot));

  const onClick = (e: MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.floor((e.clientX - rect.left - left) / slot);
    setPicked(Math.max(0, Math.min(bars.length - 1, i)));
  };

  const sel = bars[selected];

  return (
    <figure class="chart">
      <Readout value={sel.valueText} label={sel.title} />
      <div
        class="chart-plot"
        ref={measure}
        tabIndex={0}
        role="group"
        aria-label={ariaLabel}
        onClick={onClick}
        onKeyDown={onKeyDown}
        style={{ height: `${height}px` }}
      >
        <svg class="chart-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {/* Clip an der Grundlinie: so sind nur die oberen Ecken gerundet */}
          <defs>
            <clipPath id={clipId}>
              <rect x={0} y={0} width={width} height={baseY} />
            </clipPath>
          </defs>

          {scale.ticks.map((t, i) => {
            const y = Math.round(toY(t)) + 0.5;
            return (
              <g key={t}>
                <line class="chart-grid" x1={left} x2={left + plotW} y1={y} y2={y} />
                <text class="chart-tick" x={left - 8} y={y} text-anchor="end" dominant-baseline="middle">
                  {tickLabels[i]}
                </text>
              </g>
            );
          })}

          <g clip-path={`url(#${clipId})`}>
            {bars.map((b, i) => {
              const cx = left + slot * (i + 0.5);
              const x = cx - barW / 2;
              const cls = `chart-bar${i === selected ? ' is-selected' : ''}`;
              if (b.value <= 0) {
                // Wert 0: dezenter Strich, damit die Woche sichtbar bleibt
                return (
                  <rect key={b.key} class={`${cls} is-zero`} data-index={i} x={x} y={baseY - 2} width={barW} height={2} />
                );
              }
              const y = toY(b.value);
              return (
                <rect
                  key={b.key}
                  class={cls}
                  data-index={i}
                  x={x}
                  y={y}
                  width={barW}
                  height={baseY - y + radius}
                  rx={radius}
                  ry={radius}
                />
              );
            })}
          </g>

          {bars.map((b, i) =>
            (bars.length - 1 - i) % labelEvery === 0 ? (
              <text
                key={b.key}
                class={`chart-tick${i === selected ? ' is-selected' : ''}`}
                x={left + slot * (i + 0.5)}
                y={height - 6}
                text-anchor="middle"
              >
                {fit(b.label, slot * labelEvery - 4)}
              </text>
            ) : null,
          )}
        </svg>
      </div>
    </figure>
  );
}
