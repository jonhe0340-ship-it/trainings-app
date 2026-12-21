import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openAt, seedWorkouts, touchProblems } from './helpers';

// Montag, 14.12.2026
const MONDAY = '2026-12-14T09:00:00';

const rowLabels = (page: Page) => page.locator('.tpl-row .link-row-label');

test.describe('Training-Tab: ein Training = eine Übungsliste', () => {
  test('listet die Kraft-Trainings, keine Vorlagen-Verwaltung; iPhone-tauglich', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await expect(page.getByRole('heading', { level: 1, name: 'Training' })).toBeVisible();
    await expect(rowLabels(page)).toHaveText(['Push', 'Pull', 'Beine', 'Bauch']);
    await expect(page.locator('.tpl-row')).toContainText(['Noch keine Übungen', 'Noch keine Übungen', 'Noch keine Übungen', 'Noch keine Übungen']);
    await expect(page.getByText(/Neue Vorlage/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sortieren' })).toHaveCount(0);
    // Umschalter heißt jetzt „Trainings“ statt „Vorlagen“
    await expect(page.getByText('Vorlagen', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Trainings', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Neues Training' })).toBeVisible();

    expect(await touchProblems(page)).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('neues Training anlegen: doppelter Name wird abgelehnt, danach Übungen festlegen', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await page.getByRole('button', { name: 'Neues Training' }).click();
    const sheet = page.getByRole('dialog', { name: 'Neues Training' });
    await expect(sheet).toBeVisible();
    expect(await touchProblems(page)).toEqual([]);

    // Gibt es schon (auch anders geschrieben)
    await sheet.getByRole('textbox', { name: 'Name' }).fill('push');
    await sheet.getByRole('button', { name: 'Anlegen' }).click();
    await expect(sheet.getByRole('alert')).toHaveText('„Push“ gibt es schon.');
    await expect(sheet).toBeVisible();

    await sheet.getByRole('textbox', { name: 'Name' }).fill('Oberkörper');
    await expect(sheet.getByRole('alert')).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Anlegen' }).click();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/#\/training\/vorlage\/[\w-]+$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Oberkörper' })).toBeVisible();

    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Klimmzüge');
    await page.getByLabel('Klimmzüge, Satz 1: Wiederholungen').fill('8');
    await expect(page.locator('.page-subtitle')).toHaveText('Gespeichert');

    await page.getByRole('link', { name: 'Training' }).first().click();
    await expect(rowLabels(page)).toHaveText(['Push', 'Pull', 'Beine', 'Bauch', 'Oberkörper']);
    const row = page.getByRole('link', { name: 'Oberkörper bearbeiten' });
    await expect(row).toContainText('1 Übung · 1 Satz');
    await expect(row.locator('.tpl-preview')).toHaveText('Klimmzüge');

    // Bleibt nach Neustart; ist ein Kraft-Einheitstyp
    await page.reload();
    await expect(page.getByRole('link', { name: 'Oberkörper bearbeiten' })).toContainText('1 Übung');
    await page.goto('/#/mehr/einheiten');
    const unit = page.getByRole('button', { name: 'Oberkörper bearbeiten' });
    await expect(unit).toBeVisible();
    await expect(unit).toContainText('Kraft');

    // Bearbeiten geht weiterhin; nochmals öffnen zeigt dieselbe Liste
    await page.goto('/#/training');
    await page.getByRole('link', { name: 'Oberkörper bearbeiten' }).click();
    await expect(page.getByLabel('Übung 1: Name')).toHaveValue('Klimmzüge');
    await page.getByRole('button', { name: 'Klimmzüge: Satz hinzufügen' }).click();
    await expect(page.locator('.page-subtitle')).toHaveText('Gespeichert');
    await page.getByRole('link', { name: 'Training' }).first().click();
    await expect(page.getByRole('link', { name: 'Oberkörper bearbeiten' })).toContainText('1 Übung · 2 Sätze');
  });

  test('leerer Name wird abgelehnt', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await page.getByRole('button', { name: 'Neues Training' }).click();
    const sheet = page.getByRole('dialog', { name: 'Neues Training' });
    await sheet.getByRole('button', { name: 'Anlegen' }).click();
    await expect(sheet.getByRole('alert')).toHaveText('Bitte einen Namen eingeben.');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(page.locator('.tpl-row')).toHaveCount(4);
  });
});

