import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

test('App startet nach dem ersten Besuch auch ohne Netz', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  // Warten, bis der Service Worker alles zwischengespeichert hat und die Seite kontrolliert.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  // Dezenter Hinweis; verschwindet wieder, sobald Netz da ist
  await expect(page.locator('.offline-pill')).toHaveText('Offline – alles funktioniert weiter');
  await page.getByRole('link', { name: 'Woche' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Woche' })).toBeVisible();
  // Erst bei Bedarf geladene Seiten kommen offline aus dem Zwischenspeicher
  await page.getByRole('link', { name: 'Analyse' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Analyse' })).toBeVisible();
  await page.goto('/#/mehr/rekorde');
  await expect(page.getByRole('heading', { level: 1, name: 'Rekorde' })).toBeVisible();
  await page.goto('/#/woche/rueckblick/monat');
  await expect(page.locator('.page-subtitle')).toContainText('Monat');

  await page.goto('/#/mehr');
  await expect(page.locator('.app-online')).toHaveText('Offline');

  // Manifest für „Zum Home-Bildschirm“
  await context.setOffline(false);
  await expect(page.locator('.offline-pill')).toHaveCount(0);
  await expect(page.locator('.app-online')).toHaveText('Online');
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ lang: 'de', display: 'standalone', short_name: 'Training' });
});

test('Update: Hinweis „Neue Version verfügbar“, nach „Jetzt laden“ sind alle Daten noch da', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // Daten anlegen: Tagesnotiz über die Oberfläche
  await page.getByRole('radio', { name: 'Stimmung 4' }).click();
  await page.getByRole('radio', { name: 'Energie 3' }).click();
  await expect(page.getByRole('radio', { name: 'Stimmung 4' })).toHaveAttribute('aria-checked', 'true');
  const before = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('trainings-app');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const all = await new Promise<unknown[]>((res) => {
      const q = db.transaction('dayNotes').objectStore('dayNotes').getAll();
      q.onsuccess = () => res(q.result);
    });
    db.close();
    return JSON.stringify(all);
  });
  expect(before).toContain('"mood":4');

  // Neue Version simulieren: sw.js auf dem Server bekommt anderen Inhalt (wie nach einem neuen Build)
  const swFile = fileURLToPath(new URL('../dist/sw.js', import.meta.url));
  const original = readFileSync(swFile, 'utf8');
  writeFileSync(swFile, original + '\n// neue Version ' + Date.now());
  try {
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });
    await expect(page.locator('.update-banner')).toContainText('Neue Version verfügbar');
  } finally {
    writeFileSync(swFile, original);
  }
  const banner = page.locator('.update-banner');
  await expect(banner).toContainText('Neue Version verfügbar');
  await banner.getByRole('button', { name: 'Jetzt laden' }).click();

  // Seite lädt neu, neue Version aktiv, Daten unverändert
  await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
  await expect(banner).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Stimmung 4' })).toHaveAttribute('aria-checked', 'true');
  const after = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('trainings-app');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const all = await new Promise<unknown[]>((res) => {
      const q = db.transaction('dayNotes').objectStore('dayNotes').getAll();
      q.onsuccess = () => res(q.result);
    });
    db.close();
    return JSON.stringify(all);
  });
  expect(after).toBe(before);
});

test('Update: liegt die neue Version schon bereit, reicht einfaches Neuladen', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  const swFile = fileURLToPath(new URL('../dist/sw.js', import.meta.url));
  const original = readFileSync(swFile, 'utf8');
  writeFileSync(swFile, original + '\n// neue Version ' + Date.now());
  try {
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });
    await expect(page.locator('.update-banner')).toBeVisible();
    // Statt „Jetzt laden“ nur neu laden: Die App übernimmt die neue Version selbst und lädt noch einmal
    await page.reload();
    await expect
      .poll(() => page.evaluate(async () => !(await navigator.serviceWorker.getRegistration())?.waiting).catch(() => false))
      .toBe(true);
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible();
    await expect(page.locator('.update-banner')).toHaveCount(0);
  } finally {
    writeFileSync(swFile, original);
  }
});
