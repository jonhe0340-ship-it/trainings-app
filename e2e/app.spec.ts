import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { check, openAt, openMenu, skip, streakValue, touchProblems, unitRow } from './helpers';

// Montag, 14.12.2026, 9 Uhr: Push + Bauch geplant
const MONDAY = '2026-12-14T09:00:00';
// Mittwoch, 16.12.2026: Intervalle geplant
const WEDNESDAY = '2026-12-16T18:30:00';

test.describe('Startseite', () => {
  test('zeigt auf einen Blick, was heute ansteht', async ({ page }) => {
    await openAt(page, MONDAY);
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
    await expect(page.getByText('Montag, 14. Dezember')).toBeVisible();
    await expect(unitRow(page, 'push')).toContainText('Push');
    await expect(unitRow(page, 'bauch')).toContainText('Bauch');
    await expect(page.locator('li.unit-row')).toHaveCount(2);
    await expect(streakValue(page)).toHaveText('0 Tage');
    await expect(page.locator('.streak-main')).toContainText('Trainiere heute, um eine Streak zu starten');
  });

  test('Samstag ist Ruhetag', async ({ page }) => {
    await openAt(page, '2026-12-19T10:00:00');
    await expect(page.locator('strong', { hasText: 'Ruhetag' })).toBeVisible();
    await expect(page.getByText('An diesem Tag ist nichts geplant.')).toBeVisible();
    await expect(page.locator('li.unit-row')).toHaveCount(0);
  });
});

