import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { countFrom, openAt, seedWorkouts, touchProblems, unitRow } from './helpers';
import type { SeedExercise } from './helpers';

// Samstag, 19.12.2026
const SATURDAY = '2026-12-19T09:00:00';

const toast = (page: Page) => page.locator('.toast');
const readout = (page: Page) => page.locator('.chart-readout').first();

test.describe('Läufe', () => {
  test('nachtragen mit Pace und Intervallen; Einheit abgehakt; bearbeiten; Analyse; löschen', async ({ page }) => {
    await openAt(page, SATURDAY, '#/tag/2026-12-16');
    await countFrom(page, '2026-12-01');
    await unitRow(page, 'intervalle').getByRole('link', { name: 'Intervalle: Lauf eintragen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Intervalle eintragen' })).toBeVisible();
    expect(await touchProblems(page)).toEqual([]);

    const save = page.getByRole('button', { name: 'Lauf speichern' });
    await expect(save).toBeDisabled();
    await page.getByLabel('Distanz (km)').fill('6');
    await page.getByLabel('Zeit', { exact: true }).fill('33:00');
    await expect(page.locator('.run-pace')).toHaveText('Pace 5:30 /km');
    // Intervalle nur zusammen gültig
    await page.getByLabel('Anzahl Intervalle').fill('8');
    await expect(save).toBeDisabled();
    await expect(page.getByText('Bitte auch die Länge angeben.')).toBeVisible();
    await page.getByLabel('Länge je Intervall (m)').fill('400');
    // Pause: ungültig sperrt, „1,30“ (iPhone-Komma) = 1:30
    await page.getByLabel('Pause zwischen Intervallen').fill('99:00');
    await expect(save).toBeDisabled();
    await expect(page.getByText('höchstens 60 min')).toBeVisible();
    await page.getByLabel('Pause zwischen Intervallen').fill('1,30');
    await save.click();

    await expect(page).toHaveURL(/#\/training\/lauf\/[\w-]+$/);
    await expect(page.locator('.stat-tile', { hasText: 'Pace' })).toContainText('5:30 /km');
    await expect(page.locator('.run-intervals')).toContainText('8 × 400 m · 1:30 Pause');
    // Bearbeiten zeigt die Pause wieder an
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await expect(page.getByLabel('Pause zwischen Intervallen')).toHaveValue('1:30');
    await page.getByRole('button', { name: 'Abbrechen' }).click();

    // Einheit ist abgehakt und verlinkt
    await page.goto('/#/tag/2026-12-16');
    await expect(page.getByRole('button', { name: 'Intervalle: Abhaken zurücknehmen' })).toBeVisible();
    await expect(unitRow(page, 'intervalle').getByRole('link', { name: 'Intervalle: Lauf ansehen' })).toContainText('6 km · 5:30 /km');

    // Short Run am Freitag, Zeit mit Komma (iPhone-Ziffernfeld)
    await page.goto('/#/tag/2026-12-18');
    await unitRow(page, 'shortrun').getByRole('link', { name: 'Short Run: Lauf eintragen' }).click();
    await page.getByLabel('Distanz (km)').fill('5,2');
    await page.getByLabel('Zeit', { exact: true }).fill('28,30');
    await expect(page.locator('.run-pace')).toHaveText('Pace 5:29 /km');
    await page.getByRole('button', { name: 'Lauf speichern' }).click();
    await expect(page.locator('.stat-tile', { hasText: 'Distanz' })).toContainText('5,2 km');

    // Bearbeiten
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByLabel('Zeit', { exact: true }).fill('27:44');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(page.locator('.stat-tile', { hasText: 'Pace' })).toContainText('5:20 /km');

    // Verlauf zeigt beide Läufe
    await page.goto('/#/training/verlauf');
    await expect(page.locator('.run-history-row')).toHaveCount(2);
    await expect(page.locator('.run-history-row').first()).toContainText('5,2 km · 27:44 · 5:20 /km');

    // Analyse
    await page.goto('/#/analyse/laeufe');
    await expect(page.locator('.stat-tile', { hasText: 'Läufe' })).toContainText('2');
    await expect(page.locator('.stat-tile', { hasText: 'Kilometer' })).toContainText('11,2 km');
    await expect(readout(page)).toContainText('11,2 km'); // aktuelle Woche
    await page.getByRole('radio', { name: 'Intervalle' }).click();
    await expect(page.locator('.stat-tile', { hasText: 'Kilometer' })).toContainText('6 km');
    await page.getByRole('radio', { name: 'Alle Arten' }).click();
    await expect(page.locator('.chart-readout').nth(1)).toContainText('5:20 /km');
    expect(await touchProblems(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    // Löschen: Einheit bleibt abgehakt
    await page.goto('/#/training/verlauf');
    await page.locator('.run-history-row', { hasText: 'Intervalle' }).click();
    await page.getByRole('button', { name: 'Lauf löschen' }).click();
    await page.getByRole('dialog', { name: 'Lauf löschen?' }).getByRole('button', { name: 'Löschen' }).click();
    await expect(page).toHaveURL(/#\/training\/verlauf$/);
    await expect(page.locator('.run-history-row')).toHaveCount(1);
    await page.goto('/#/tag/2026-12-16');
    await expect(page.getByRole('button', { name: 'Intervalle: Abhaken zurücknehmen' })).toBeVisible();
    await expect(unitRow(page, 'intervalle').getByRole('link', { name: 'Intervalle: Lauf ansehen' })).toHaveCount(0);
  });

  test('kein „Lauf eintragen“ für zukünftige Tage', async ({ page }) => {
    await openAt(page, SATURDAY, '#/tag/2026-12-20');
    await expect(unitRow(page, 'longrun')).toBeVisible();
    await expect(unitRow(page, 'longrun').getByRole('link', { name: 'Long Run: Lauf eintragen' })).toHaveCount(0);
  });
});

test.describe('Übungs-Analyse', () => {
  const bank = (kg: number, reps: number): SeedExercise => ['Bankdrücken', [[kg, reps], [kg, reps], [kg, reps]]];
  const dips = (reps: number): SeedExercise => ['Dips', [[null, reps], [null, reps]]];

  test('Verlauf, Rekorde, Hinweise, Wochenvolumen; Körpergewicht nach Wiederholungen', async ({ page }) => {
    await openAt(page, SATURDAY, '#/analyse');
    await expect(page.getByText('Noch keine Trainings.')).toBeVisible();
    await seedWorkouts(page, [
      { date: '2026-11-02', exercises: [bank(40, 8), dips(8)] },
      { date: '2026-11-16', exercises: [bank(42.5, 8), dips(10)] },
      { date: '2026-11-30', exercises: [bank(45, 10), dips(10)] },
      { date: '2026-12-07', exercises: [bank(45, 11), dips(10)] },
      { date: '2026-12-14', exercises: [['bankdrücken ', [[45, 12], [45, 10]]], dips(10)] },
    ]);

    // Hinweise: Bankdrücken zweimal ≥ 10 Wdh mit 45 kg, Dips dreimal 10 Wdh
    // gleiche Übung trotz anderer Schreibweise; angezeigt wird die neueste („bankdrücken“)
    await expect(page.locator('.an-hint.is-erhoehen')).toContainText('bankdrücken');
    await expect(page.locator('.an-hint.is-erhoehen')).toContainText('Gewicht zu erhöhen');
    await expect(page.locator('.an-hint.is-stagnation')).toContainText('Dips');

    // Pro Woche
    await expect(readout(page)).toContainText('Woche');
    await page.getByRole('radio', { name: 'Trainings' }).click();
    await expect(page.locator('.section-footer', { hasText: 'Trainings pro Woche' })).toContainText('Ø 0,4 Trainings pro Woche (12 Wochen)');

    // Rekorde mit Datum
    await expect(page.locator('.an-record', { hasText: /bankdrücken/i })).toContainText('45 kg');
    await expect(page.locator('.an-record', { hasText: /bankdrücken/i })).toContainText('30. Nov.');
    await expect(page.locator('.an-record', { hasText: 'Dips' })).toContainText('10 Wdh');
    expect(await touchProblems(page)).toEqual([]);

    // Detail Bankdrücken
    await page.getByRole('link', { name: /bankdrücken auswerten/i }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'bankdrücken' })).toBeVisible();
    await expect(page.locator('.stat-tile', { hasText: 'Max-Gewicht' })).toContainText('45 kg');
    // Kein Wert in den Kacheln wird abgeschnitten
    const cut = await page.locator('.an-tile .stat-value').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    expect(cut).toEqual([]);
    await expect(page.locator('.chart-point')).toHaveCount(5);
    await expect(readout(page)).toContainText('45 kg');
    await expect(readout(page)).toContainText('14. Dez. 2026');
    await page.locator('.chart-point[data-index="0"]').click();
    await expect(readout(page)).toContainText('40 kg');
    await expect(readout(page)).toContainText('2. Nov. 2026');
    // Zeitraum 4 Wochen: nur noch 3 Punkte
    await page.getByRole('radio', { name: '4 Wochen' }).click();
    await expect(page.locator('.chart-point')).toHaveCount(3);
    // 1RM: Epley 45 × (1 + 12/30) = 63
    await page.getByRole('radio', { name: '1RM' }).click();
    await expect(readout(page)).toContainText('63 kg');
    await expect(page.getByText('Geschätzt nach Epley')).toBeVisible();
    await page.getByRole('radio', { name: 'Volumen' }).click();
    await expect(readout(page)).toContainText('990 kg');
    await page.getByRole('radio', { name: 'Wdh', exact: true }).click();
    await expect(readout(page)).toContainText('12 Wdh');
    await expect(page.locator('.an-session-row')).toHaveCount(5);
    expect(await touchProblems(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    // Körpergewichtsübung: nur Wiederholungen
    await page.goto('/#/analyse');
    await page.getByRole('link', { name: 'Dips auswerten' }).click();
    await expect(page.getByText('Körpergewicht · nach Wiederholungen bewertet')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Kennzahl' })).toHaveCount(0);
    await expect(readout(page)).toContainText('10 Wdh');

    // Training im Verlauf löschen → Analyse passt sich an
    await page.locator('.an-session-row').first().click();
    await page.getByRole('button', { name: 'Training löschen' }).click();
    await page.getByRole('dialog', { name: 'Training löschen?' }).getByRole('button', { name: 'Löschen' }).click();
    await expect(page).toHaveURL(/#\/training\/verlauf$/);
    await page.goto('/#/analyse');
    // Rekord-Datum der meisten Bankdrücken-Wdh springt vom 14.12. (12 Wdh) auf den 7.12. (11 Wdh)
    await page.getByRole('link', { name: /bankdrücken auswerten/i }).click();
    await expect(page.locator('.stat-tile', { hasText: 'Beste Wdh' })).toContainText('11');
    await page.goto('/#/analyse');
    await expect(page.locator('.an-exercise-row', { hasText: /bankdrücken/i })).toContainText('4 Trainings');
  });
});

test.describe('Körpergewicht', () => {
  test('eintragen, ersetzen, Verlauf antippen, löschen mit Rückgängig', async ({ page }) => {
    await openAt(page, SATURDAY, '#/analyse/gewicht');
    await expect(page.getByText('Noch keine Werte.')).toBeVisible();
    expect(await touchProblems(page)).toEqual([]);

    const kg = page.getByLabel('Gewicht (kg)');
    const day = page.getByLabel('Tag');
    const save = page.getByRole('button', { name: 'Gewicht speichern' });

    // ungültig: Knopf gesperrt, Meldung sichtbar
    await kg.fill('7');
    await expect(save).toBeDisabled();
    await expect(page.getByText('Bitte ein Gewicht zwischen 20 und 400 kg')).toBeVisible();

    await day.fill('2026-12-05');
    await kg.fill('74,2');
    await save.click();
    await expect(toast(page)).toContainText('74,2 kg gespeichert');
    await day.fill('2026-12-12');
    await kg.fill('73,6');
    await save.click();
    await day.fill('2026-12-19');
    await kg.fill('73,1');
    await save.click();
    await expect(kg).toHaveValue('');

    await expect(page.locator('.stat-tile', { hasText: 'Aktuell' })).toContainText('73,1 kg');
    await expect(page.locator('.stat-tile', { hasText: 'Veränderung' })).toContainText('−1,1 kg');
    await expect(page.locator('.bw-row')).toHaveCount(3);
    await expect(readout(page)).toContainText('73,1 kg');

    // Punkt antippen zeigt Datum und Wert
    await page.locator('.chart-point[data-index="0"]').click();
    await expect(readout(page)).toContainText('74,2 kg');
    await expect(readout(page)).toContainText('5. Dez.');

    // Gleicher Tag: ersetzt, mit Rückgängig
    await day.fill('2026-12-19');
    await expect(page.getByText('Ersetzt 73,1 kg vom 19. Dez.')).toBeVisible();
    await kg.fill('72,9');
    await page.getByRole('button', { name: 'Gewicht speichern' }).click();
    await expect(page.locator('.bw-row')).toHaveCount(3);
    await expect(page.locator('.stat-tile', { hasText: 'Aktuell' })).toContainText('72,9 kg');
    await toast(page).getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.locator('.stat-tile', { hasText: 'Aktuell' })).toContainText('73,1 kg');

    // Löschen mit Rückgängig
    await page.getByRole('button', { name: 'Eintrag vom 5. Dez. löschen' }).click();
    await expect(page.locator('.bw-row')).toHaveCount(2);
    await toast(page).getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.locator('.bw-row')).toHaveCount(3);

    // Zukunft geht nicht
    await day.fill('2026-12-24');
    await expect(page.getByText('Bitte einen Tag bis heute wählen.')).toBeVisible();

    // bleibt nach Neustart
    await page.reload();
    await expect(page.locator('.bw-row')).toHaveCount(3);
    expect(await touchProblems(page)).toEqual([]);
  });
});
