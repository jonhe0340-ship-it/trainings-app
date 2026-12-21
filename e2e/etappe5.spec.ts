import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { check, countFrom, openAt, seedWorkouts, skip, touchProblems } from './helpers';

// Samstag, 19.12.2026 – die Woche läuft seit Montag, 14.12.
const SATURDAY = '2026-12-19T09:00:00';

/**
 * Gemeinsame Ausgangslage: zwei Push-Trainings (Mo, Do), Bauch am Montag abgehakt,
 * Pull Di „Keine Zeit“, Intervalle Mi „An anderem Tag gemacht“, Pull Fr „Krank“.
 */
async function prepareWeek(page: Page): Promise<void> {
  await openAt(page, SATURDAY, '#/heute');
  await countFrom(page, '2026-12-01');
  await seedWorkouts(page, [
    { date: '2026-12-14', exercises: [['Bankdrücken', [[60, 8], [62.5, 6]]], ['Dips', [[null, 12]]]] },
    { date: '2026-12-17', exercises: [['Bankdrücken', [[62.5, 8]]]] },
  ]);
  await page.goto('/#/tag/2026-12-14');
  await check(page, 'Bauch');
  await page.goto('/#/tag/2026-12-15');
  await skip(page, 'Pull', 'Keine Zeit');
  await page.goto('/#/tag/2026-12-16');
  await skip(page, 'Intervalle', 'An anderem Tag gemacht');
  await page.goto('/#/tag/2026-12-18');
  await skip(page, 'Pull', 'Krank');
}

