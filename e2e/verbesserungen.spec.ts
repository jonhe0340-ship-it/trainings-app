import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { check, openAt, openMenu, skip, streakValue, touchProblems, unitRow } from './helpers';

// Montag, 14.12.2026: Push + Bauch · Dienstag: Pull · Samstag, 19.12.: Ruhetag · Sonntag: Long Run
const MONDAY = '2026-12-14T09:00:00';
const SATURDAY = '2026-12-19T20:00:00';
// Mittwoch, 16.12.2026: Intervalle
const WEDNESDAY = '2026-12-16T09:00:00';

const ring = (page: Page) => page.locator('.ring');
const toast = (page: Page) => page.locator('.toast');

/** Waagerechtes Wischen per Pointer-Ereignissen (wie ein Finger). */
async function swipe(target: Locator, dx: number) {
  const box = await target.boundingBox();
  if (!box) throw new Error('Kein Wischbereich');
  const x = box.x + box.width / 2;
  const y = box.y + 200;
  const init = { pointerId: 7, isPrimary: true, pointerType: 'touch', bubbles: true };
  await target.dispatchEvent('pointerdown', { ...init, clientX: x, clientY: y });
  await target.dispatchEvent('pointerup', { ...init, clientX: x + dx, clientY: y + 6 });
}

