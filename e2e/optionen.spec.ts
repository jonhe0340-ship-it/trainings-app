import { expect, test } from '@playwright/test';
import { openAt, seedWorkouts, touchProblems, unitRow } from './helpers';

// Montag, 14.12.2026: Push + Bauch geplant
const MONDAY = '2026-12-14T19:30:00';

test.describe('Kraft-Einheiten auf Heute: kein Abhak-Kreis, ⋯-Menü', () => {
  test('nur „Training starten“; erledigt durch Training; Löschen und Neu anfangen mit Rückfrage', async ({ page }) => {
    await openAt(page, MONDAY);
    // Kein Antippen zum Abhaken mehr – nur Training starten
    await expect(page.getByRole('button', { name: 'Push abhaken', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Push: Training starten' })).toBeVisible();
    // Offen: Menü bietet nur Überspringen
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    const menu = page.getByRole('dialog', { name: 'Push' });
    await expect(menu.getByRole('button', { name: 'Überspringen' })).toBeVisible();
    await expect(menu.getByRole('button', { name: /löschen|Neu anfangen/ })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // Training beendet (direkt angelegt) → erledigt
    await seedWorkouts(page, [{ date: '2026-12-14', unit: 'push', title: 'Push', exercises: [['Bankdrücken', [[60, 8]]]] }]);
    await expect(unitRow(page, 'push').locator('.check-done')).toBeVisible();
    expect(await touchProblems(page)).toEqual([]);

    // Löschen: Rückfrage, Abbrechen ändert nichts
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    await menu.getByRole('button', { name: 'Training löschen' }).click();
    const ask = page.getByRole('dialog', { name: 'Push löschen?' });
    await expect(ask).toContainText('nicht rückgängig');
    await ask.getByRole('button', { name: 'Abbrechen' }).click();
    await page.keyboard.press('Escape');
    await expect(unitRow(page, 'push').locator('.check-done')).toBeVisible();

    // Neu anfangen: löscht Training, öffnet den Start
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    await menu.getByRole('button', { name: 'Neu anfangen' }).click();
    await page.getByRole('dialog', { name: 'Push neu anfangen?' }).getByRole('button', { name: 'Löschen und neu starten' }).click();
    await expect(page.getByRole('dialog')).toBeVisible(); // Start-Blatt
    await page.keyboard.press('Escape');
    await expect(unitRow(page, 'push')).toContainText('Offen');
    await expect(unitRow(page, 'push').getByRole('link', { name: 'Push: Training ansehen' })).toHaveCount(0);
    // Training wirklich weg
    await page.goto('/#/training/verlauf');
    await expect(page.locator('.history-row')).toHaveCount(0);
  });
});
