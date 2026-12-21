import { expect, test } from '@playwright/test';
import { openAt } from './helpers';
import { seedHalfYear } from './halbjahr';

// Nur auf Wunsch: SCREENSHOTS=1 npx playwright test zz-halbjahr --project=iphone-webkit
test.skip(!process.env.SCREENSHOTS, 'Screenshots nur mit SCREENSHOTS=1');

test.use({ deviceScaleFactor: 2 });
for (const scheme of ['dark', 'light'] as const)
  test(`halbjahr ${scheme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await openAt(page, '2027-06-18T20:00:00');
    await seedHalfYear(page, '2026-12-20', 181);
    await expect(page.locator('main.screen')).toBeVisible();
    await page.evaluate(() => (location.hash = '#/analyse/befinden'));
    await page.getByRole('radiogroup', { name: 'Zeitraum' }).getByRole('radio', { name: 'Alles' }).click();
    await expect(page.locator('.pt-item').first()).toBeVisible();
    await page.waitForTimeout(1200);
    console.log('MUSTER:\n' + (await page.locator('.pt-text').allTextContents()).join('\n'));
    console.log(await page.locator('.pt-more').textContent().catch(() => ''));
    // Tab-Leiste würde sonst mitten im Bild kleben
    await page.addStyleTag({ content: '.tabbar{display:none!important}' });
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log('HOEHE', h);
    let part = 1;
    for (let y = 0; y < h; y += 1500, part++) {
      await page.screenshot({ path: `e2e/screenshots/beispiele/${scheme}-halbjahr-${part}.png`, fullPage: true, clip: { x: 0, y, width: 390, height: Math.min(1500, h - y) } });
    }
  });