test.describe('Heute auf einen Blick', () => {
  test('Begrüßung, Tagesring, Wochenstreifen und „Tag geschafft“', async ({ page }) => {
    await openAt(page, MONDAY);
    await expect(page.locator('.page-kicker')).toHaveText('Guten Morgen');
    await expect(ring(page)).toHaveAttribute('aria-label', '0 von 2 Aufgaben erledigt');

    const strip = page.getByRole('navigation', { name: 'Diese Woche' });
    await expect(strip.getByRole('link')).toHaveCount(7);
    await expect(strip.getByRole('link', { name: 'Montag, 14. Dez.: offen' })).toHaveAttribute('aria-current', 'date');
    await expect(strip.getByRole('link', { name: 'Samstag, 19. Dez.: Ruhetag' })).toBeVisible();

    await check(page, 'Push');
    await expect(ring(page)).toHaveAttribute('aria-label', '0 von 2 Aufgaben erledigt'); // Bauch fehlt noch
    await expect(strip.getByRole('link', { name: 'Montag, 14. Dez.: teilweise erledigt' })).toBeVisible();
    await expect(page.getByText('Tag geschafft')).toHaveCount(0);

    await check(page, 'Bauch');
    await expect(ring(page)).toHaveAttribute('aria-label', '1 von 2 Aufgaben erledigt');
    await expect(page.getByText('Tag geschafft')).toBeVisible();
    await expect(strip.getByRole('link', { name: 'Montag, 14. Dez.: alles erledigt' })).toBeVisible();

    // Tippen auf einen Tag öffnet ihn
    await strip.getByRole('link', { name: /^Dienstag/ }).click();
    await expect(page).toHaveURL(/#\/tag\/2026-12-15$/);
  });

  test('„Als Nächstes“ zeigt den nächsten Trainingstag, auch am Ruhetag', async ({ page }) => {
    await openAt(page, SATURDAY);
    await expect(page.locator('.page-kicker')).toHaveText('Guten Abend');
    await expect(ring(page)).toHaveAttribute('aria-label', '1 von 2 Aufgaben erledigt'); // Ruhetag zählt als erledigt
    const next = page.locator('.next-card');
    await expect(next).toContainText('Morgen');
    await expect(next).toContainText('Long Run');
    await next.click();
    await expect(page).toHaveURL(/#\/tag\/2026-12-20$/);
  });

  test('Streak-Kachel zeigt den Abstand zum Rekord', async ({ page }) => {
    // Rekord aufbauen (Mo + Di), dann 4 Tage Pause (Mi–Sa), So wieder anfangen
    await openAt(page, MONDAY);
    await check(page, 'Push');
    await check(page, 'Bauch');
    await page.clock.setFixedTime(new Date('2026-12-15T19:00:00+01:00'));
    await page.goto('/#/tag/2026-12-15');
    await check(page, 'Pull');
    await page.clock.setFixedTime(new Date('2026-12-20T19:00:00+01:00'));
    await page.goto('/#/heute');
    await expect(page.locator('.streak-main')).toContainText('Rekord 2 Tage');
    await expect(streakValue(page)).toHaveText('0 Tage');
    const units = page.locator('li.unit-row');
    for (const row of await units.all()) {
      const name = await row.locator('.unit-name').innerText();
      await check(page, name.trim());
    }
    await expect(page.locator('.streak-main')).toContainText('Noch 2 Tage bis zum neuen Rekord');
  });
});

test.describe('Rückgängig', () => {
  test('Erledigt zurücknehmen lässt sich mit der ursprünglichen Uhrzeit rückgängig machen', async ({ page }) => {
    await openAt(page, WEDNESDAY);
    await check(page, 'Intervalle');
    await expect(unitRow(page, 'intervalle')).toContainText('Erledigt · 09:00');

    await page.clock.setFixedTime(new Date('2026-12-16T11:30:00+01:00'));
    await openMenu(page, 'Intervalle', 'Rückgängig machen');
    await expect(toast(page)).toContainText('Intervalle: wieder offen');
    expect(await touchProblems(page)).toEqual([]);
    await toast(page).getByRole('button', { name: 'Rückgängig' }).click();
    await expect(toast(page)).toHaveCount(0);
    await expect(unitRow(page, 'intervalle')).toContainText('Erledigt · 09:00');

    // auch nach Neustart
    await page.reload();
    await expect(unitRow(page, 'intervalle')).toContainText('Erledigt · 09:00');
  });

  test('Überspringen lässt sich rückgängig machen', async ({ page }) => {
    await openAt(page, MONDAY);
    await skip(page, 'Push', 'Keine Zeit');
    await expect(unitRow(page, 'push')).toContainText('Übersprungen');
    await expect(toast(page)).toContainText('Push übersprungen');
    await toast(page).getByRole('button', { name: 'Rückgängig' }).click();
    await expect(unitRow(page, 'push')).toContainText('Offen');
  });

  test('Hinweis verschwindet beim Seitenwechsel', async ({ page }) => {
    await openAt(page, WEDNESDAY);
    await check(page, 'Intervalle');
    await openMenu(page, 'Intervalle', 'Rückgängig machen');
    await expect(toast(page)).toBeVisible();
    await page.getByRole('link', { name: 'Woche' }).click();
    await expect(toast(page)).toHaveCount(0);
  });
});

test.describe('Übungen im Alltag', () => {
  test('Heute verlinkt die Übungen der Einheit; Editor mit Vorschlägen, Volumen und Rückgängig', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await page.getByRole('button', { name: 'Push bearbeiten' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Push' })).toBeVisible();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Bankdrücken');
    await page.getByLabel('Bankdrücken, Satz 1: kg').fill('60');
    await page.getByLabel('Bankdrücken, Satz 1: Wiederholungen').fill('10');
    await expect(page.locator('.exercise-volume')).toHaveText('600 kg Volumen');
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 2: Name').fill('Dips');
    await page.getByLabel('Dips, Satz 1: Wiederholungen').fill('12');

    // Löschen ohne Rückfrage, aber mit „Rückgängig“
    await page.getByRole('button', { name: 'Bankdrücken löschen' }).click();
    await expect(page.getByLabel('Übung 1: Name')).toHaveValue('Dips');
    await expect(toast(page)).toContainText('Bankdrücken gelöscht');
    await toast(page).getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByLabel('Übung 1: Name')).toHaveValue('Bankdrücken');
    await expect(page.getByLabel('Bankdrücken, Satz 1: kg')).toHaveValue('60');
    await expect(page.locator('.page-subtitle')).toHaveText('Gespeichert');

    // Liste zeigt eine Vorschau der Übungen
    await page.getByRole('link', { name: 'Training' }).first().click();
    await expect(page.locator('.tpl-preview')).toHaveText('Bankdrücken · Dips');

    // Ein anderes Training schlägt bekannte Übungsnamen vor
    await page.getByRole('button', { name: 'Pull bearbeiten' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pull' })).toBeVisible();
    await expect(page.locator('datalist#exercise-names option')).toHaveCount(2);
    await expect(page.locator('datalist#exercise-names option[value="Bankdrücken"]')).toHaveCount(1);

    // Andere Tage: Übungen direkt an der Einheit (heute steht dort „Training starten“)
    await page.goto('/#/tag/2026-12-17');
    const links = unitRow(page, 'push').locator('.tpl-link');
    await expect(links).toHaveText(['Push']);
    expect(await touchProblems(page)).toEqual([]);
    await unitRow(page, 'push').getByRole('link', { name: 'Übungen von Push ansehen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Push' })).toBeVisible();
    await page.goto('/#/heute');
    await expect(unitRow(page, 'push').getByRole('button', { name: 'Push: Training starten' })).toBeVisible();
    await expect(unitRow(page, 'bauch').locator('.tpl-link')).toHaveCount(0);
  });
});

test.describe('Woche und Tage', () => {
  test('Woche: farbiger Fortschritt je Einheit und Wischen zum Blättern', async ({ page }) => {
    await openAt(page, MONDAY, '#/woche/2026-12-14');
    await expect(page.locator('.seg')).toHaveCount(10); // alle geplanten Einheiten der Woche
    await page.goto('/#/heute');
    await check(page, 'Push');
    await page.goto('/#/woche/2026-12-14');
    await expect(page.locator('.seg-done')).toHaveCount(1);
    await expect(page.locator('.seg-done')).toHaveCSS('background-color', 'rgb(217, 119, 75)'); // Push: Orange

    const main = page.locator('main.screen');
    await swipe(main, -120);
    await expect(page).toHaveURL(/#\/woche\/2026-12-21$/);
    await swipe(main, 120);
    await expect(page).toHaveURL(/#\/woche\/2026-12-14$/);
    // senkrechte/kurze Bewegung blättert nicht
    await swipe(main, 30);
    await expect(page).toHaveURL(/#\/woche\/2026-12-14$/);
  });

  test('Tag: vor und zurück zum Nachtragen', async ({ page }) => {
    await openAt(page, MONDAY, '#/tag/2026-12-14');
    await page.getByRole('link', { name: 'Nächster Tag' }).click();
    await expect(page).toHaveURL(/#\/tag\/2026-12-15$/);
    await expect(unitRow(page, 'pull')).toBeVisible();
    await page.getByRole('link', { name: 'Vorheriger Tag' }).click();
    await page.getByRole('link', { name: 'Vorheriger Tag' }).click();
    await expect(page).toHaveURL(/#\/tag\/2026-12-13$/);
    await swipe(page.locator('main.screen'), -120);
    await expect(page).toHaveURL(/#\/tag\/2026-12-14$/);
  });

  test('Tippen auf den aktiven Tab scrollt nach oben', async ({ page }) => {
    await openAt(page, MONDAY);
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
    await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Heute' }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page).toHaveURL(/#\/heute$/);
  });
});
