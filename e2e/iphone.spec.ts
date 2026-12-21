import { expect, test } from '@playwright/test';
import { openAt } from './helpers';

test.describe('iPhone-Details', () => {
  test('Zurück zur Liste behält die Scrollposition', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 500 });
    await openAt(page, '2026-12-17T18:00:00', '#/mehr');
    await page.evaluate(() => window.scrollTo(0, 300));
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(100);
    await page.goto('/#/mehr/timer');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  });

  test('Namensfelder ohne Autokorrektur; „Fertig“ auf der Tastatur legt Training an', async ({ page }) => {
    await openAt(page, '2026-12-17T18:00:00', '#/training');
    await page.getByRole('button', { name: 'Neues Training' }).click();
    const name = page.getByRole('dialog', { name: 'Neues Training' }).getByLabel('Name');
    await expect(name).toHaveAttribute('autocorrect', 'off');
    await expect(name).toHaveAttribute('enterkeyhint', 'done');
    await name.fill('Ganzkörper');
    await name.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Ganzkörper' })).toBeVisible();
  });

  test('Datei-Import fragt nur nach JSON', async ({ page }) => {
    await openAt(page, '2026-12-17T18:00:00', '#/mehr/daten');
    await expect(page.getByTestId('import-input')).toHaveAttribute('accept', 'application/json,.json');
  });
});
