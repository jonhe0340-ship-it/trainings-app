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
    await page.waitForSelector('.unit-action');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-heute-vorlagen.png`, fullPage: true });
    await page.getByRole('button', { name: 'Push: Abhaken zurücknehmen' }).click();
    await page.waitForSelector('.toast');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-toast.png` });

    // Etappe 3: Training starten, Trainingsmodus mit Pausen-Timer, Zusammenfassung, Verlauf
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Push: Training starten' }).click();
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-start.png` });
    await page.getByRole('dialog').getByRole('button', { name: 'Push A starten' }).click();
    await page.waitForSelector('.rest-bar');
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1 abhaken' }).click();
    await page.getByRole('button', { name: 'Bankdrücken, Satz 2 abhaken' }).click();
    await page.getByLabel('Bankdrücken, Satz 3: kg').fill('65');
    await page.clock.setFixedTime(new Date('2026-12-17T18:00:38+01:00'));
    await page.waitForTimeout(400);
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-training-mode.png` });
    await page.clock.setFixedTime(new Date('2026-12-17T18:01:42+01:00'));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/${scheme}-pause-vorbei.png` });
    await page.getByRole('button', { name: 'Bankdrücken, Satz 3 abhaken' }).click();
    await page.getByRole('button', { name: 'Dips, Satz 1 abhaken' }).click();
    await page.clock.setFixedTime(new Date('2026-12-17T18:52:00+01:00'));
    await page.getByRole('button', { name: 'Beenden', exact: true }).click();
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-beenden.png` });
    await page.getByRole('button', { name: 'Beenden und speichern' }).click();
    await page.getByText('Training gespeichert').waitFor();
    await page.getByRole('radio', { name: 'Energie 4' }).click();
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-zusammenfassung.png`, fullPage: true });
    await page.goto('/#/training/verlauf');
    await page.waitForSelector('.history-row');
    await page.screenshot({ path: `${dir}/${scheme}-verlauf.png`, fullPage: true });
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Beine: Training starten' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ohne Vorlage starten' }).click();
    await page.waitForSelector('.rest-bar');
    await page.goto('/#/heute');
    await page.waitForSelector('.resume-bar');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-laeuft.png` });
    await context.close();
  });
}
