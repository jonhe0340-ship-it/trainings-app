import { describe, expect, it } from 'vitest';
import { addDays, isoWeekday } from './dates';
import {
  allEffects,
  confidenceOf,
  effectsFor,
  formatEffect,
  formatMinutes,
  isEarly,
  isReliable,
  saunaEffects,
  reliableCount,
  scoreBySleep,
  scoreChange,
  scoreTrend,
  topPatterns,
  twoProportions,
  welch,
} from './patterns';
import type { Effect } from './patterns';
import type { DayRow } from './wellbeing';

const ctx = { unitName: (id: string) => ({ push: 'Push', beine: 'Beine' })[id] ?? id, unitIds: ['push', 'beine'] };

function row(date: string, p: Partial<DayRow> = {}): DayRow {
  return {
    date,
    weekday: isoWeekday(date),
    sleep: null,
    mood: null,
    energy: null,
    sick: false,
    trained: false,
    unitsDone: 0,
    kraft: false,
    cardio: false,
    volume: 0,
    sets: 0,
    minutes: 0,
    runKm: 0,
    pace: null,
    records: 0,
    skipReasons: [],
    units: [],
    trainHour: null,
    score: null,
    sauna: null,
    ...p,
  };
}

/** Kleine, feste „Zufallsschwankung“ ohne Math.random – Tests bleiben gleich. */
const wobble = (i: number) => ((i * 37) % 7) / 10 - 0.3;

/**
 * 120 Tage: abwechselnd Beine (Abend) / Push (morgens) / Pause.
 * Eingebaut: nach Beine +1 h Schlaf; nach Abendtraining nicht schlechter; Energie am Tag nach Beine −1.
 */
function season(): DayRow[] {
  const rows: DayRow[] = [];
  let d = '2026-06-01';
  for (let i = 0; i < 120; i++) {
    const slot = i % 3; // 0 = Beine, 1 = Push, 2 = Pause
    const prev = rows[i - 1];
    const sleep = 7.2 + wobble(i) + (prev?.units.includes('beine') ? 1 : 0);
    const energy = Math.max(1, Math.min(5, Math.round(3.6 + wobble(i + 3) - (prev?.units.includes('beine') ? 1.2 : 0))));
    const mood = Math.max(1, Math.min(5, Math.round(3.4 + wobble(i + 5))));
    const trained = slot !== 2;
    rows.push(
      row(d, {
        sleep: Math.round(sleep * 10) / 10,
        energy,
        mood,
        trained,
        kraft: trained,
        units: slot === 0 ? ['beine'] : slot === 1 ? ['push'] : [],
        volume: trained ? 4000 + wobble(i) * 1000 : 0,
        trainHour: slot === 0 ? 19 : slot === 1 ? 8 : null,
        score: 40 + energy * 8,
      }),
    );
    d = addDays(d, 1);
  }
  return rows;
}

describe('Statistik', () => {
  it('Welch-t und Anteile', () => {
    const w = welch([5, 6, 7, 6, 5], [3, 4, 3, 4, 3]);
    expect(w.diff).toBeCloseTo(2.4);
    expect(w.t).toBeGreaterThan(4);
    expect(welch([4, 4, 4], [4, 4, 4]).t).toBe(0);
    const p = twoProportions([1, 1, 1, 1, 0], [0, 0, 1, 0, 0]);
    expect(p.diff).toBeCloseTo(0.6);
    expect(p.z).toBeGreaterThan(1.8);
  });

  it('Texte', () => {
    expect(formatMinutes(0.5)).toBe('30 min');
    expect(formatMinutes(-1.25)).toBe('1 h 15 min');
    expect(formatMinutes(2)).toBe('2 h');
    expect(formatEffect('sleep', 0.75)).toBe('+45 min');
    expect(formatEffect('score', -7.6)).toBe('−8 P.');
    expect(formatEffect('rate', 0.3)).toBe('+30 %');
    expect(formatEffect('energy', -1.04)).toBe('−1,0');
  });
});