test.describe('Datenbank-Update v2 → v3', () => {
  test('mehrere Vorlagen je Einheit: nur die erste bleibt, Verlauf zeigt auf sie', async ({ page }) => {
    // 1. App einmal normal öffnen (legt Grunddaten an) und alles auslesen
    await openAt(page, MONDAY, '#/heute');
    const dump = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('trainings-app');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const out: Record<string, unknown[]> = {};
      const names = [...db.objectStoreNames];
      const tx = db.transaction(names, 'readonly');
      await Promise.all(
        names.map(
          (n) =>
            new Promise<void>((resolve, reject) => {
              const req = tx.objectStore(n).getAll();
              req.onsuccess = () => {
                out[n] = req.result;
                resolve();
              };
              req.onerror = () => reject(req.error);
            }),
        ),
      );
      db.close();
      return out;
    });
    expect(dump.unitTypes.length).toBeGreaterThan(0);

    // 2. App verlassen (gleiche Herkunft, ohne App-Code) und die Datenbank als Schema 2 neu anlegen,
    //    mit zwei Vorlagen für Push und einem Training, das die zweite benutzt
    await page.goto('/favicon.svg');
    await page.evaluate(async (data) => {
      await new Promise<void>((resolve, reject) => {
        const del = indexedDB.deleteDatabase('trainings-app');
        del.onsuccess = () => resolve();
        del.onerror = () => reject(del.error);
        del.onblocked = () => reject(new Error('blockiert'));
      });
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('trainings-app', 2);
        req.onupgradeneeded = () => {
          const d = req.result;
          d.createObjectStore('settings', { keyPath: 'key' });
          d.createObjectStore('unitTypes', { keyPath: 'id' });
          d.createObjectStore('planVersions', { keyPath: 'id' }).createIndex('validFrom', 'validFrom');
          d.createObjectStore('dayOverrides', { keyPath: 'date' });
          const entries = d.createObjectStore('entries', { keyPath: 'id' });
          entries.createIndex('date', 'date');
          entries.createIndex('dateUnit', ['date', 'unitTypeId'], { unique: true });
          entries.createIndex('unitTypeId', 'unitTypeId');
          d.createObjectStore('templates', { keyPath: 'id' }).createIndex('unitTypeId', 'unitTypeId');
          const workouts = d.createObjectStore('workouts', { keyPath: 'id' });
          workouts.createIndex('date', 'date');
          workouts.createIndex('status', 'status');
          d.createObjectStore('runs', { keyPath: 'id' }).createIndex('date', 'date');
          d.createObjectStore('bodyWeights', { keyPath: 'id' }).createIndex('date', 'date');
          d.createObjectStore('dayNotes', { keyPath: 'date' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const set = (kg: number) => [{ kg, reps: 8 }];
      const t = 1_765_000_000_000;
      const templates = [
        { id: 'tpl-a', name: 'Push A', unitTypeId: 'push', order: 0, exercises: [{ id: 'ex-a', name: 'Bankdrücken', note: '', sets: set(60) }], createdAt: t, updatedAt: t },
        { id: 'tpl-b', name: 'Push B', unitTypeId: 'push', order: 1, exercises: [{ id: 'ex-b', name: 'Schulterdrücken', note: '', sets: set(30) }], createdAt: t + 1, updatedAt: t + 1 },
        { id: 'tpl-c', name: 'Pull A', unitTypeId: 'pull', order: 0, exercises: [{ id: 'ex-c', name: 'Rudern', note: '', sets: set(50) }], createdAt: t, updatedAt: t },
      ];
      const startedAt = new Date('2026-12-10T18:00:00+01:00').getTime();
      const workout = {
        id: 'wo-b',
        date: '2026-12-10',
        unitTypeId: 'push',
        templateId: 'tpl-b',
        title: 'Push B',
        status: 'done',
        startedAt,
        endedAt: startedAt + 45 * 60_000,
        rest: null,
        exercises: [{ id: 'wo-ex', name: 'Schulterdrücken', sets: [{ kg: 30, reps: 8, warmup: false, done: true }] }],
        createdAt: startedAt,
        updatedAt: startedAt,
      };
      const all: Record<string, unknown[]> = { ...data, templates, workouts: [workout], entries: [] };
      const names = [...db.objectStoreNames];
      const tx = db.transaction(names, 'readwrite');
      for (const n of names) for (const r of all[n] ?? []) tx.objectStore(n).put(r);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    }, dump);

    // 3. App wieder öffnen: Update läuft
    await page.goto('/#/training');
    await expect(page.locator('main.screen')).toBeVisible();
    await expect(rowLabels(page)).toHaveText(['Push', 'Pull', 'Beine', 'Bauch']);
    const push = page.getByRole('link', { name: 'Push bearbeiten' });
    await expect(push).toContainText('1 Übung · 1 Satz');
    await expect(push.locator('.tpl-preview')).toHaveText('Bankdrücken');
    await expect(page.getByRole('link', { name: 'Pull bearbeiten' }).locator('.tpl-preview')).toHaveText('Rudern');

    const after = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('trainings-app');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const get = (store: string) =>
        new Promise<any[]>((resolve, reject) => {
          const req = db.transaction(store, 'readonly').objectStore(store).getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      const result = { version: db.version, templates: await get('templates'), workouts: await get('workouts') };
      db.close();
      return result;
    });
    expect(after.version).toBe(3);
    expect(after.templates.map((t) => t.id).sort()).toEqual(['tpl-a', 'tpl-c']);
    expect(after.workouts.find((w) => w.id === 'wo-b')?.templateId).toBe('tpl-a');

    // Verlauf bleibt erhalten; Sicherheitskopie vor dem Update liegt bereit
    await page.goto('/#/training/verlauf');
    await expect(page.locator('.history-row')).toHaveCount(1);
    await page.goto('/#/mehr/daten');
    await expect(page.locator('.snapshot-row', { hasText: 'Vor Datenbank-Update v2 → v3' })).toHaveCount(1);
  });
});

test.describe('Körpergewichtsübungen', () => {
  test('Schalter je Übung: 1RM mit Körpergewicht (ohne Eintrag 70 kg), angezeigt als Zusatzgewicht', async ({ page }) => {
    await openAt(page, MONDAY);
    await seedWorkouts(page, [
      { date: '2026-12-07', unit: 'pull', title: 'Pull', exercises: [['Klimmzüge', [[0, 10]]]] },
      { date: '2026-12-10', unit: 'pull', title: 'Pull', exercises: [['Klimmzüge', [[10, 6]]]] },
    ]);
    await page.goto('/#/mehr/rekorde');
    // Ausgeschaltet: 10 kg × 6 ist der beste Satz
    await expect(page.locator('.pr-row', { hasText: 'Klimmzüge' })).toContainText('10 kg × 6');

    // Einschalten in „Übungen festlegen“
    await page.goto('/#/training');
    await page.getByRole('button', { name: 'Pull bearbeiten' }).click();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Klimmzüge');
    const toggle = page.getByRole('switch', { name: 'Klimmzüge: Körpergewichtsübung' });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(toggle).toContainText('Körpergewicht 70 kg');
    expect(await touchProblems(page)).toEqual([]);

    // Rekorde: weiter nur das Zusatzgewicht
    await page.goto('/#/mehr/rekorde');
    await expect(page.locator('.pr-row', { hasText: 'Klimmzüge' })).toContainText('10 kg × 6');

    // Analyse: Höchstgewicht +10 kg; 1RM (70 + 10) × 1,2 − 70 = +26 kg
    const tiles = page.locator('.an-tile');
    await page.goto('/#/analyse/uebung/Klimmz%C3%BCge');
    await expect(tiles.filter({ hasText: 'Max-Gewicht' })).toContainText('+10 kg');
    await expect(tiles.filter({ hasText: '1RM' })).toContainText('+26 kg');

    // Mit eingetragenem Körpergewicht 82 kg: 92 × 1,2 − 82 = +28,4 kg
    await seedBodyWeight(page, '2026-12-01', 82);
    await page.goto('/#/analyse/uebung/Klimmz%C3%BCge');
    await expect(tiles.filter({ hasText: '1RM' })).toContainText('+28,4 kg');
  });
});

async function seedBodyWeight(page: Page, date: string, kg: number) {
  await page.evaluate(
    ([d, k]) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('trainings-app');
        req.onsuccess = () => {
          const tx = req.result.transaction('bodyWeights', 'readwrite');
          tx.objectStore('bodyWeights').put({ id: `bw-${d}`, date: d, kg: k, createdAt: 0, updatedAt: 0 });
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [date, kg] as const,
  );
  await page.reload();
}
