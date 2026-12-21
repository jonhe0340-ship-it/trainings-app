import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Startet die App zu einem festen Zeitpunkt (lokale Zeit Europe/Berlin). */
export async function openAt(page: Page, isoLocal: string, path = '#/heute'): Promise<void> {
  await page.clock.setFixedTime(new Date(`${isoLocal}+01:00`));
  await page.goto(`/${path}`);
  await expect(page.locator('main.screen')).toBeVisible();
}

/**
 * Setzt „Zählung beginnt am“ (Mehr › Streaks). Tage davor haben keinen Plan mehr – Tests, die
 * vergangene Plantage ansehen, brauchen ein früheres Startdatum als den Testtag.
 */
export async function countFrom(page: Page, date: string): Promise<void> {
  const back = new URL(page.url()).hash || '#/heute';
  await page.goto('/#/mehr/streaks');
  await page.getByLabel('Startdatum').fill(date);
  const [y, m, d] = date.split('-');
  await expect(page.getByText(`Aktuell: ${d}.${m}.${y}`)).toBeVisible();
  await page.goto(`/${back}`);
  await expect(page.locator('main.screen')).toBeVisible();
}

export function unitRow(page: Page, unitId: string) {
  return page.locator(`li.unit-row[data-unit="${unitId}"]`);
}

/**
 * Einheit abhaken. Läufe per Kreis; Kraft-Einheiten haben keinen Abhak-Kreis mehr (erledigt durch
 * ein beendetes Training) – dort trägt der Test den Haken direkt in die Datenbank ein und lädt neu.
 */
export async function check(page: Page, name: string): Promise<void> {
  const button = page.getByRole('button', { name: `${name} abhaken`, exact: true });
  const row = page.locator('li.unit-row').filter({ has: page.locator('.unit-name span', { hasText: name }) }).first();
  await expect(row).toBeVisible();
  if (await button.count()) {
    await button.click();
    await expect(page.getByRole('button', { name: `${name}: Abhaken zurücknehmen` })).toBeVisible();
    return;
  }
  const unitId = (await row.getAttribute('data-unit'))!;
  await page.evaluate(async (unit) => {
    const now = Date.now();
    const d = new Date(now);
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const date = /(\d{4}-\d{2}-\d{2})/.exec(location.hash)?.[1] ?? today;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('trainings-app');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction('entries', 'readwrite');
    const store = tx.objectStore('entries');
    const q = store.index('dateUnit').getKey([date, unit]);
    q.onsuccess = () => {
      if (q.result !== undefined) store.delete(q.result);
      store.put({ id: `check-${date}-${unit}`, date, unitTypeId: unit, status: 'done', at: now, createdAt: now, updatedAt: now });
    };
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, unitId);
  await page.reload();
  await expect(unitRow(page, unitId)).toContainText('Erledigt');
}

/** Kraft-Einheit: im ⋯-Menü „Abhaken zurücknehmen“ bzw. „Training löschen“ bestätigen. */
export async function uncheckKraft(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: `${name}: Optionen` }).click();
  await page.getByRole('dialog', { name }).getByRole('button', { name: /^(Abhaken zurücknehmen|Training löschen)$/ }).click();
  await page.getByRole('dialog', { name: `${name} löschen?` }).getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function skip(page: Page, name: string, reason: string, note?: string): Promise<void> {
  const direct = page.getByRole('button', { name: `${name} überspringen`, exact: true });
  const menu = page.getByRole('button', { name: `${name}: Optionen` });
  await expect(direct.or(menu).first()).toBeVisible();
  if (await direct.count()) await direct.click();
  else {
    // Kraft-Einheiten: über das ⋯-Menü
    await page.getByRole('button', { name: `${name}: Optionen` }).click();
    await page.getByRole('dialog', { name }).getByRole('button', { name: /^Überspringen/ }).click();
  }
  const dialog = page.getByRole('dialog', { name: `${name} überspringen` });
  await dialog.getByText(reason, { exact: true }).click();
  if (note) await dialog.getByRole('textbox').fill(note);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
}