describe('Muster finden', () => {
  const rows = season();
  const effects = allEffects(rows, ctx);
  const byId = (id: string) => effects.find((e) => e.id === id);

  it('findet das eingebaute Schlaf-Muster nach Beine', () => {
    const e = byId('schlaf-einheit-beine')!;
    expect(e.effect).toBeGreaterThan(0.7);
    expect(isReliable(e)).toBe(true);
    expect(e.text).toMatch(/^Nach Beine-Tagen schläfst du (\d+ min|1 h( \d+ min)?) länger als nach Pausentagen\.$/);
  });

  it('findet weniger Energie am Tag nach Beine', () => {
    const e = byId('energy-nach-beine')!;
    expect(e.effect).toBeLessThan(-0.8);
    expect(isReliable(e)).toBe(true);
    expect(e.text).toMatch(/^Am Tag nach Beine ist deine Energie \d,\d niedriger als nach einem Pausentag\.$/);
  });

  it('erfindet nichts: Stimmung hat kein Muster eingebaut', () => {
    const moodHits = effects.filter((e) => e.kind === 'mood' && isReliable(e) && e.family.startsWith('befinden-nach'));
    expect(moodHits).toEqual([]);
  });

  it('Top-Liste: höchstens 5, je Familie eins, je Thema möglichst höchstens 2', () => {
    const top = topPatterns(effects);
    expect(top.length).toBeGreaterThan(0);
    expect(top.length).toBeLessThanOrEqual(5);
    expect(new Set(top.map((p) => p.family)).size).toBe(top.length);
    expect(top.every(isReliable)).toBe(true);
    expect(reliableCount(effects)).toBeGreaterThanOrEqual(top.length);
    expect(topPatterns(effects, 2)).toHaveLength(2);
  });

  it('3 Tage → noch keine Muster', () => {
    expect(topPatterns(allEffects(season().slice(0, 3), ctx))).toEqual([]);
  });

  it('nach gut einer Woche: erste Eindrücke, ausdrücklich als solche markiert', () => {
    const week = season().slice(0, 9);
    expect(isEarly(week)).toBe(true);
    const list = topPatterns(allEffects(week, ctx));
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => p.confidence === 'eindruck')).toBe(true);
    // Ab 3 Wochen gelten wieder die strengen Regeln
    const later = season().slice(0, 30);
    expect(isEarly(later)).toBe(false);
    expect(topPatterns(allEffects(later, ctx)).some((p) => p.confidence === 'eindruck')).toBe(false);
  });

  it('Frühphase: gleiche Werte in kleinen Gruppen wirken nicht übertrieben sicher', () => {
    // Je Gruppe identische Werte → eigene Streuung 0; trotzdem kein riesiger z-Wert
    let d = '2026-06-01';
    const rows: DayRow[] = [];
    for (let i = 0; i < 8; i++) {
      const trained = i % 2 === 0;
      rows.push(row(d, { trained, units: trained ? ['push'] : [], mood: trained ? 4 : 3, energy: 3, sleep: 7 }));
      d = addDays(d, 1);
    }
    const e = allEffects(rows, ctx).find((x) => x.id === 'mood-am-trainingstag')!;
    expect(e.early).toBe(true);
    expect(e.z).toBeLessThan(5);
  });

  it('Kranktage zählen weder als Training noch als Pause', () => {
    const rows2 = season().map((r, i) => (i % 3 === 2 ? { ...r, sick: true } : r));
    // Ohne Pausentage gibt es keinen Vergleich „nach Beine vs. nach Pause“.
    expect(allEffects(rows2, ctx).find((e) => e.id === 'schlaf-einheit-beine')).toBeUndefined();
  });

  it('Sicherheit', () => {
    const base: Effect = { id: 'x', family: 'x', topic: 'schlaf', kind: 'sleep', label: '', effect: 1, a: 0, b: 0, nA: 20, nB: 20, z: 3.5, text: '' };
    expect(confidenceOf(base)).toBe('deutlich');
    expect(confidenceOf({ ...base, z: 2.2 })).toBe('wahrscheinlich');
    expect(confidenceOf({ ...base, nA: 6 })).toBe('hinweis');
  });

  it('Diagramm-Auswahl nach Größe', () => {
    const sleepEffects = effectsFor(effects, (e) => e.kind === 'sleep', 3);
    expect(sleepEffects).toHaveLength(3);
    expect(sleepEffects.map((e) => e.id)).toContain('schlaf-einheit-beine');
    expect(Math.abs(sleepEffects[0].effect)).toBeGreaterThanOrEqual(Math.abs(sleepEffects[2].effect));
  });
});

describe('Befindens-Wert über die Zeit', () => {
  it('je Schlafdauer, gleitender Schnitt, Veränderung', () => {
    const rows = [row('2026-01-01', { sleep: 5, score: 30 }), row('2026-01-02', { sleep: 8.5, score: 80 }), row('2026-01-03', { sleep: 8.2, score: 70 })];
    const buckets = scoreBySleep(rows);
    expect(buckets.find((b) => b.label === '< 6 h')).toEqual({ label: '< 6 h', avg: 30, n: 1 });
    expect(buckets.find((b) => b.label === '8–9 h')).toEqual({ label: '8–9 h', avg: 75, n: 2 });
    expect(scoreTrend(rows).map((p) => p.avg7)).toEqual([null, null, 60]);

    const long = Array.from({ length: 60 }, (_, i) => row(addDays('2026-01-01', i), { score: i < 30 ? 50 : 62 }));
    expect(scoreChange(long)).toEqual({ recent: 62, before: 50, diff: 12 });
    expect(scoreChange(long.slice(0, 40))).toBeNull();
  });
});

