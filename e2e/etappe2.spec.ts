import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { check, openAt, togglePick, touchProblems, unitRow } from './helpers';

// Montag, 14.12.2026: Push + Bauch · Mittwoch, 16.12.: Intervalle · Samstag, 19.12.: Ruhetag
const MONDAY = '2026-12-14T09:00:00';
const WEDNESDAY = '2026-12-16T18:30:00';
const SATURDAY = '2026-12-19T10:00:00';

const dayRow = (page: Page, date: string) => page.locator(`a.day-row[href="#/tag/${date}"]`);

async function openPlanSheet(page: Page) {
  await page.getByRole('button', { name: 'Plan ändern' }).click();
  const dialog = page.getByRole('dialog', { name: 'Plan ändern' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('Plan ändern', () => {
  test('nur dieser Tag: einmalig anders, andere Wochen bleiben', async ({ page }) => {
    await openAt(page, MONDAY);
    const dialog = await openPlanSheet(page);
    await togglePick(page, 'Bauch');
    await togglePick(page, 'Beine');
    await expect(dialog.getByRole('checkbox', { name: 'Bauch' })).not.toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Nur dieser Tag' })).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.getByText('Nur am 14.12.2026. Der Wochenplan bleibt, wie er ist.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(dialog).toBeHidden();

    await expect(page.locator('li.unit-row')).toHaveCount(2);
    await expect(unitRow(page, 'beine')).toBeVisible();
    await expect(unitRow(page, 'bauch')).toHaveCount(0);
    await expect(page.getByText('Nur für diesen Tag geändert')).toBeVisible();

    await page.goto('/#/woche/2026-12-14');
    await expect(dayRow(page, '2026-12-14')).toContainText('Beine');
    await page.goto('/#/woche/2026-12-21');
    await expect(dayRow(page, '2026-12-21')).toContainText('Bauch');

    await page.goto('/#/heute');
    const again = await openPlanSheet(page);
    await expect(again.getByText('Laut Wochenplan: Push, Bauch')).toBeVisible();
    await again.getByRole('button', { name: 'Auf Wochenplan zurücksetzen' }).click();
    await expect(unitRow(page, 'bauch')).toBeVisible();
    await expect(page.getByText('Nur für diesen Tag geändert')).toHaveCount(0);
  });

  test('dauerhaft ab heute: frühere Wochen behalten ihren Plan', async ({ page }) => {
    await openAt(page, WEDNESDAY);
    const dialog = await openPlanSheet(page);
    const save = dialog.getByRole('button', { name: 'Speichern' });
    await expect(save).toBeDisabled(); // noch nichts geändert
    await togglePick(page, 'Intervalle');
    await togglePick(page, 'Pull');
    await dialog.getByRole('radio', { name: 'Dauerhaft' }).click();
    await expect(dialog.getByText('Jeden Mittwoch ab heute. Frühere Wochen behalten ihren Plan.')).toBeVisible();
    await save.click();
    await expect(dialog).toBeHidden();
    await expect(unitRow(page, 'pull')).toBeVisible();

    await page.goto('/#/woche/2026-12-21');
    await expect(dayRow(page, '2026-12-23')).toContainText('Pull');
    await page.goto('/#/woche/2026-12-07');
    await expect(dayRow(page, '2026-12-09')).toContainText('Intervalle');

    await page.goto('/#/mehr/plan');
    await expect(page.getByText('Gültig seit 16.12.2026')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mittwoch ändern' })).toContainText('Pull');
  });

  test('vergangene Tage: nur einzeln, mit Hinweis auf vorhandene Einträge', async ({ page }) => {
    await openAt(page, WEDNESDAY, '#/tag/2026-12-14');
    await check(page, 'Push');
    const dialog = await openPlanSheet(page);
    await expect(dialog.getByRole('radio', { name: 'Dauerhaft' })).toHaveCount(0);
    await expect(dialog.getByText('Vergangene Tage änderst du nur einzeln.', { exact: false })).toBeVisible();
    const warning = dialog.getByText('Schon eingetragen', { exact: true });
    await togglePick(page, 'Push');
    await expect(warning).toBeVisible();
    await expect(dialog).toContainText('Push ist an diesem Tag schon eingetragen.');
    await togglePick(page, 'Push');
    await expect(warning).toHaveCount(0);
  });

  test('Wochenplan unter Mehr: Tag ab heute ändern', async ({ page }) => {
    await openAt(page, SATURDAY, '#/mehr/plan');
    await page.getByRole('button', { name: 'Samstag ändern' }).click();
    const dialog = page.getByRole('dialog', { name: 'Samstag ändern' });
    await togglePick(page, 'Beine');
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Samstag ändern' })).toContainText('Beine');
    await page.goto('/#/heute');
    await expect(unitRow(page, 'beine')).toBeVisible();
    await page.goto('/#/woche/2026-12-07');
    await expect(dayRow(page, '2026-12-12')).toContainText('Ruhetag');
  });
});

test.describe('Einheitstypen', () => {
  test('eigenen Typ anlegen, einplanen, archivieren', async ({ page }) => {
    await openAt(page, SATURDAY, '#/mehr/einheiten');
    await page.getByRole('button', { name: 'Neuer Einheitstyp' }).click();
    const dialog = page.getByRole('dialog', { name: 'Neuer Einheitstyp' });
    const name = dialog.getByRole('textbox', { name: 'Name' });
    await name.fill('push');
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('„Push“ gibt es schon.');

    await name.fill('Yoga');
    await dialog.locator('label.swatch[title="Oliv"]').click();
    await dialog.getByRole('radio', { name: 'Sonstiges' }).click();
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Yoga bearbeiten' })).toContainText('Sonstiges');

    // Heute (Samstag) einplanen
    await page.goto('/#/heute');
    const plan = await openPlanSheet(page);
    await togglePick(page, 'Yoga');
    await plan.getByRole('button', { name: 'Speichern' }).click();
    const yoga = page.locator('li.unit-row', { hasText: 'Yoga' });
    await expect(yoga).toBeVisible();
    await expect(yoga.locator('.color-dot')).toHaveCSS('background-color', 'rgb(125, 154, 60)');

    // benutzt → nicht löschbar, aber archivierbar
    await page.goto('/#/mehr/einheiten');
    await page.getByRole('button', { name: 'Yoga bearbeiten' }).click();
    const edit = page.getByRole('dialog', { name: 'Einheitstyp bearbeiten' });
    await expect(edit.getByText('Löschen geht nicht', { exact: false })).toBeVisible();
    await expect(edit.getByRole('button', { name: 'Löschen' })).toHaveCount(0);
    await edit.getByRole('button', { name: 'Archivieren' }).click();
    await expect(page.getByRole('heading', { name: 'Archiviert' })).toBeVisible();

    // Bestehender Plan behält Yoga, neue Auswahl bietet es nicht mehr an
    await page.goto('/#/heute');
    await expect(yoga).toBeVisible();
    await page.goto('/#/tag/2026-12-20');
    const other = await openPlanSheet(page);
    await expect(other.getByRole('checkbox', { name: 'Yoga' })).toHaveCount(0);
  });

  test('unbenutzter Typ lässt sich löschen', async ({ page }) => {
    await openAt(page, MONDAY, '#/mehr/einheiten');
    await page.getByRole('button', { name: 'Neuer Einheitstyp' }).click();
    const dialog = page.getByRole('dialog', { name: 'Neuer Einheitstyp' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Klettern');
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('button', { name: 'Klettern bearbeiten' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByRole('button', { name: 'Klettern bearbeiten' })).toHaveCount(0);
  });
});

test.describe('Vorlagen', () => {
  test('anlegen mit Übungen, Sätzen (kg mit Komma) und Notiz; bleibt nach Neustart', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await page.getByRole('button', { name: 'Neue Vorlage für Push' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Push A' })).toBeVisible();

    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Bankdrücken');
    await page.getByLabel('Notiz zu Bankdrücken').fill('Griff schulterbreit');
    await page.getByLabel('Bankdrücken, Satz 1: kg').fill('62,5');
    await page.getByLabel('Bankdrücken, Satz 1: Wiederholungen').fill('8');
    await page.getByRole('button', { name: 'Bankdrücken: Satz hinzufügen' }).click();
    await expect(page.getByLabel('Bankdrücken, Satz 2: kg')).toHaveValue('62,5');
    await expect(page.getByLabel('Bankdrücken, Satz 2: Wiederholungen')).toHaveValue('8');

    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 2: Name').fill('Dips');
    await page.getByLabel('Dips, Satz 1: Wiederholungen').fill('12');

    // Ungültiges wird markiert und nicht gespeichert
    const kg = page.getByLabel('Dips, Satz 1: kg');
    await kg.fill('abc');
    await expect(kg).toHaveAttribute('aria-invalid', 'true');
    await kg.blur();
    await expect(kg).toHaveValue('');

    // Reihenfolge der Übungen
    await page.getByRole('button', { name: 'Dips nach oben' }).click();
    await expect(page.getByLabel('Übung 1: Name')).toHaveValue('Dips');
    await expect(page.locator('.page-subtitle')).toHaveText('Gespeichert');

    await page.reload();
    await expect(page.getByLabel('Übung 1: Name')).toHaveValue('Dips');
    await expect(page.getByLabel('Übung 2: Name')).toHaveValue('Bankdrücken');
    await expect(page.getByLabel('Bankdrücken, Satz 1: kg')).toHaveValue('62,5');
    await expect(page.getByLabel('Notiz zu Bankdrücken')).toHaveValue('Griff schulterbreit');
    await expect(page.getByLabel('Dips, Satz 1: kg')).toHaveValue('');

    await page.getByRole('link', { name: 'Training' }).first().click();
    await expect(page.locator('.tpl-row')).toContainText('Push A');
    await expect(page.locator('.tpl-row')).toContainText('2 Übungen · 3 Sätze');
  });

  test('Änderung kurz vor dem Verlassen geht nicht verloren', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await page.getByRole('button', { name: 'Neue Vorlage für Pull' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('Rücken schwer');
    // sofort weg, ohne die Speicherpause abzuwarten
    await page.getByRole('link', { name: 'Training' }).first().click();
    await expect(page.locator('.tpl-row')).toContainText('Rücken schwer');
  });

  test('duplizieren, sortieren, löschen', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    const names = page.locator('.tpl-row .link-row-label');
    await page.getByRole('button', { name: 'Neue Vorlage für Push' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Push A' })).toBeVisible();
    await page.getByRole('link', { name: 'Training' }).first().click();
    await page.getByRole('button', { name: 'Neue Vorlage für Push' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Push B' })).toBeVisible();
    await page.getByRole('button', { name: 'Duplizieren' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Push B (Kopie)' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Name' }).fill('Push C');
    await page.getByRole('link', { name: 'Training' }).first().click();
    await expect(names).toHaveText(['Push A', 'Push B', 'Push C']);

    await page.getByRole('button', { name: 'Sortieren' }).click();
    await page.getByRole('button', { name: 'Push C nach oben' }).click();
    await page.getByRole('button', { name: 'Push C nach oben' }).click();
    await expect(page.getByRole('button', { name: 'Push C nach oben' })).toBeDisabled();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(names).toHaveText(['Push C', 'Push A', 'Push B']);
    await page.reload();
    await expect(names).toHaveText(['Push C', 'Push A', 'Push B']);

    await page.locator('.tpl-row', { hasText: 'Push A' }).click();
    await page.getByRole('button', { name: 'Vorlage löschen' }).click();
    await page.getByRole('dialog', { name: 'Vorlage löschen?' }).getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Training' })).toBeVisible();
    await expect(names).toHaveText(['Push C', 'Push B']);
  });

  test('Editor und Blätter sind iPhone-tauglich', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await page.getByRole('button', { name: 'Neue Vorlage für Push' }).click();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByRole('button', { name: 'Übung 1: Satz hinzufügen' }).click();
    expect(await touchProblems(page)).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.goto('/#/heute');
    await openPlanSheet(page);
    expect(await touchProblems(page)).toEqual([]);

    await page.goto('/#/mehr/einheiten');
    await page.getByRole('button', { name: 'Neuer Einheitstyp' }).click();
    expect(await touchProblems(page)).toEqual([]);
  });
});
