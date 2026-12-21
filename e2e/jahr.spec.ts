import { expect, test } from '@playwright/test';
import { check, openAt, touchProblems } from './helpers';

test('Jahres-Heatmap: Stufen je Tag, Zusammenfassung, Monat öffnen, Jahre blättern', async ({ page }) => {
  await openAt(page, '2026-12-14T18:00:00');
  await check(page, 'Push');
  await check(page, 'Bauch');
  await page.goto('/#/woche');
  await page.getByRole('navigation', { name: 'Ansicht' }).getByRole('link', { name: 'Jahr' }).click();
  await expect(page).toHaveURL(/#\/woche\/jahr$/);
  await expect(page.getByRole('heading', { level: 1, name: '2026' })).toBeVisible();
  await expect(page.locator('.hm-summary-main')).toHaveText('1 Trainingstag · 2 Einheiten');
  await expect(page.locator('.hm-month')).toHaveCount(12);
  await expect(page.locator('.hm-day[title^="Montag, 14. Dezember"]')).toHaveClass(/hm-l2/);
  await expect(page.locator('.hm-day.hm-today')).toHaveCount(1);
  // Nichts ragt seitlich heraus, Touch-Ziele groß genug
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(await touchProblems(page)).toEqual([]);

  await page.getByRole('link', { name: 'Dezember 2026 öffnen' }).click();
  await expect(page).toHaveURL(/#\/woche\/monat\/2026-12$/);
  await page.goto('/#/woche/jahr');
  await page.getByRole('link', { name: 'Vorheriges Jahr' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '2025' })).toBeVisible();
  await expect(page.locator('.hm-summary-main')).toHaveText('0 Trainingstage · 0 Einheiten');
  await page.getByRole('link', { name: 'Zum aktuellen Jahr' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '2026' })).toBeVisible();
});