/**
 * Sucht zu kleine Touch-Ziele (< 44 px) und Eingabefelder mit Schrift < 16 px (iOS zoomt sonst hinein).
 * Liefert eine Liste der Probleme; leer = alles gut.
 */
export async function touchProblems(page: Page): Promise<string[]> {
  // Erst messen, wenn Animationen (z. B. der „Plopp“ beim Abhaken) fertig sind – sonst zählt die Zwischengröße.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  return page.evaluate(() => {
    const out: string[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('.visually-hidden');
    };
    const targets = 'button, a[href], [role="radio"], label.reason-option, label.pick-row, label.swatch';
    for (const el of document.querySelectorAll(targets)) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) out.push(`${el.tagName} "${el.textContent?.trim()}" ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    for (const el of document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), textarea, select')) {
      if (!visible(el)) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) out.push(`${el.tagName} Schrift ${size}px`);
    }
    return out;
  });
}

/** Übung für `seedWorkouts`: Name und Sätze als [kg, Wdh] (kg `null` = Körpergewicht). */
export type SeedExercise = [string, Array<[number | null, number]>];

/**
 * Legt abgeschlossene Trainings direkt in der Datenbank an (die App muss schon offen sein)
 * und lädt neu. Für Analyse-Tests mit Verlauf über viele Wochen.
 */
export async function seedWorkouts(page: Page, workouts: Array<{ date: string; unit?: string; title?: string; exercises: SeedExercise[] }>): Promise<void> {
  await page.evaluate(async (list) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('trainings-app');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction(['workouts', 'entries'], 'readwrite');
    list.forEach((w, i) => {
      const startedAt = new Date(`${w.date}T18:00:00+01:00`).getTime();
      const id = `seed-${i}-${w.date}`;
      const unit = w.unit ?? 'push';
      tx.objectStore('workouts').put({
        id,
        date: w.date,
        unitTypeId: unit,
        templateId: null,
        title: w.title ?? 'Push A',
        status: 'done',
        startedAt,
        endedAt: startedAt + 50 * 60_000,
        rest: null,
        exercises: w.exercises.map(([name, sets], j) => ({
          id: `${id}-${j}`,
          name,
          sets: sets.map(([kg, reps]) => ({ kg, reps, warmup: false, done: true })),
        })),
        createdAt: startedAt,
        updatedAt: startedAt,
      });
      tx.objectStore('entries').put({
        id: `entry-${id}`,
        date: w.date,
        unitTypeId: unit,
        status: 'done',
        at: startedAt + 50 * 60_000,
        createdAt: startedAt,
        updatedAt: startedAt,
        workoutId: id,
      });
    });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, workouts);
  await page.reload();
  await expect(page.locator('main.screen')).toBeVisible();
}

/** Klickt in einer Auswahlliste (Plan ändern) auf einen Einheitstyp. */
export async function togglePick(page: Page, name: string): Promise<void> {
  await page.getByRole('dialog').locator('label.pick-row', { has: page.getByText(name, { exact: true }) }).click();
}

/** Wert der Streak-Kachel lesen, z. B. „2 Tage“. */
export function streakValue(page: Page) {
  return page.locator('.streak-main .streak-value');
}

/** Legt Tagesnotizen direkt in der Datenbank an (die App muss schon offen sein) und lädt neu. */
export async function seedDayNotes(page: Page, notes: Array<{ date: string; sleepHours?: number; mood?: number; energy?: number }>): Promise<void> {
  await page.evaluate(async (list) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('trainings-app');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction(['dayNotes'], 'readwrite');
    for (const n of list) tx.objectStore('dayNotes').put({ ...n, updatedAt: 1 });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, notes);
  await page.reload();
  await expect(page.locator('main.screen')).toBeVisible();
}