test.describe('Abhaken und Überspringen', () => {
  test('Abhaken mit Uhrzeit bleibt nach Neustart erhalten', async ({ page }) => {
    await openAt(page, MONDAY);
    await check(page, 'Push');
    await expect(unitRow(page, 'push')).toContainText('Erledigt · 09:00');
    await expect(streakValue(page)).toHaveText('1 Tag');
    await expect(page.locator('.streak-main')).toContainText('Heute trainiert');

    await page.reload();
    await expect(unitRow(page, 'push')).toContainText('Erledigt');

    await check(page, 'Bauch');
    await expect(streakValue(page)).toHaveText('1 Tag');

    // Zurücknehmen (nur über das ⋯-Menü)
    await openMenu(page, 'Bauch', 'Rückgängig machen');
    await expect(unitRow(page, 'bauch')).toContainText('Offen');
    await expect(streakValue(page)).toHaveText('1 Tag'); // Push zählt weiter
    await openMenu(page, 'Push', 'Rückgängig machen');
    await expect(streakValue(page)).toHaveText('0 Tage');
  });

  test('Überspringen mit Grund und Notiz', async ({ page }) => {
    await openAt(page, MONDAY);
    await check(page, 'Push');
    await skip(page, 'Bauch', 'Krank', 'Erkältung');
    await expect(unitRow(page, 'bauch')).toContainText('Übersprungen: Krank · Erkältung');
    await expect(streakValue(page)).toHaveText('1 Tag');

    await page.reload();
    await expect(unitRow(page, 'bauch')).toContainText('Übersprungen: Krank · Erkältung');

    // Grund ändern: „Keine Zeit“ unterbricht
    await page.getByRole('button', { name: 'Bauch: Optionen' }).click();
    await page.getByRole('dialog', { name: 'Bauch' }).getByRole('button', { name: 'Überspringen bearbeiten' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('textbox')).toHaveValue('Erkältung');
    await dialog.getByText('Keine Zeit', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(unitRow(page, 'bauch')).toContainText('Übersprungen: Keine Zeit');
    await expect(streakValue(page)).toHaveText('1 Tag');
  });

  test('vergangene Tage lassen sich in der Woche nachtragen', async ({ page }) => {
    await openAt(page, WEDNESDAY);
    // Erster App-Start ist Mittwoch → Streaks zählen ab heute. Startdatum auf Montag vorziehen.
    await page.goto('/#/mehr/streaks');
    await page.getByLabel('Startdatum').fill('2026-12-14');
    await expect(page.getByText('Aktuell: 14.12.2026')).toBeVisible();

    await page.getByRole('link', { name: 'Woche' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Woche' })).toBeVisible();
    await expect(page.getByText('14.–20. Dez.')).toBeVisible();

    await page.locator('a.day-row').first().click(); // Montag
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Montag, 14. Dezember');
    await expect(page.getByText('Vergangener Tag')).toBeVisible();
    await expect(unitRow(page, 'push')).toContainText('Nicht eingetragen');
    await check(page, 'Push');
    await check(page, 'Bauch');
    // Nachgetragen: zeigt, wann eingetragen wurde
    await expect(unitRow(page, 'push')).toContainText('Erledigt · eingetragen 16. Dez., 18:30');

    await page.getByRole('link', { name: 'Woche' }).first().click();
    await page.locator('a.day-row').nth(1).click(); // Dienstag
    await check(page, 'Pull');

    await page.getByRole('link', { name: 'Heute' }).click();
    await expect(streakValue(page)).toHaveText('2 Tage');
    // Mittwoch ohne Training: eingefroren, nicht kaputt
    await expect(page.locator('.streak-main')).toContainText('Heute noch offen · bis zu 3 Tage Pause möglich');
    // Aktive Wochen: Kraft erledigt, Cardio fehlt noch
    const weeks = page.locator('.streak-weeks');
    await expect(weeks.locator('.streak-value')).toHaveText('0 Wochen');
    await expect(weeks).toContainText('Diese Woche fehlt noch Cardio');
    await page.goto('/#/tag/2026-12-16');
    await check(page, 'Intervalle');
    await page.goto('/#/heute');
    await expect(weeks.locator('.streak-value')).toHaveText('1 Woche');
    await expect(weeks).toContainText('Diese Woche geschafft');
    await expect(streakValue(page)).toHaveText('3 Tage');
  });

  test('zukünftige Tage sind nur ansehbar', async ({ page }) => {
    await openAt(page, MONDAY, '#/tag/2026-12-17');
    await expect(page.getByText('Zukünftiger Tag')).toBeVisible();
    // Menü bietet nur „Plan ändern“
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    await expect(page.getByRole('dialog', { name: 'Push' }).locator('.sheet-actions button')).toHaveText(['Plan ändern']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Push abhaken', exact: true })).toHaveCount(0);
  });
});

test.describe('Woche', () => {
  test('Fortschritt ohne „An anderem Tag gemacht“', async ({ page }) => {
    await openAt(page, MONDAY);
    await check(page, 'Push');
    await skip(page, 'Bauch', 'An anderem Tag gemacht');
    await page.getByRole('link', { name: 'Woche' }).click();
    // Woche: 10 geplante Einheiten, Bauch am Montag zählt nicht → 9
    await expect(page.locator('.progress-label')).toHaveText('1 von 9 Einheiten erledigt');
    const monday = page.locator('a.day-row').first();
    await expect(monday).toContainText('Push');
    await expect(monday).not.toContainText('Bauch');

    await page.getByRole('link', { name: 'Nächste Woche' }).click();
    await expect(page.getByText('21.–27. Dez.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Zur aktuellen Woche' })).toBeVisible();
  });
});

test.describe('Darstellung', () => {
  test('manueller Dunkel-Modus mit reinem Schwarz bleibt nach Neustart', async ({ page }) => {
    await openAt(page, MONDAY, '#/mehr/darstellung');
    await page.getByRole('radio', { name: 'Dunkel' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: 'Dunkel' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'Hell' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('folgt der Systemeinstellung', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark', viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await openAt(page, MONDAY);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await context.close();
  });
});

test.describe('Backup und Wiederherstellung', () => {
  test('Backup exportieren und auf einem frischen Gerät einspielen', async ({ page, browser }) => {
    await openAt(page, MONDAY);
    await check(page, 'Push');
    await skip(page, 'Bauch', 'Müde', 'Kaum geschlafen');

    await page.goto('/#/mehr/daten');
    await expect(page.getByTestId('last-backup')).toHaveText('Noch kein Backup erstellt.');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Backup exportieren' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^training-backup-2026-12-14-0900\.json$/);
    const file = await download.path();
    const json = JSON.parse(await readFile(file, 'utf8'));
    expect(json.app).toBe('trainings-app');
    expect(json.schemaVersion).toBe(3);
    expect(json.data.entries).toHaveLength(2);
    await expect(page.getByTestId('last-backup')).toContainText('Letztes Backup: 14.12.2026, 09:00');

    // Frisches „Gerät“: neuer Browser-Kontext ohne Daten
    const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    const page2 = await fresh.newPage();
    await openAt(page2, MONDAY, '#/mehr/daten');
    await page2.getByTestId('import-input').setInputFiles(file);
    const dialog = page2.getByRole('dialog', { name: 'Backup einspielen?' });
    await expect(dialog).toContainText('Einträge');
    await expect(dialog.locator('.count-list')).toContainText('2');
    await dialog.getByRole('button', { name: 'Jetzt einspielen' }).click();
    await expect(page2.getByText('Backup eingespielt.')).toBeVisible();
    await expect(page2.locator('.snapshot-row').first()).toContainText('Vor Import');

    await page2.getByRole('link', { name: 'Heute' }).click();
    await expect(unitRow(page2, 'push')).toContainText('Erledigt');
    await expect(unitRow(page2, 'bauch')).toContainText('Übersprungen: Müde · Kaum geschlafen');
    await fresh.close();
  });

  test('Teilen-Menü (iOS) bekommt die Backup-Datei', async ({ page }) => {
    // Desktop-WebKit hat kein Teilen-Menü; hier simuliert, wie Safari auf dem iPhone es anbietet.
    await page.addInitScript(() => {
      const w = window as unknown as { shared?: string[] };
      w.shared = [];
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      Object.defineProperty(navigator, 'share', {
        value: async (data: { files: File[] }) => {
          w.shared!.push(`${data.files[0].name}|${(await data.files[0].text()).length}`);
        },
      });
    });
    await openAt(page, MONDAY);
    await check(page, 'Push');
    await page.goto('/#/mehr/daten');
    await page.getByRole('button', { name: 'Backup teilen / sichern' }).click();
    await expect(page.getByText('Backup erstellt und geteilt.')).toBeVisible();
    const shared = await page.evaluate(() => (window as unknown as { shared: string[] }).shared);
    expect(shared).toHaveLength(1);
    expect(shared[0]).toMatch(/^training-backup-2026-12-14-0900\.json\|\d{3,}$/);
    await expect(page.getByTestId('last-backup')).toContainText('(heute)');
  });

  test('fremde Dateien werden mit Meldung abgelehnt', async ({ page }) => {
    await openAt(page, MONDAY, '#/mehr/daten');
    await page.getByTestId('import-input').setInputFiles({
      name: 'irgendwas.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"hallo":"welt"}'),
    });
    await expect(page.getByText('Die Datei ist kein Backup dieser App.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('Erinnerung nach 14 Tagen ohne Backup', async ({ page }) => {
    await openAt(page, MONDAY);
    await check(page, 'Push');
    await expect(page.getByText('Zeit für ein Backup')).toHaveCount(0);
    await page.clock.setFixedTime(new Date('2026-12-28T09:00:00+01:00'));
    await page.reload();
    await expect(page.getByText('Zeit für ein Backup')).toBeVisible();
    await expect(page.getByText('Du hast noch kein Backup gemacht.')).toBeVisible();
    await page.getByRole('button', { name: 'Jetzt sichern' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Daten & Backup' })).toBeVisible();
  });
});

test.describe('Datensicherheit', () => {
  test('Speicherfehler werden sichtbar gemeldet und nicht verschluckt', async ({ page }) => {
    await openAt(page, WEDNESDAY);
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = function () {
        throw new DOMException('Speicher voll', 'QuotaExceededError');
      };
    });
    await openMenu(page, 'Intervalle', 'Als erledigt eintragen');
    const alert = page.locator('.error-item');
    await expect(alert).toContainText('Speichern fehlgeschlagen: Abhaken');
    await expect(alert).toContainText('Der Speicher des Geräts ist voll');
    await expect(unitRow(page, 'intervalle')).toContainText('Offen');
    await alert.getByRole('button', { name: 'OK' }).click();
    await expect(alert).toHaveCount(0);
  });

  test('keine externen Netzwerkaufrufe', async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith(baseURL!) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) foreign.push(r.url());
    });
    await openAt(page, MONDAY);
    await check(page, 'Push');
    for (const path of ['#/woche', '#/mehr', '#/mehr/daten', '#/mehr/plan', '#/mehr/streaks', '#/mehr/einheiten', '#/training', '#/analyse']) {
      await page.goto(`/${path}`);
      await expect(page.locator('main.screen')).toBeVisible();
    }
    expect(foreign).toEqual([]);
  });
});

test.describe('iPhone-Tauglichkeit', () => {
  const paths = [
    '#/heute',
    '#/woche',
    '#/tag/2026-12-14',
    '#/training',
    '#/training/verlauf',
    '#/training/laufend',
    '#/analyse',
    '#/analyse/laeufe',
    '#/analyse/gewicht',
    '#/training/lauf-neu/2026-12-14/longrun',
    '#/mehr',
    '#/mehr/timer',
    '#/mehr/daten',
    '#/mehr/darstellung',
    '#/mehr/streaks',
    '#/mehr/plan',
    '#/mehr/einheiten',
  ];
  for (const path of paths) {
    test(`Touch-Ziele ≥ 44 px und Eingaben ≥ 16 px: ${path}`, async ({ page }) => {
      await openAt(page, MONDAY, path);
      expect(await touchProblems(page)).toEqual([]);
    });
  }

  test('Überspringen-Blatt: Textfeld ohne Auto-Zoom', async ({ page }) => {
    await openAt(page, MONDAY);
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    await page.getByRole('dialog', { name: 'Push' }).getByRole('button', { name: 'Überspringen' }).click();
    const size = await page.getByRole('dialog').getByRole('textbox').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(16);
  });

  test('kein waagerechtes Scrollen', async ({ page }) => {
    for (const path of ['#/heute', '#/woche', '#/mehr/daten']) {
      await openAt(page, MONDAY, path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
