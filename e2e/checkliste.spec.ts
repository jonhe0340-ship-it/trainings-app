import { expect, test } from '@playwright/test';
import { check, openAt, seedDayNotes, touchProblems } from './helpers';

test('Checkliste oben auf Heute: springt hin, wandert erledigt nach unten; Befindens-Wert', async ({ page }) => {
  await openAt(page, '2026-12-17T18:00:00');
  // Gestern: 8 h, Stimmung 5, Energie 5 → 100
  await seedDayNotes(page, [{ date: '2026-12-16', sleepHours: 8, mood: 5, energy: 5 }]);
  const score = page.getByRole('img', { name: /^Befinden:/ });
  await expect(score).toHaveAttribute('aria-label', 'Befinden: heute noch nicht eingetragen, gestern 100 von 100');

  const open = page.locator('.tc-open');
  await expect(open.locator('.tc-label')).toHaveText(['Eintragen, wie es dir geht', 'Trainieren']);
  await expect(page.locator('.tc-done')).toHaveCount(0);
  const ring = page.locator('.ring');
  await expect(ring).toHaveText('0/2');
  expect(await touchProblems(page)).toEqual([]);

  // Antippen springt zur Tagesnotiz
  await open.getByRole('button', { name: 'Eintragen, wie es dir geht' }).click();
  await expect(page.locator('#heute-befinden')).toBeInViewport();
  await page.getByLabel('Schlaf letzte Nacht (Stunden)').fill('5');
  await page.getByLabel('Schlaf letzte Nacht (Stunden)').press('Enter');
  await page.getByRole('radio', { name: 'Stimmung 4' }).click();
  await expect(open.locator('.tc-label')).toHaveCount(2); // Energie fehlt noch
  await page.getByRole('radio', { name: 'Energie 3' }).click();

  await expect(open.locator('.tc-label')).toHaveText(['Trainieren']);
  await expect(page.locator('.tc-done .tc-label')).toHaveText(['Eintragen, wie es dir geht']);
  // 5 h, Stimmung 4, Energie 3 → 54
  await expect(score).toHaveAttribute('aria-label', 'Befinden: heute 54, gestern 100 von 100');
  await expect(score.locator('.wb-ring-gross .wb-ring-number')).toHaveText('54');

  await expect(ring).toHaveText('1/2');

  // Training: erledigt, wenn alle geplanten Einheiten eingetragen sind
  await open.getByRole('button', { name: 'Trainieren' }).click();
  await expect(page.locator('#heute-einheiten')).toBeInViewport();
  await check(page, 'Push');
  await check(page, 'Beine');
  await expect(open.locator('.tc-label')).toHaveText(['Trainieren']); // Bauch fehlt noch
  await check(page, 'Bauch');
  await expect(page.locator('.tc-open')).toHaveCount(0);
  await expect(ring).toHaveAttribute('aria-label', '2 von 2 Aufgaben erledigt');
  await expect(page.locator('.tc-done .tc-label')).toHaveText(['Eintragen, wie es dir geht', 'Trainieren']);

  // Am nächsten Tag ist die Liste wieder offen
  await openAt(page, '2026-12-18T08:00:00');
  await expect(page.locator('.tc-open .tc-label')).toHaveText(['Eintragen, wie es dir geht', 'Trainieren']);
  await expect(page.getByRole('img', { name: /^Befinden:/ })).toHaveAttribute('aria-label', 'Befinden: heute noch nicht eingetragen, gestern 54 von 100');
});

test('Checkliste: krank/verletzt zählt als Training eingetragen', async ({ page }) => {
  await openAt(page, '2026-12-17T10:00:00');
  await page.getByRole('button', { name: 'Krank / Verletzt' }).click();
  await page.getByRole('group', { name: 'Grund' }).getByRole('button', { name: 'Verletzt', exact: true }).click();
  await expect(page.locator('.tc-open .tc-label')).toHaveText(['Eintragen, wie es dir geht']);
  await expect(page.locator('.tc-done .tc-label')).toHaveText(['Trainieren']);
});

test('Ruhetag laut Plan: „Trainieren“ bleibt nicht offen', async ({ page }) => {
  await openAt(page, '2026-12-19T10:00:00'); // Samstag: im Standardplan nichts geplant
  await expect(page.locator('.tc-open .tc-label')).toHaveText(['Eintragen, wie es dir geht']);
  await expect(page.locator('.tc-done .tc-label')).toHaveText(['Ruhetag']);
});
