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
    /** Wartet, bis Einblend-Animationen (z. B. Blätter) fertig sind. */
    const settled = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    await openAt(page, '2026-12-17T18:00:00', '#/tag/2026-12-14');
    await check(page, 'Push');
    await check(page, 'Bauch');
    await page.goto('/#/tag/2026-12-15');
    await check(page, 'Pull');
    await page.goto('/#/tag/2026-12-16');
    await skip(page, 'Intervalle', 'Krank', 'Erkältung');
    await page.goto('/#/heute');
    await check(page, 'Push');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-heute.png`, fullPage: true });
    await page.getByRole('button', { name: 'Beine überspringen', exact: true }).click();
    await page.getByRole('dialog').getByText('Müde', { exact: true }).click();
    await page.screenshot({ path: `${dir}/${scheme}-skip.png` });
    await page.keyboard.press('Escape');
    await page.goto('/#/woche');
    await page.waitForSelector('.day-list');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-woche.png`, fullPage: true });
    await page.goto('/#/mehr');
    await page.screenshot({ path: `${dir}/${scheme}-mehr.png`, fullPage: true });
    await page.goto('/#/mehr/daten');
    await page.waitForSelector('.snapshot-list');
    await page.screenshot({ path: `${dir}/${scheme}-daten.png`, fullPage: true });
    await page.goto('/#/mehr/plan');
    await page.waitForSelector('.plan-list');
    await page.screenshot({ path: `${dir}/${scheme}-plan.png`, fullPage: true });

    // Etappe 2
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Plan ändern' }).click();
    await page.getByRole('dialog').locator('label.pick-row', { hasText: 'Bauch' }).click();
    await page.getByRole('radio', { name: 'Dauerhaft' }).click();
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-plan-sheet.png` });
    await page.keyboard.press('Escape');

    await page.goto('/#/training');
    await page.getByRole('button', { name: 'Neue Vorlage für Push' }).click();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Bankdrücken');
    await page.getByLabel('Notiz zu Bankdrücken').fill('Griff schulterbreit, Bank flach');
    await page.getByLabel('Bankdrücken, Satz 1: kg').fill('62,5');
    await page.getByLabel('Bankdrücken, Satz 1: Wiederholungen').fill('8');
    await page.getByRole('button', { name: 'Bankdrücken: Satz hinzufügen' }).click();
    await page.getByRole('button', { name: 'Bankdrücken: Satz hinzufügen' }).click();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 2: Name').fill('Dips');
    await page.getByLabel('Dips, Satz 1: Wiederholungen').fill('12');
    await page.getByLabel('Dips, Satz 1: Wiederholungen').blur();
    await page.waitForSelector('text=Gespeichert');
    await page.screenshot({ path: `${dir}/${scheme}-vorlage.png`, fullPage: true });
    await page.getByRole('button', { name: 'Duplizieren' }).click();
    await page.getByRole('heading', { level: 1, name: 'Push A (Kopie)' }).waitFor();
    await page.getByRole('link', { name: 'Training' }).first().click();
    await page.waitForSelector('.tpl-row');
    await page.screenshot({ path: `${dir}/${scheme}-training.png`, fullPage: true });

    await page.goto('/#/mehr/einheiten');
    await page.screenshot({ path: `${dir}/${scheme}-einheiten.png`, fullPage: true });
    await page.getByRole('button', { name: 'Neuer Einheitstyp' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('Yoga');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-einheit-sheet.png` });
    await page.keyboard.press('Escape');

    // Verbesserungen: Vorlagen an der Einheit, „Rückgängig“-Hinweis
    await page.goto('/#/heute');
    await page.waitForSelector('.tpl-link');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-heute-vorlagen.png`, fullPage: true });
    await page.getByRole('button', { name: 'Push: Abhaken zurücknehmen' }).click();
    await page.waitForSelector('.toast');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-toast.png` });
    await context.close();
  });
}
