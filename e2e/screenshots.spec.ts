import { expect, test } from '@playwright/test';
import { check, openAt, openMenu, seedDayNotes, seedWorkouts, skip } from './helpers';
import type { SeedExercise } from './helpers';

// Nur auf Wunsch: SCREENSHOTS=1 npx playwright test screenshots
test.skip(!process.env.SCREENSHOTS, 'Screenshots nur mit SCREENSHOTS=1');

for (const scheme of ['light', 'dark'] as const) {
  test(`Screenshots ${scheme}`, async ({ browser }) => {
    test.setTimeout(480_000); // viele Seiten nacheinander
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
    /**
     * Ganzseiten-Aufnahme: Tab-Leiste und Hinweise sind sonst „fixed“ und liegen mitten im Bild über
     * dem Inhalt. Für die Aufnahme kurz ans Seitenende bzw. ausblenden.
     */
    const full = async (path: string) => {
      const style = await page.addStyleTag({ content: '.tabbar{position:static!important}.toast{display:none!important}' });
      await style.evaluate((el) => (el as Element).setAttribute('data-shot', ''));
      await page.screenshot({ path, fullPage: true });
      await page.evaluate(() => document.querySelectorAll('style[data-shot]').forEach((s) => s.remove()));
    };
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
    await full(`${dir}/${scheme}-heute.png`);
    await openMenu(page, 'Beine', 'Überspringen');
    await page.getByRole('dialog').getByText('Müde', { exact: true }).click();
    await page.screenshot({ path: `${dir}/${scheme}-skip.png` });
    await page.keyboard.press('Escape');
    await page.goto('/#/woche');
    await page.waitForSelector('.day-list');
    await settled();
    await full(`${dir}/${scheme}-woche.png`);
    await page.goto('/#/mehr');
    await full(`${dir}/${scheme}-mehr.png`);
    await page.goto('/#/mehr/daten');
    await page.waitForSelector('.snapshot-list');
    await full(`${dir}/${scheme}-daten.png`);
    await page.goto('/#/mehr/plan');
    await page.waitForSelector('.plan-list');
    await full(`${dir}/${scheme}-plan.png`);

    // Etappe 2
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Plan ändern' }).click();
    await page.getByRole('dialog').locator('label.pick-row', { hasText: 'Bauch' }).click();
    await page.getByRole('radio', { name: 'Dauerhaft' }).click();
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-plan-sheet.png` });
    await page.keyboard.press('Escape');

    await page.goto('/#/training');
    await page.getByRole('button', { name: 'Push bearbeiten' }).click();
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
    await full(`${dir}/${scheme}-vorlage.png`);
    await page.getByRole('link', { name: 'Training' }).first().click();
    await page.waitForSelector('.tpl-row');
    await full(`${dir}/${scheme}-training.png`);
    await page.getByRole('button', { name: 'Neues Training' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('Oberkörper');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-neues-training.png` });
    await page.keyboard.press('Escape');

    await page.goto('/#/mehr/einheiten');
    await full(`${dir}/${scheme}-einheiten.png`);
    await page.getByRole('button', { name: 'Neuer Einheitstyp' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('Yoga');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-einheit-sheet.png` });
    await page.keyboard.press('Escape');

    // Verbesserungen: Übungen an der Einheit, „Rückgängig“-Hinweis
    await page.goto('/#/heute');
    await page.waitForSelector('.unit-action');
    await settled();
    await full(`${dir}/${scheme}-heute-vorlagen.png`);
    await skip(page, 'Bauch', 'Müde');
    await page.waitForSelector('.toast');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-toast.png` });

    // Etappe 3: Training starten, Trainingsmodus mit Pausen-Timer, Zusammenfassung, Verlauf
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Push: Training starten' }).click();
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-start.png` });
    await page.getByRole('dialog').getByRole('button', { name: 'Push starten', exact: true }).click();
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
    await page.locator('.toast').getByRole('button', { name: 'Ansehen' }).click();
    await page.getByRole('radio', { name: 'Energie 4' }).click();
    await settled();
    await full(`${dir}/${scheme}-zusammenfassung.png`);
    await page.goto('/#/training/verlauf');
    await page.waitForSelector('.history-row');
    await full(`${dir}/${scheme}-verlauf.png`);
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Beine: Training starten' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Starten', exact: true }).click();
    await page.waitForSelector('.rest-bar');
    await page.goto('/#/heute');
    await page.waitForSelector('.resume-bar');
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-laeuft.png` });
    await page.goto('/#/training/laufend');
    await page.getByRole('button', { name: 'Training verwerfen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Verwerfen' }).click();

    // Etappe 4: Analyse mit Verlauf über einige Wochen, Läufe, Körpergewicht
    const bank = (kg: number, reps: number): SeedExercise => ['Bankdrücken', [[kg, reps], [kg, reps], [kg, reps]]];
    await seedWorkouts(page, [
      { date: '2026-10-05', exercises: [bank(37.5, 8), ['Dips', [[null, 6], [null, 6]]]] },
      { date: '2026-10-19', exercises: [bank(40, 8), ['Dips', [[null, 8], [null, 7]]]] },
      { date: '2026-11-02', exercises: [bank(42.5, 8), ['Dips', [[null, 9], [null, 8]]]] },
      { date: '2026-11-16', exercises: [bank(45, 10), ['Dips', [[null, 10], [null, 10]]]] },
      { date: '2026-11-30', exercises: [bank(45, 11), ['Dips', [[null, 10], [null, 10]]]] },
      { date: '2026-12-07', exercises: [bank(45, 12), ['Dips', [[null, 10], [null, 10]]]] },
    ]);
    await page.goto('/#/analyse');
    await page.waitForSelector('.an-exercise-row');
    await settled();
    await full(`${dir}/${scheme}-analyse.png`);
    await page.getByRole('link', { name: 'Bankdrücken auswerten' }).click();
    await page.waitForSelector('.chart-point');
    await page.getByRole('radio', { name: 'Alles' }).click();
    await page.locator('.chart-point[data-index="2"]').click();
    await settled();
    await full(`${dir}/${scheme}-uebung.png`);

    for (const [day, unit, km, time] of [
      ['2026-12-16', 'intervalle', '6', '33:00'],
      ['2026-12-11', 'shortrun', '5,2', '28:30'],
      ['2026-12-13', 'longrun', '12', '1:08:00'],
    ] as const) {
      await page.goto(`/#/training/lauf-neu/${day}/${unit}`);
      await page.getByLabel('Distanz (km)').fill(km);
      await page.getByLabel('Zeit', { exact: true }).fill(time);
      if (unit === 'intervalle') {
        await page.getByLabel('Anzahl Intervalle').fill('8');
        await page.getByLabel('Länge je Intervall (m)').fill('400');
        await page.getByLabel('Pause zwischen Intervallen').fill('1:30');
        await settled();
        await full(`${dir}/${scheme}-lauf-eintragen.png`);
      }
      await page.getByRole('button', { name: 'Lauf speichern' }).click();
      await page.waitForSelector('.stat-tile');
    }
    await settled();
    await full(`${dir}/${scheme}-lauf.png`);
    await page.goto('/#/analyse/laeufe');
    await page.getByRole('radio', { name: 'Alles' }).click();
    await settled();
    await full(`${dir}/${scheme}-analyse-laeufe.png`);
    await page.goto('/#/training/verlauf');
    await page.waitForSelector('.run-history-row');
    await settled();
    await full(`${dir}/${scheme}-verlauf-mit-laeufen.png`);

    await page.goto('/#/analyse/gewicht');
    for (const [day, kg] of [['2026-11-20', '75,0'], ['2026-11-27', '74,6'], ['2026-12-04', '74,1'], ['2026-12-11', '74,3'], ['2026-12-17', '73,6']]) {
      await page.getByLabel('Tag').fill(day);
      await page.getByLabel('Gewicht (kg)').fill(kg);
      await page.getByRole('button', { name: 'Gewicht speichern' }).click();
      await expect(page.getByLabel('Gewicht (kg)')).toHaveValue('');
    }
    await page.keyboard.press('Escape');
    await settled();
    await full(`${dir}/${scheme}-gewicht.png`);

    // Etappe 5: Monatskalender, Wochenrückblick, Erfolge
    await page.goto('/#/woche/monat');
    await page.waitForSelector('.cal-cell');
    await settled();
    await full(`${dir}/${scheme}-monat.png`);
    await page.goto('/#/woche/rueckblick');
    await page.waitForSelector('.rv-quote');
    await settled();
    await full(`${dir}/${scheme}-rueckblick.png`);
    await page.goto('/#/woche/rueckblick/monat');
    await page.waitForSelector('.rv-quote');
    // Balken-Animation von der Woche zum Monat abwarten
    await page.waitForFunction(() => { const b = document.querySelector<HTMLElement>('.rv-quote .progress-bar'); return !!b && Math.abs(b.getBoundingClientRect().width - (parseFloat(b.style.width) / 100) * b.parentElement!.getBoundingClientRect().width) < 1; });
    await settled();
    await full(`${dir}/${scheme}-rueckblick-monat.png`);
    await page.goto('/#/analyse/erfolge');
    await page.waitForSelector('.bd-card');
    await settled();
    await full(`${dir}/${scheme}-erfolge.png`);

    await page.goto('/#/mehr/rekorde');
    await page.waitForSelector('.pr-row');
    await settled();
    await full(`${dir}/${scheme}-rekorde.png`);

    // Befinden: 4 Wochen Tagesnotizen
    const notes = [];
    for (let i = 0; i < 28; i++) {
      const d = new Date(2026, 10, 19 + i);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      notes.push({ date, sleepHours: 6 + (i % 5) * 0.5, mood: 2 + (i % 4), energy: 1 + ((i * 3) % 5) });
    }
    await seedDayNotes(page, notes);
    await page.goto('/#/analyse/befinden');
    await page.waitForSelector('.bf-tile');
    await settled();
    await full(`${dir}/${scheme}-befinden.png`);
    for (const [name, file] of [['Einflüsse', 'einfluesse'], ['Verlauf', 'verlauf'], ['Vergleich', 'vergleich']]) {
      await page.getByRole('radio', { name, exact: true }).click();
      await settled();
      await full(`${dir}/${scheme}-befinden-${file}.png`);
    }
    await page.goto('/#/heute');
    await page.waitForSelector('.dn-card');
    await page.locator('.dn-card').scrollIntoViewIfNeeded();
    await settled();
    await page.screenshot({ path: `${dir}/${scheme}-tagesnotiz.png` });

    // Trainingsmodus ohne Plan mit Wochenzielen (zuletzt, damit die übrigen Bilder den Plan zeigen)
    await page.goto('/#/mehr/modus');
    await page.locator('input[name="training-mode"][value="ziele"]').click();
    await page.waitForSelector('.md-goal-main');
    await settled();
    await full(`${dir}/${scheme}-modus.png`);
    await page.goto('/#/heute');
    await page.waitForSelector('.gl-card');
    await settled();
    await full(`${dir}/${scheme}-heute-ziele.png`);
    await page.goto('/#/woche');
    await page.waitForSelector('.gl-card');
    await settled();
    await full(`${dir}/${scheme}-woche-ziele.png`);
    await context.close();
  });
}
