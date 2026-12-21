import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { check, openAt, streakValue, togglePick, touchProblems, unitRow } from './helpers';

// Donnerstag, 17.12.2026 (Plan heute: Push, Beine, Bauch)
const THURSDAY = '2026-12-17T09:00:00';

async function chooseMode(page: Page, value: 'plan' | 'frei' | 'ziele'): Promise<void> {
  await page.goto('/#/mehr/modus');
  await page.locator(`input[name="training-mode"][value="${value}"]`).click();
  await expect(page.locator(`input[name="training-mode"][value="${value}"]`)).toBeChecked();
}

async function markSick(page: Page, reason: 'Krank' | 'Verletzt'): Promise<void> {
  await page.getByRole('button', { name: 'Krank / Verletzt' }).click();
  await page.getByRole('group', { name: 'Grund' }).getByRole('button', { name: reason, exact: true }).click();
}

test.describe('Ganzer Tag krank / verletzt', () => {
  test('Mit Plan: offene Einheiten übersprungen, Streak pausiert, zurücknehmen', async ({ page }) => {
    await openAt(page, THURSDAY, '#/heute');
    await check(page, 'Push');
    await markSick(page, 'Krank');
    await expect(page.locator('.sk-banner .sk-title')).toHaveText('Heute krank');
    // Trotzdem trainiert → zählt als Trainingstag
    await expect(page.locator('.sk-sub')).toContainText('Trotzdem trainiert');
    await expect(unitRow(page, 'bauch')).toContainText('Krank');
    await expect(unitRow(page, 'push')).not.toContainText('Krank');
    expect(await touchProblems(page)).toEqual([]);

    await page.getByRole('button', { name: 'Krank/Verletzt zurücknehmen' }).click();
    await expect(page.locator('.sk-banner')).toHaveCount(0);
    await expect(unitRow(page, 'bauch')).not.toContainText('Krank');
    await expect(page.getByRole('button', { name: 'Krank / Verletzt' })).toBeVisible();
  });

  test('Ohne Plan: kein Überspringen, Kranktage friert Streak ein, Rückblick, Kalender, Ziele', async ({ page }) => {
    await openAt(page, '2026-12-14T09:00:00', '#/heute');
    await chooseMode(page, 'ziele');
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Einheit hinzufügen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Einheiten für diesen Tag' });
    await togglePick(page, 'Pull');
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(unitRow(page, 'pull')).toBeVisible();
    await expect(unitRow(page, 'pull').getByRole('button', { name: /überspringen/ })).toHaveCount(0);
    await check(page, 'Pull');

    // Di–Fr krank nachtragen (4 Tage), heute Samstag noch offen
    await openAt(page, '2026-12-19T09:00:00', '#/heute');
    for (const d of ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']) {
      await page.goto(`/#/tag/${d}`);
      await markSick(page, d === '2026-12-18' ? 'Verletzt' : 'Krank');
      await expect(page.locator('.sk-banner')).toBeVisible();
    }
    await page.goto('/#/heute');
    // Ohne Kranktage wäre die Streak nach 4 Pausentagen weg
    await expect(streakValue(page)).toHaveText('1 Tag');
    await expect(page.locator('.gl-sick')).toHaveText('4 Tage krank');

    await page.goto('/#/woche/rueckblick');
    await expect(page.locator('.rv-sick')).toContainText('4 Tage krank oder verletzt');
    await page.goto('/#/woche/monat');
    await expect(page.locator('a.cal-cell[data-date="2026-12-18"]')).toHaveClass(/cal-sick/);
    await expect(page.locator('a.cal-cell[data-date="2026-12-18"]')).toHaveAttribute('aria-label', /verletzt/);
    await expect(page.locator('.cal-legend-sick')).toContainText('Krank/verletzt: 4');
    expect(await touchProblems(page)).toEqual([]);
  });
});