test.describe('Etappe 5', () => {
  test('Monatskalender: erledigt, übersprungen, geplant; blättern; Tag öffnen', async ({ page }) => {
    await prepareWeek(page);
    await page.goto('/#/woche');
    await page.getByRole('navigation', { name: 'Ansicht' }).getByRole('link', { name: 'Monat' }).click();
    await expect(page).toHaveURL(/#\/woche\/monat$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Dezember 2026' })).toBeVisible();

    const cell = (date: string) => page.locator(`a.cal-cell[data-date="${date}"]`);
    await expect(cell('2026-12-14')).toHaveAttribute('aria-label', /Push erledigt, Bauch erledigt/);
    await expect(cell('2026-12-15')).toHaveAttribute('aria-label', /Pull übersprungen/);
    // „An anderem Tag gemacht“ taucht im Kalender nicht auf
    await expect(cell('2026-12-16')).toHaveAttribute('aria-label', /Ruhetag/);
    await expect(cell('2026-12-19')).toHaveAttribute('aria-current', 'date');
    await expect(cell('2026-12-20')).toHaveAttribute('aria-label', /Long Run geplant/);
    await expect(cell('2026-12-14').locator('.cal-dot.cal-done')).toHaveCount(2);
    await expect(cell('2026-12-15').locator('.cal-dot.cal-skipped')).toHaveCount(1);
    expect(await touchProblems(page)).toEqual([]);

    await page.getByRole('link', { name: 'Nächster Monat' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Januar 2027' })).toBeVisible();
    await page.getByRole('link', { name: 'Zum aktuellen Monat' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Dezember 2026' })).toBeVisible();

    await cell('2026-12-15').click();
    await expect(page).toHaveURL(/#\/tag\/2026-12-15$/);
  });

  test('Wochenrückblick: Quote, Skip-Gründe, Volumen, Trainingszeit, schwerster Satz', async ({ page }) => {
    await prepareWeek(page);
    await page.goto('/#/woche/rueckblick');
    await expect(page.getByRole('heading', { level: 1, name: 'Rückblick' })).toBeVisible();
    await expect(page.locator('.page-subtitle')).toContainText('laufende Woche');

    // Fällig bis heute: 8 Einheiten (Intervalle zählt nicht), erledigt: Push Mo, Bauch Mo, Push Do
    const quote = page.locator('.rv-quote');
    await expect(quote).toContainText('3 von 8');
    await expect(quote).toContainText('bisher');
    await expect(quote.locator('.rv-quote-details')).toContainText('2 übersprungen (davon 1 krank/verletzt)');
    await expect(quote.locator('.rv-quote-details')).toContainText('3 ohne Eintrag');

    // Volumen ohne Körpergewichtssätze: 60×8 + 62,5×6 + 62,5×8 = 1.355 kg; 2 × 50 min
    await expect(page.locator('.rv-tile-volume')).toContainText('1.355 kg');
    await expect(page.locator('.rv-tile-time')).toContainText('1 h 40 min');
    await expect(page.locator('.rv-tile-count')).toContainText('2 · 0');

    // Schwerster Satz: 62,5 kg – bei Gleichstand gewinnt der Satz mit mehr Wdh (Do)
    await expect(page.locator('.rv-heaviest-link')).toContainText('Bankdrücken');
    await expect(page.locator('.rv-heaviest-value')).toContainText('62,5');
    await expect(page.locator('.rv-heaviest-value')).toContainText('8');
    await expect(page.locator('.rv-heaviest-link .rv-row-meta')).toContainText('17. Dez.');

    // Skip-Gründe ohne „An anderem Tag gemacht“
    await expect(page.locator('li.rv-reason')).toHaveCount(2);
    await expect(page.locator('li.rv-reason', { hasText: 'Keine Zeit' })).toContainText('1×');
    await expect(page.locator('li.rv-reason', { hasText: 'Krank' })).toContainText('1×');
    await expect(page.getByText('An anderem Tag gemacht')).toHaveCount(0);
    expect(await touchProblems(page)).toEqual([]);

    // Vorwoche: nichts eingetragen
    await page.getByRole('link', { name: 'Vorherige Woche' }).click();
    await expect(page).toHaveURL(/#\/woche\/rueckblick\/2026-12-07$/);
    await expect(page.getByRole('link', { name: 'Zur aktuellen Woche' })).toBeVisible();
    await expect(page.locator('.rv-tile-volume')).toHaveCount(0);
  });

  test('Monatsrückblick: wie die Woche, nur für den ganzen Monat', async ({ page }) => {
    await prepareWeek(page);
    await page.goto('/#/woche/rueckblick');
    await page.getByRole('radiogroup', { name: 'Rückblick für' }).getByRole('radio', { name: 'Monat' }).click();
    await expect(page).toHaveURL(/#\/woche\/rueckblick\/monat\/2026-12$/);
    await expect(page.locator('.page-subtitle')).toHaveText('Dezember 2026 · laufender Monat');
    // Alle Trainings im Dezember liegen in dieser Woche
    await expect(page.locator('.rv-quote')).toContainText(/3 von \d+/);
    await expect(page.locator('.rv-tile-volume')).toContainText('1.355 kg');
    await expect(page.locator('.rv-heaviest-value')).toContainText('62,5');
    await expect(page.locator('li.rv-reason', { hasText: 'Keine Zeit' })).toContainText('1×');
    expect(await touchProblems(page)).toEqual([]);

    await page.getByRole('link', { name: 'Vorheriger Monat' }).click();
    await expect(page).toHaveURL(/#\/woche\/rueckblick\/monat\/2026-11$/);
    await expect(page.locator('.page-subtitle')).toHaveText('November 2026');
    await expect(page.locator('.rv-tile-volume')).toHaveCount(0);
    await page.getByRole('link', { name: 'Zum aktuellen Monat' }).click();
    await expect(page).toHaveURL(/#\/woche\/rueckblick\/monat\/2026-12$/);

    await page.getByRole('radio', { name: 'Woche' }).click();
    await expect(page.locator('.page-subtitle')).toContainText('laufende Woche');
  });

  test('Erfolge: Stufen erreicht mit Datum, passen sich nach Löschen an', async ({ page }) => {
    await prepareWeek(page);
    await page.goto('/#/analyse');
    await page.getByRole('navigation', { name: 'Analyse' }).getByRole('link', { name: 'Erfolge' }).click();
    await expect(page).toHaveURL(/#\/analyse\/erfolge$/);

    // 3 erledigte Einheiten → Stufe 1; 2 Trainings → Stufe 1; Volumen 1.355 kg → 1 t
    await expect(page.locator('.bd-summary-text')).toContainText('3 von 27 Erfolgen');
    await expect(page.locator('.bd-einheiten .bd-badge.is-reached')).toHaveCount(1);
    await expect(page.locator('.bd-einheiten .bd-badge.is-reached')).toHaveAttribute('aria-label', /erreicht am 14. Dezember 2026/);
    await expect(page.locator('.bd-trainings .bd-badge.is-reached')).toHaveCount(1);
    await expect(page.locator('.bd-volumen .bd-badge.is-reached')).toHaveAttribute('aria-label', /erreicht am 17. Dezember 2026/);
    await expect(page.locator('.bd-streak .bd-badge.is-reached')).toHaveCount(0);
    await expect(page.locator('.bd-einheiten .bd-progress-text')).toContainText('noch 7 bis 10');
    expect(await touchProblems(page)).toEqual([]);

    // Training vom Donnerstag löschen → 1-t-Stufe ist wieder offen
    await page.goto('/#/training/verlauf/seed-1-2026-12-17');
    await page.getByRole('button', { name: 'Training löschen' }).click();
    await page.getByRole('dialog', { name: 'Training löschen?' }).getByRole('button', { name: 'Löschen' }).click();
    await expect(page).toHaveURL(/#\/training\/verlauf$/);
    await page.goto('/#/analyse/erfolge');
    await expect(page.locator('.bd-volumen .bd-badge.is-reached')).toHaveCount(0);
    await expect(page.locator('.bd-volumen .bd-value')).toContainText('855 kg');
  });
});
