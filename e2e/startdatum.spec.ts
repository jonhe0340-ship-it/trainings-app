import { expect, test } from '@playwright/test';
import { countFrom, openAt, unitRow } from './helpers';

// Montag, 14.12.2026 – erster Start der App, also „Zählung beginnt am“ 14.12.2026
const MONDAY = '2026-12-14T19:00:00';

test.describe('Startdatum aus Mehr › Streaks', () => {
  test('Tage davor: kein Plan, nichts offen; Rückblicke zählen erst ab dem Startdatum', async ({ page }) => {
    await openAt(page, MONDAY, '#/tag/2026-12-10');
    // Donnerstag laut Plan Push, Beine, Bauch – zählt nicht
    await expect(page.getByText('Vor Beginn der Zählung')).toBeVisible();
    await expect(page.getByText('Ausgewertet wird ab 14.12.2026')).toBeVisible();
    await expect(page.locator('li.unit-row')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Plan ändern' })).toHaveCount(0);

    // Monatsrückblick: geplant erst ab dem 14., nichts Älteres unerledigt
    await page.goto('/#/woche/rueckblick/monat/2026-12');
    await expect(page.locator('.rv-quote')).toHaveText('27 Einheiten geplant – noch nichts fällig.');

    // Früheres Startdatum: alte Plantage zählen wieder
    await countFrom(page, '2026-12-01');
    await page.goto('/#/woche/rueckblick/monat/2026-12');
    await expect(page.locator('.rv-quote')).not.toHaveText('27 Einheiten geplant – noch nichts fällig.');
    await page.goto('/#/tag/2026-12-10');
    await expect(unitRow(page, 'push')).toContainText('Nicht eingetragen');
  });
});
