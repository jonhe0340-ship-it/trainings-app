import { expect, test } from '@playwright/test';
import { openAt, openMenu, seedWorkouts, touchProblems, unitRow } from './helpers';

// Montag, 14.12.2026: Push + Bauch geplant
const MONDAY = '2026-12-14T19:30:00';

test.describe('Einheiten auf Heute: kein Abhak-Kreis, ⋯-Menü', () => {
  test('nur „Training starten“; erledigt durch Training; Löschen und Neu anfangen mit Rückfrage', async ({ page }) => {
    await openAt(page, MONDAY);
    // Kein Antippen zum Abhaken mehr – nur Training starten
    await expect(page.getByRole('button', { name: 'Push abhaken', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Push: Training starten' })).toBeVisible();
    // Offen: Menü bietet nur Überspringen
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    const menu = page.getByRole('dialog', { name: 'Push' });
    await expect(menu.getByRole('button', { name: 'Überspringen' })).toBeVisible();
    await expect(menu.getByRole('button', { name: /löschen|Neu anfangen/ })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // Training beendet (direkt angelegt) → erledigt
    await seedWorkouts(page, [{ date: '2026-12-14', unit: 'push', title: 'Push', exercises: [['Bankdrücken', [[60, 8]]]] }]);
    await expect(unitRow(page, 'push')).toContainText('Erledigt');
    expect(await touchProblems(page)).toEqual([]);

    // Löschen: Rückfrage, Abbrechen ändert nichts
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    await menu.getByRole('button', { name: 'Training löschen' }).click();
    const ask = page.getByRole('dialog', { name: 'Push löschen?' });
    await expect(ask).toContainText('nicht rückgängig');
    await ask.getByRole('button', { name: 'Abbrechen' }).click();
    await page.keyboard.press('Escape');
    await expect(unitRow(page, 'push')).toContainText('Erledigt');

    // Neu anfangen: löscht Training, öffnet den Start
    await page.getByRole('button', { name: 'Push: Optionen' }).click();
    await menu.getByRole('button', { name: 'Neu anfangen' }).click();
    await page.getByRole('dialog', { name: 'Push neu anfangen?' }).getByRole('button', { name: 'Löschen und neu starten' }).click();
    await expect(page.getByRole('dialog')).toBeVisible(); // Start-Blatt
    await page.keyboard.press('Escape');
    await expect(unitRow(page, 'push')).toContainText('Offen');
    await expect(unitRow(page, 'push').getByRole('link', { name: 'Push: Training ansehen' })).toHaveCount(0);
    // Training wirklich weg
    await page.goto('/#/training/verlauf');
    await expect(page.locator('.history-row')).toHaveCount(0);
  });

  test('Läufe: auch ohne Kreis; Lauf im ⋯-Menü löschen macht die Einheit wieder offen', async ({ page }) => {
    await openAt(page, '2026-12-16T19:30:00'); // Mittwoch: Intervalle
    const row = unitRow(page, 'intervalle');
    await expect(row).toContainText('Offen');
    await expect(page.locator('.unit-row .check')).toHaveCount(0);

    await row.getByRole('link', { name: 'Intervalle: Lauf eintragen' }).click();
    await page.getByLabel('Distanz (km)').fill('6');
    await page.getByLabel('Zeit', { exact: true }).fill('33:00');
    await page.getByRole('button', { name: 'Lauf speichern' }).click();
    await expect(page.locator('.stat-tile', { hasText: 'Distanz' })).toContainText('6 km');
    // Zurück-Pfeil nach dem Eintragen: Heute
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/#\/heute$/);
    await expect(row).toContainText('Erledigt');

    await openMenu(page, 'Intervalle', 'Lauf löschen');
    const ask = page.getByRole('dialog', { name: 'Intervalle löschen?' });
    await expect(ask).toContainText('Der gespeicherte Lauf wird gelöscht');
    await ask.getByRole('button', { name: 'Löschen', exact: true }).click();
    await expect(row).toContainText('Offen');
    await page.goto('/#/training/verlauf');
    await expect(page.locator('.run-history-row')).toHaveCount(0);
  });

  test('Zurück führt immer zur Seite davor, Schritt für Schritt', async ({ page }) => {
    await openAt(page, MONDAY);
    await seedWorkouts(page, [{ date: '2026-12-14', unit: 'push', title: 'Push', exercises: [['Bankdrücken', [[60, 8]]]] }]);
    const back = page.locator('.back-link');
    // Von Heute → zurück zu Heute, auch nach Bearbeiten
    await page.getByRole('link', { name: 'Push: Training ansehen' }).click();
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await back.click();
    await expect(page).toHaveURL(/#\/heute$/);
    // Monatskalender → Tag → Training → derselbe Weg zurück (nicht „Woche“ oder „Heute“)
    await page.goto('/#/woche/monat');
    await page.locator('a[href="#/tag/2026-12-14"]').click();
    await page.getByRole('link', { name: 'Push: Training ansehen' }).click();
    await expect(page).toHaveURL(/#\/training\/verlauf\/.+/);
    await page.reload(); // auch nach dem Neuladen
    await back.click();
    await expect(page).toHaveURL(/#\/tag\/2026-12-14$/);
    await back.click();
    await expect(page).toHaveURL(/#\/woche\/monat$/);
    // Heute → Einstellung → zurück zu Heute statt „Mehr“
    await page.goto('/#/heute');
    await page.goto('/#/mehr/timer');
    await back.click();
    await expect(page).toHaveURL(/#\/heute$/);
  });

  test('Zurück ohne Seite davor: sinnvolle Übersicht', async ({ page }) => {
    await openAt(page, MONDAY, '#/mehr/timer');
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/#\/mehr$/);
  });
});
