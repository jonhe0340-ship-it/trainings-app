import { expect, test } from '@playwright/test';

test('App startet nach dem ersten Besuch auch ohne Netz', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  // Warten, bis der Service Worker alles zwischengespeichert hat und die Seite kontrolliert.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  await page.getByRole('link', { name: 'Woche' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Woche' })).toBeVisible();
  // Erst bei Bedarf geladene Seiten kommen offline aus dem Zwischenspeicher
  await page.getByRole('link', { name: 'Analyse' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Analyse' })).toBeVisible();
  await page.goto('/#/mehr/rekorde');
  await expect(page.getByRole('heading', { level: 1, name: 'Rekorde' })).toBeVisible();
  await page.goto('/#/woche/rueckblick/monat');
  await expect(page.locator('.page-subtitle')).toContainText('Monat');

  // Manifest für „Zum Home-Bildschirm“
  await context.setOffline(false);
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ lang: 'de', display: 'standalone', short_name: 'Training' });
});
