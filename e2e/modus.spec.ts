import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { check, openAt, togglePick, touchProblems, unitRow } from './helpers';

// Donnerstag, 17.12.2026 – die Woche läuft seit Montag, 14.12.
const THURSDAY = '2026-12-17T09:00:00';

async function chooseMode(page: Page, value: 'plan' | 'frei' | 'ziele'): Promise<void> {
  await page.goto('/#/mehr/modus');
  await expect(page.getByRole('heading', { level: 1, name: 'Trainingsmodus' })).toBeVisible();
  await page.locator(`input[name="training-mode"][value="${value}"]`).click();
  await expect(page.locator(`input[name="training-mode"][value="${value}"]`)).toBeChecked();
}

/** Im Modus ohne Plan eine Einheit für heute hinzufügen. */
async function addUnit(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Einheit hinzufügen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Einheiten für diesen Tag' });
  await togglePick(page, name);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
}

test.describe('Trainingsmodus', () => {
  test('Ohne Plan: frei eintragen, Wochen-Streak, Tages-Streaks pausieren, zurück zum Plan', async ({ page }) => {
    await openAt(page, THURSDAY, '#/heute');
    // Laut Plan heute: Push, Beine, Bauch
    await expect(unitRow(page, 'push')).toBeVisible();

    await chooseMode(page, 'frei');
    await expect(page.getByText('Ein Wechsel gilt ab heute.')).toBeVisible();
    expect(await touchProblems(page)).toEqual([]);

    await page.goto('/#/heute');
    await expect(page.getByText('Noch nichts eingetragen')).toBeVisible();
    await expect(unitRow(page, 'push')).toHaveCount(0);
    await addUnit(page, 'Pull');
    await expect(unitRow(page, 'pull')).toBeVisible();
    // Ohne Plan gibt es nichts zu überspringen
    await expect(page.getByRole('button', { name: 'Pull überspringen' })).toHaveCount(0);
    await check(page, 'Pull');

    const tile = page.locator('.gl-week-streak');
    await expect(tile).toContainText('Wochen-Streak');
    await expect(tile).toContainText('Wochen mit mindestens einem Training');
    await expect(tile).toContainText('1 Woche');
    await expect(tile).toContainText('Diese Woche geschafft');
    await expect(page.getByText(/Tages-Streaks pausieren/)).toBeVisible();
    await expect(page.locator('.gl-done-text')).toHaveText('1 Einheit erledigt');
    expect(await touchProblems(page)).toEqual([]);

    // Frühere Tage behalten ihren Plan (Montag: Push, Bauch)
    await page.goto('/#/tag/2026-12-14');
    await expect(unitRow(page, 'push')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Plan ändern' })).toBeVisible();

    // Wochenplan zeigt einen Hinweis
    await page.goto('/#/mehr/plan');
    await expect(page.getByText('Gerade trainierst du ohne Wochenplan.')).toBeVisible();

    // Zurück zum Plan: heute gilt wieder der Wochenplan, Pull bleibt als erledigt erhalten
    await chooseMode(page, 'plan');
    await page.goto('/#/heute');
    await expect(unitRow(page, 'push')).toBeVisible();
    await expect(page.locator('.gl-week-streak')).toHaveCount(0);
  });

  test('Ohne Plan mit Wochenzielen: Standardziele, Fortschritt, eigenes Ziel', async ({ page }) => {
    await openAt(page, THURSDAY, '#/heute');
    await chooseMode(page, 'ziele');

    // Standardziele: Kraft 4×, Cardio 3×
    await expect(page.getByRole('button', { name: 'Kraft bearbeiten' })).toContainText('4× pro Woche');
    await expect(page.getByRole('button', { name: 'Cardio bearbeiten' })).toContainText('3× pro Woche');

    // Eigenes Ziel: 1× Push oder Pull
    await page.getByRole('button', { name: 'Ziel hinzufügen' }).click();
    const sheet = page.getByRole('dialog', { name: 'Neues Ziel' });
    await sheet.getByRole('textbox', { name: 'Name' }).fill('Oberkörper');
    await sheet.getByRole('button', { name: 'Weniger' }).click();
    await sheet.getByRole('button', { name: 'Weniger' }).click();
    await expect(sheet.locator('.md-stepper-value')).toContainText('1×');
    await sheet.getByText('Einheiten auswählen', { exact: true }).click();
    await sheet.getByRole('button', { name: 'Speichern' }).click();
    await expect(sheet.getByRole('alert')).toHaveText('Wähle mindestens eine Einheit aus.');
    await togglePick(page, 'Push');
    await togglePick(page, 'Pull');
    await sheet.getByRole('button', { name: 'Speichern' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('button', { name: 'Oberkörper bearbeiten' })).toContainText('Zählt: Push, Pull');
    expect(await touchProblems(page)).toEqual([]);

    await page.goto('/#/heute');
    await addUnit(page, 'Push');
    await check(page, 'Push');
    const goals = page.locator('.gl-card');
    await expect(goals.getByRole('progressbar', { name: 'Kraft: 1 von 4 diese Woche' })).toBeVisible();
    await expect(goals.getByRole('progressbar', { name: 'Cardio: 0 von 3 diese Woche' })).toBeVisible();
    await expect(goals.getByRole('progressbar', { name: 'Oberkörper: 1 von 1 diese Woche' })).toBeVisible();
    await expect(goals.locator('.gl-summary')).toHaveText('1 von 3 Zielen erreicht');
    await expect(page.locator('.gl-week-streak')).toContainText('Wochen mit allen Zielen');
    await expect(page.locator('.gl-week-streak')).toContainText('Diese Woche noch offen');

    // Woche zeigt die Ziele statt der Plan-Quote
    await page.goto('/#/woche');
    await expect(page.locator('.gl-card')).toBeVisible();
    await expect(page.locator('.progress-card')).toHaveCount(0);

    // Ziel löschen und rückgängig machen
    await page.goto('/#/mehr/modus');
    await page.getByRole('button', { name: 'Cardio löschen' }).click();
    await expect(page.getByRole('button', { name: 'Cardio bearbeiten' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByRole('button', { name: 'Cardio bearbeiten' })).toBeVisible();
  });
});
