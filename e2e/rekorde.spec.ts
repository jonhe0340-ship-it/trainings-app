import { expect, test } from '@playwright/test';
import { countFrom, openAt, seedWorkouts, touchProblems, unitRow } from './helpers';

// Donnerstag, 17.12.2026
const THURSDAY = '2026-12-17T18:00:00';

const row = (page: import('@playwright/test').Page, title: string) => page.locator('.pr-row', { has: page.locator('strong', { hasText: title }) });

test.describe('Persönliche Rekorde', () => {
  test('Übungen: Gewicht geht vor, gleiches Gewicht mit mehr Wdh ist ein Rekord; Meldung im Training', async ({ page }) => {
    await openAt(page, THURSDAY);
    await seedWorkouts(page, [
      { date: '2026-12-10', exercises: [['Bankdrücken', [[60, 10]]], ['Klimmzüge', [[null, 8]]]] },
      { date: '2026-12-14', exercises: [['Bankdrücken', [[62.5, 6], [57.5, 12]]]] },
    ]);

    await page.goto('/#/mehr');
    await page.getByRole('link', { name: 'Rekorde' }).click();
    await expect(page).toHaveURL(/#\/mehr\/rekorde$/);
    await expect(row(page, 'Bankdrücken').locator('.pr-value')).toHaveText('62,5 kg × 6');
    await expect(row(page, 'Bankdrücken')).toContainText('14.12.2026');
    await expect(row(page, 'Klimmzüge').locator('.pr-value')).toHaveText('8 Wdh');
    await expect(row(page, 'Schnellste 5 km')).toContainText('Noch kein Lauf ab 5 km');
    expect(await touchProblems(page)).toEqual([]);

    // Training: gleiches Gewicht, eine Wiederholung mehr → Meldung
    await page.goto('/#/heute');
    await unitRow(page, 'push').getByRole('button', { name: 'Push: Training starten' }).click();
    await page.getByRole('dialog', { name: 'Push starten' }).getByRole('button', { name: 'Starten', exact: true }).click();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Bankdrücken');
    await page.getByLabel('Bankdrücken, Satz 1: kg').fill('60');
    await page.getByLabel('Bankdrücken, Satz 1: Wiederholungen').fill('15');
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1 abhaken' }).click();
    // weniger Gewicht, mehr Wdh: kein Rekord
    await expect(page.locator('.toast')).toHaveCount(0);
    await page.getByRole('button', { name: 'Bankdrücken: Satz hinzufügen' }).click();
    await page.getByLabel('Bankdrücken, Satz 2: kg').fill('62,5');
    await page.getByLabel('Bankdrücken, Satz 2: Wiederholungen').fill('7');
    await page.getByRole('button', { name: 'Bankdrücken, Satz 2 abhaken' }).click();
    await expect(page.locator('.toast')).toContainText('Neuer Rekord! Bankdrücken: 62,5 kg × 7 (vorher 62,5 kg × 6)');

    await page.getByRole('button', { name: 'Beenden', exact: true }).click();
    await page.getByRole('dialog', { name: 'Training beenden?' }).getByRole('button', { name: 'Beenden und speichern' }).click();
    await expect(page).toHaveURL(/#\/heute$/);
    await page.locator('.toast').getByRole('button', { name: 'Ansehen' }).click();
    await expect(page.locator('.record-row')).toContainText('62,5 kg × 7 (vorher 62,5 kg × 6)');

    await page.goto('/#/mehr/rekorde');
    await expect(row(page, 'Bankdrücken').locator('.pr-value')).toHaveText('62,5 kg × 7');
    await expect(row(page, 'Bankdrücken')).toContainText('17.12.2026');
  });

  test('Läufe: schnellste 5 km und längster Lauf, Meldung beim Eintragen', async ({ page }) => {
    await openAt(page, THURSDAY, '#/tag/2026-12-16');
    await countFrom(page, '2026-12-01');
    await unitRow(page, 'intervalle').getByRole('link', { name: 'Intervalle: Lauf eintragen' }).click();
    await page.getByLabel('Distanz (km)').fill('6');
    await page.getByLabel('Zeit', { exact: true }).fill('33:00');
    await page.getByRole('button', { name: 'Lauf speichern' }).click();
    await expect(page).toHaveURL(/#\/training\/lauf\//);
    await expect(page.getByText(/Neuer Rekord/)).toHaveCount(0); // erster Lauf

    await page.goto('/#/tag/2026-12-13');
    await unitRow(page, 'longrun').getByRole('link', { name: 'Long Run: Lauf eintragen' }).click();
    await page.getByLabel('Distanz (km)').fill('10');
    await page.getByLabel('Zeit', { exact: true }).fill('50:00');
    await page.getByRole('button', { name: 'Lauf speichern' }).click();
    await expect(page.locator('.toast')).toContainText('Neuer Rekord! schnellste 5 km und längster Lauf (10 km)');

    await page.goto('/#/mehr/rekorde');
    await expect(row(page, 'Schnellste 5 km').locator('.pr-value')).toHaveText('25:00');
    await expect(row(page, 'Schnellste 5 km')).toContainText('5:00 /km');
    await expect(row(page, 'Längster Lauf').locator('.pr-value')).toHaveText('10 km');
  });
});
