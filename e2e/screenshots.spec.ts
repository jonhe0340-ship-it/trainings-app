import { test } from '@playwright/test';
import { check, openAt, skip } from './helpers';

// Nur auf Wunsch: SCREENSHOTS=1 npx playwright test screenshots
test.skip(!process.env.SCREENSHOTS, 'Screenshots nur mit SCREENSHOTS=1');

for (const scheme of ['light', 'dark'] as const) {
  test(`Screenshots ${scheme}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      colorScheme: scheme,
      locale: 'de-DE',
      timezoneId: 'Europe/Berlin',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    const dir = 'e2e/screenshots';
    await openAt(page, '2026-12-17T18:00:00', '#/tag/2026-12-14');
    await check(page, 'Push');
    await check(page, 'Bauch');
    await page.goto('/#/tag/2026-12-15');
    await check(page, 'Pull');
    await page.goto('/#/tag/2026-12-16');
    await skip(page, 'Intervalle', 'Krank', 'Erkältung');
    await page.goto('/#/heute');
    await check(page, 'Push');
    await page.screenshot({ path: `${dir}/${scheme}-heute.png`, fullPage: true });
    await page.getByRole('button', { name: 'Beine überspringen', exact: true }).click();
    await page.getByRole('dialog').getByText('Müde', { exact: true }).click();
    await page.screenshot({ path: `${dir}/${scheme}-skip.png` });
    await page.keyboard.press('Escape');
    await page.goto('/#/woche');
    await page.waitForSelector('.day-list');
    await page.screenshot({ path: `${dir}/${scheme}-woche.png`, fullPage: true });
    await page.goto('/#/mehr');
    await page.screenshot({ path: `${dir}/${scheme}-mehr.png`, fullPage: true });
    await page.goto('/#/mehr/daten');
    await page.waitForSelector('.snapshot-list');
    await page.screenshot({ path: `${dir}/${scheme}-daten.png`, fullPage: true });
    await page.goto('/#/mehr/plan');
    await page.waitForSelector('.plan-list');
    await page.screenshot({ path: `${dir}/${scheme}-plan.png`, fullPage: true });
    await context.close();
  });
}