describe('Verzerrungen herausrechnen', () => {
  it('Wochenende: Pausentag vor langem Sonntagsschlaf macht Training nicht schlechter', () => {
    // Training Mo–Fr, Pause Sa. Schlaf: Sa/So-Nächte +1 h, sonst gleich – Training selbst ändert nichts.
    const rows: DayRow[] = [];
    let d = '2026-06-01'; // Montag
    for (let i = 0; i < 84; i++) {
      const wd = isoWeekday(d);
      const trained = wd <= 5 || wd === 7;
      rows.push(row(d, { trained, units: trained ? ['push'] : [], sleep: 7 + (wd >= 6 ? 1 : 0) + wobble(i) / 3 }));
      d = addDays(d, 1);
    }
    const e = allEffects(rows, ctx).find((x) => x.id === 'schlaf-nach-training');
    // Ohne Trennung wären es rund −1 h; bereinigt bleibt kaum etwas.
    if (e) expect(Math.abs(e.effect)).toBeLessThan(0.25);
  });

  it('Einheiten am selben Tag: nur die mit dem größeren Unterschied bleibt', () => {
    const rows = season().map((r) => (r.units.includes('beine') ? { ...r, units: ['beine', 'push'] } : r));
    const ids = allEffects(rows, ctx).map((e) => e.id);
    // push kommt jetzt immer mit beine (und an eigenen Tagen) vor; der Beine-Effekt ist größer.
    expect(ids).toContain('schlaf-einheit-beine');
  });
});

describe('Fehler aus der Prüfung', () => {
  function weeks(make: (i: number, wd: number) => Partial<DayRow>, days = 70): DayRow[] {
    const rows: DayRow[] = [];
    let d = '2026-06-01';
    for (let i = 0; i < days; i++) {
      rows.push(row(d, make(i, isoWeekday(d))));
      d = addDays(d, 1);
    }
    return rows;
  }

  it('Prozent-Sätze bleiben zwischen 0 und 100 %', () => {
    // Unter der Woche: viel Energie oft übersprungen, wenig Energie trainiert; am Wochenende alles trainiert
    const rows = weeks((i, wd) => {
      const high = i % 2 === 0;
      const trained = wd >= 6 ? true : !high || i % 6 !== 0;
      return { energy: high ? 5 : 1, trained, units: trained ? ['push'] : [], skipReasons: trained ? [] : ['muede'] };
    });
    for (const e of allEffects(rows, ctx).filter((x) => x.kind === 'rate')) {
      for (const m of e.text.matchAll(/(\d+) %/g)) expect(Number(m[1])).toBeLessThanOrEqual(100);
    }
  });

  it('10 von 10 gegen 7 von 10 gilt nicht schon als sicher', () => {
    const rows = weeks((i) => {
      const high = i < 10;
      const trained = high || i % 10 < 7;
      return { energy: high ? 5 : 1, trained, units: trained ? ['push'] : [], skipReasons: trained ? [] : ['muede'] };
    }, 20);
    const e = allEffects(rows, { ...ctx, early: false }).find((x) => x.id.startsWith('training-energie'));
    expect(e).toBeDefined();
    expect(isReliable(e!)).toBe(false);
  });

  it('Frühphase kommt aus dem Aufrufer, nicht nur aus dem Zeitraum', () => {
    const rows = season().slice(0, 9);
    expect(allEffects(rows, { ...ctx, early: false }).some((e) => e.early)).toBe(false);
  });
});

describe('Sauna', () => {
  /** 90 Tage, jeden 4. Tag Sauna; danach `bonus` Stunden mehr Schlaf. */
  const saunaSeason = (bonus: number) => {
    const rows: DayRow[] = [];
    let d = '2026-06-01';
    for (let i = 0; i < 90; i++) {
      const after = rows[i - 1]?.sauna === true;
      rows.push(row(d, { sleep: 7.2 + wobble(i) + (after ? bonus : 0), mood: 3, energy: 3, score: 60 + wobble(i) * 10, sauna: i % 4 === 0 }));
      d = addDays(d, 1);
    }
    return rows;
  };

  it('findet längeren Schlaf nach Saunatagen und schreibt ihn als Satz', () => {
    const effects = allEffects(saunaSeason(0.8), ctx);
    const sleep = saunaEffects(effects).find((e) => e.kind === 'sleep')!;
    expect(sleep.effect).toBeGreaterThan(0.6);
    expect(isReliable(sleep)).toBe(true);
    expect(sleep.text).toMatch(/^Nach Saunatagen schläfst du \d+ min länger als nach Tagen ohne Sauna\.$/);
    expect(topPatterns(effects).some((p) => p.id === 'sauna-sleep')).toBe(true);
  });

  it('behauptet nichts, wenn die Sauna nichts ändert, und schweigt ohne Einträge', () => {
    expect(saunaEffects(allEffects(saunaSeason(0), ctx)).filter(isReliable)).toEqual([]);
    expect(saunaEffects(allEffects(season(), ctx))).toEqual([]);
  });
});
