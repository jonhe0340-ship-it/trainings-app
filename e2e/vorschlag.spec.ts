import { expect, test } from '@playwright/test';
import { openAt, seedWorkouts, unitRow } from './helpers';

test('Training: Werte vom letzten Mal als Vorschlag, ein Tippen auf den Haken übernimmt sie', async ({ page }) => {
  await openAt(page, '2026-12-17T18:00:00');
  await seedWorkouts(page, [{ date: '2026-12-14', exercises: [['Bankdrücken', [[60, 10], [62.5, 8]]]] }]);
  await unitRow(page, 'push').getByRole('button', { name: 'Push: Training starten' }).click();
  await page.getByRole('dialog', { name: 'Push starten' }).getByRole('button', { name: 'Starten', exact: true }).click();
  await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
  await page.getByLabel('Übung 1: Name').fill('Bankdrücken');

  const kg = page.getByLabel('Bankdrücken, Satz 1: kg');
  const reps = page.getByLabel('Bankdrücken, Satz 1: Wiederholungen');
  await expect(kg).toHaveValue('');
  await expect(kg).toHaveAttribute('placeholder', '60');
  await expect(reps).toHaveAttribute('placeholder', '10');
  await page.getByRole('button', { name: 'Bankdrücken, Satz 1 abhaken' }).click();
  await expect(kg).toHaveValue('60');
  await expect(reps).toHaveValue('10');

  // Satz 2: eigenes Gewicht, Wiederholungen vom letzten Mal
  await page.getByRole('button', { name: 'Bankdrücken: Satz hinzufügen' }).click();
  const kg2 = page.getByLabel('Bankdrücken, Satz 2: kg');
  await kg2.fill('65');
  await page.getByLabel('Bankdrücken, Satz 2: Wiederholungen').fill('');
  await page.getByRole('button', { name: 'Bankdrücken, Satz 2 abhaken' }).click();
  await expect(kg2).toHaveValue('65');
  await expect(page.getByLabel('Bankdrücken, Satz 2: Wiederholungen')).toHaveValue('8');
});
