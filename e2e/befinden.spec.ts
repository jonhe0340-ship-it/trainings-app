import { expect, test } from '@playwright/test';
import { openAt, seedDayNotes, seedWorkouts, touchProblems } from './helpers';

// Donnerstag, 17.12.2026
const THURSDAY = '2026-12-17T18:00:00';

test.describe('Tagesnotizen und Befinden', () => {
  test('Heute bewerten: Schlaf, Stimmung, Energie, Notiz; zusammengeklappt nach Neuladen', async ({ page }) => {
    await openAt(page, THURSDAY);
    await expect(page.getByRole('heading', { name: 'Wie geht’s dir?' })).toBeVisible();
    await page.getByLabel('Schlaf letzte Nacht (Stunden)').fill('30');
    await page.getByLabel('Schlaf letzte Nacht (Stunden)').press('Enter');
    await expect(page.locator('.field-error')).toContainText('0 bis 24');
    await page.getByLabel('Schlaf letzte Nacht (Stunden)').fill('7,5');
    await page.getByLabel('Schlaf letzte Nacht (Stunden)').press('Enter');
    await page.getByRole('radio', { name: 'Stimmung 4' }).click();
    await page.getByRole('radio', { name: 'Energie 2' }).click();
    await expect(page.getByRole('radio', { name: 'Energie 2' })).toHaveAttribute('aria-checked', 'true');
    await page.getByLabel('Notiz zum Tag').fill('Viel Stress');
    await page.getByLabel('Notiz zum Tag').blur();
    expect(await touchProblems(page)).toEqual([]);

    await page.reload();
    await expect(page.locator('.dn-summary')).toHaveText('Schlaf 7,5 h · Stimmung Gut · Energie Müde');
    await expect(page.locator('.dn-summary-note')).toContainText('Viel Stress');

    // Vergangenen Tag nachtragen
    await page.goto('/#/tag/2026-12-16');
    await expect(page.getByRole('heading', { name: 'Wie ging’s dir?' })).toBeVisible();
    await page.getByRole('radio', { name: 'Energie 5' }).click();
    // Zukunft: keine Karte
    await page.goto('/#/tag/2026-12-18');
    await expect(page.locator('.dn-card')).toHaveCount(0);
  });

  test('Analyse Befinden: leerer Zustand, dann Muster und Zusammenhänge aus 4 Wochen', async ({ page }) => {
    await openAt(page, THURSDAY, '#/analyse/befinden');
    await expect(page.locator('.bf-empty')).toContainText('Noch keine Bewertungen');

    // 4 Wochen: Mo/Mi/Fr Training mit gutem Schlaf und viel Energie, sonst wenig
    const notes = [];
    const workouts = [];
    for (let i = 0; i < 28; i++) {
      const d = new Date(2026, 10, 16 + i);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const train = [1, 3, 5].includes(d.getDay());
      notes.push(train ? { date, sleepHours: 8 + (i % 2) * 0.5, mood: 4 + (i % 2), energy: 4 + (i % 2) } : { date, sleepHours: 5.5 + (i % 2) * 0.5, mood: 2 + (i % 2), energy: 2 + (i % 2) });
      if (train) workouts.push({ date, exercises: [['Bankdrücken', [[60 + i, 8]]]] as [string, Array<[number, number]>][] });
    }
    await seedWorkouts(page, workouts);
    await seedDayNotes(page, notes);

    await page.goto('/#/analyse');
    await page.getByRole('navigation', { name: 'Analyse' }).getByRole('link', { name: 'Befinden' }).click();
    await expect(page).toHaveURL(/#\/analyse\/befinden$/);
    await page.getByLabel('Zeitraum').selectOption({ label: '30 Tage' });
    const area = (name: string) => page.getByRole('radiogroup', { name: 'Bereich' }).getByRole('radio', { name }).click();
    const headings = async (...names: string[]) => {
      for (const name of names) await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      expect(await touchProblems(page)).toEqual([]);
      // Nichts ragt seitlich heraus
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    };
    await headings('Überblick', 'Deine Muster', 'Befinden-Wert');
    await expect(page.locator('.bf-rated')).toContainText('26 von 30 Tagen bewertet') // Zeitraum ab 18.11.;
    // Muster als Sätze, höchstens 5; Wirkungen als Balken
    const items = page.locator('.pt-item');
    await expect(items.first()).toBeVisible();
    expect(await items.count()).toBeLessThanOrEqual(5);
    await expect(page.locator('.pt-list')).toContainText('Training');

    await area('Einflüsse');
    await headings('Was wirkt auf deinen Schlaf?', 'Was wirkt auf dein Training?', "Wie geht's dir am Tag danach?", 'Befinden je Schlafdauer');
    await expect(page.locator('.ef-row').first()).toBeVisible();

    await area('Verlauf');
    await headings('Verlauf', 'Wochentage', 'Gründe fürs Überspringen');

    await area('Vergleich');
    await headings('Training und Befinden', 'Befinden und Leistung', 'Zusammenhänge');
    // Tabelle: eine Spalte je Stufe
    const table = page.locator('.bf-level-table');
    await expect(table.locator('thead th')).toHaveCount(5);
    await expect(table.getByRole('row', { name: /Training/ })).toContainText('%');
    await page.getByRole('radiogroup', { name: 'Stufen nach' }).getByRole('radio', { name: 'Energie' }).click();
    await expect(table.locator('thead th')).toHaveCount(6);
    await expect(page.locator('.bf-corr[data-id="sleep-energy"]')).toHaveClass(/bf-corr-stark/);
    await expect(page.locator('.bf-corr[data-id="sleep-energy"] .bf-corr-text')).toContainText('Mehr Schlaf geht mit mehr Energie einher.');
    await expect(page.locator('.bf-missing').last()).toContainText('Noch zu wenig Daten für: ');
    await page.getByRole('radiogroup', { name: 'Wert' }).getByRole('radio', { name: 'Schlaf' }).click();
    await expect(page.locator('.bf-compare').first()).toContainText('Mit Training');
  });
  test('nach einer Woche: erste Eindrücke, als ungenau markiert', async ({ page }) => {
    await openAt(page, THURSDAY, '#/analyse/befinden');
    const notes = [];
    const workouts = [];
    for (let i = 0; i < 8; i++) {
      const d = new Date(2026, 11, 10 + i);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const train = i % 2 === 0;
      notes.push(train ? { date, sleepHours: 8, mood: 5, energy: 4 } : { date, sleepHours: 6, mood: 2, energy: 2 });
      if (train) workouts.push({ date, exercises: [['Bankdrücken', [[60, 8]]]] as [string, Array<[number, number]>][] });
    }
    await seedWorkouts(page, workouts);
    await seedDayNotes(page, notes);
    await page.goto('/#/analyse/befinden');
    await expect(page.locator('.pt-early')).toContainText('Erster Eindruck aus');
    await expect(page.locator('.pt-item').first()).toBeVisible();
    await expect(page.locator('.pt-conf').first()).toHaveText('Erster Eindruck');
  });
});
