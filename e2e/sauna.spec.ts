import { expect, test } from '@playwright/test';
import { openAt, seedDayNotes, touchProblems } from './helpers';

const SHOTS = process.env.SCREENSHOTS;

test('Sauna: auf Heute eintragen und in der Analyse sehen, ob sie wirkt', async ({ page }) => {
  await openAt(page, '2026-12-17T20:00:00');
  // Morgens schon bewertet (Karte zusammengeklappt) – Sauna geht trotzdem mit einem Tipp
  await seedDayNotes(page, [{ date: '2026-12-17', sleepHours: 7, mood: 4, energy: 3 }]);
  const toggle = page.getByRole('switch', { name: 'In der Sauna gewesen' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.dn-compact')).toBeVisible();
  expect(await touchProblems(page)).toEqual([]);
  if (SHOTS) {
    await toggle.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/sauna-heute.png` });
  }

  // Zu wenige Tage: ehrlicher Hinweis
  await page.goto('/#/analyse/befinden');
  const area = (name: string) => page.getByRole('radiogroup', { name: 'Bereich' }).getByRole('radio', { name }).click();
  await area('Einflüsse');
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Wirkt die Sauna?' }) });
  await expect(section).toContainText('1 Saunatag im Zeitraum');
  await expect(section).toContainText('Noch zu wenig für einen Vergleich');

  // 8 Wochen, jeden 4. Tag Sauna, danach 1 h mehr Schlaf
  const notes = Array.from({ length: 56 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 9, 22 + i));
    return {
      date: d.toISOString().slice(0, 10),
      sleepHours: 7 + (i % 3) * 0.2 + (i % 4 === 1 ? 1 : 0),
      mood: 3 + (i % 2),
      energy: 3 + (i % 4 === 1 ? 1 : 0),
      ...(i % 4 === 0 ? { sauna: true as const } : {}),
    };
  });
  await seedDayNotes(page, notes);
  await expect(page.locator('.pt-list')).toContainText('Nach Saunatagen schläfst du');
  await area('Einflüsse');
  await expect(section).toContainText('15 Saunatage im Zeitraum'); // 14 + heute
  await expect(section.locator('.ef-row', { hasText: 'Schlaf in der Nacht danach' })).toContainText(/\+(5\d min|1 h)/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (SHOTS) {
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/sauna-analyse.png` });
  }
});
