import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openAt, touchProblems, unitRow } from './helpers';

// Montag, 14.12.2026: Push + Bauch · Montag, 21.12.: wieder Push + Bauch
const MONDAY = '2026-12-14T09:00:00';
const NEXT_MONDAY = '2026-12-21T09:00:00';

const at = (isoLocal: string) => new Date(`${isoLocal}+01:00`);
const restTime = (page: Page) => page.locator('.rest-bar .rest-time');
const restBar = (page: Page) => page.locator('.rest-bar');
const tabBar = (page: Page) => page.getByRole('navigation', { name: 'Hauptnavigation' });

/** Übungen für Push festlegen: Übungen als [Name, kg, Wdh, Anzahl Sätze]. */
async function createPushTemplate(page: Page, exercises: Array<[string, string, string, number]>) {
  await page.goto('/#/training');
  await page.getByRole('button', { name: 'Push bearbeiten' }).click();
  await expect(page.locator('h1')).toHaveText('Push');
  for (const [i, [name, kg, reps, sets]] of exercises.entries()) {
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel(`Übung ${i + 1}: Name`).fill(name);
    if (kg) await page.getByLabel(`${name}, Satz 1: kg`).fill(kg);
    await page.getByLabel(`${name}, Satz 1: Wiederholungen`).fill(reps);
    for (let s = 1; s < sets; s++) await page.getByRole('button', { name: `${name}: Satz hinzufügen` }).click();
  }
  await expect(page.locator('.page-subtitle')).toHaveText('Gespeichert');
}

async function startFromToday(page: Page, unit: string, template?: string) {
  await page.goto('/#/heute');
  await unitRow(page, unit.toLowerCase()).getByRole('button', { name: `${unit}: Training starten` }).click();
  const dialog = page.getByRole('dialog', { name: `${unit} starten` });
  await expect(dialog).toBeVisible();
  if (template) await dialog.getByRole('button', { name: `${template} starten`, exact: true }).click();
  else await dialog.getByRole('button', { name: /^(Starten|Leer starten)$/ }).click();
  await expect(page).toHaveURL(/#\/training\/laufend$/);
}

async function finish(page: Page) {
  await page.getByRole('button', { name: 'Beenden', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Training beenden?' });
  await dialog.getByRole('button', { name: 'Beenden und speichern' }).click();
  // Nach dem Beenden zurück auf „Heute“; „Ansehen“ öffnet die Zusammenfassung
  await expect(page).toHaveURL(/#\/heute$/);
  await expect(page.locator('.toast')).toContainText('Training gespeichert');
  await page.locator('.toast').getByRole('button', { name: 'Ansehen' }).click();
  await expect(page).toHaveURL(/#\/training\/verlauf\/[\w-]+$/);
}

test.describe('Trainingsmodus', () => {
  test('starten, Sätze abhaken, Pause, beenden: Zusammenfassung und Einheit abgehakt', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await createPushTemplate(page, [
      ['Bankdrücken', '40', '8', 3],
      ['Dips', '', '10', 1],
    ]);
    await startFromToday(page, 'Push', 'Push');

    // Vollbild ohne Tab-Leiste, Werte aus den gespeicherten Übungen vorbefüllt
    await expect(page.getByRole('heading', { level: 1, name: 'Push' })).toBeVisible();
    await expect(tabBar(page)).toHaveCount(0);
    await expect(page.getByLabel('Bankdrücken, Satz 3: kg')).toHaveValue('40');
    await expect(page.locator('.wo-last').first()).toHaveText('Zum ersten Mal');
    await expect(restBar(page)).toContainText('Pause nach jedem Satz');

    // Satz abhaken startet die Pause; ±15 s; beenden
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1 abhaken' }).click();
    await expect(restTime(page)).toHaveText('1:30');
    await page.getByRole('button', { name: 'Pause 15 Sekunden länger' }).click();
    await expect(restTime(page)).toHaveText('1:45');
    await page.getByRole('button', { name: 'Pause 15 Sekunden kürzer' }).click();
    await expect(restTime(page)).toHaveText('1:30');
    await page.getByRole('button', { name: 'Pause beenden' }).click();
    await expect(restBar(page)).toContainText('Pause nach jedem Satz');

    // Gewicht live anpassen, restliche Sätze abhaken
    await page.getByLabel('Bankdrücken, Satz 2: kg').fill('42,5');
    await page.getByRole('button', { name: 'Bankdrücken, Satz 2 abhaken' }).click();
    await page.getByRole('button', { name: 'Bankdrücken, Satz 3 abhaken' }).click();
    await page.getByLabel('Dips, Satz 1: Wiederholungen').fill('12');
    await page.getByRole('button', { name: 'Dips, Satz 1 abhaken' }).click();
    await expect(page.locator('.wo-stats')).toContainText('4/4 Sätze');
    await expect(page.locator('.wo-stats')).toContainText('980 kg');
    expect(await touchProblems(page)).toEqual([]);
    // Fünf Spalten je Satz passen ohne waagerechtes Scrollen auf 390 px
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await finish(page);
    await expect(page.locator('.stat-tile', { hasText: 'Volumen' })).toContainText('980 kg');
    await expect(page.locator('.stat-tile', { hasText: 'Sätze' })).toContainText('4/4');
    await expect(page.locator('.wo-summary-ex').first()).toContainText('42,5 × 8');
    await expect(tabBar(page)).toBeVisible();
    expect(await touchProblems(page)).toEqual([]);

    // Einheit ist abgehakt und mit dem Training verknüpft
    await page.goto('/#/heute');
    await expect(page.getByRole('button', { name: 'Push: Abhaken zurücknehmen' })).toBeVisible();
    await expect(unitRow(page, 'push')).toContainText('Erledigt · 09:00');
    await unitRow(page, 'push').getByRole('link', { name: 'Push: Training ansehen' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Push' })).toBeVisible();
    await expect(page.getByText('Training gespeichert')).toHaveCount(0); // nur direkt nach dem Beenden

    await page.goto('/#/training/verlauf');
    await expect(page.locator('.history-row')).toHaveCount(1);
    await expect(page.locator('.history-row')).toContainText('980 kg');
  });

  test('nächstes Mal: Werte vom letzten Mal, Vorher-Spalte, Aufwärmsatz, Rekord', async ({ page }) => {
    await openAt(page, MONDAY, '#/training');
    await createPushTemplate(page, [['Bankdrücken', '20', '10', 2]]);
    // Erster Satz wird Aufwärmsatz; zählt nicht fürs Volumen
    await page.getByLabel('Bankdrücken, Satz 2: kg').fill('40');
    await page.getByLabel('Bankdrücken, Satz 2: Wiederholungen').fill('8');
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1: Aufwärmsatz' }).click();
    await expect(page.getByRole('button', { name: 'Bankdrücken, Satz 1: Aufwärmsatz' })).toHaveText('A');
    await expect(page.locator('.exercise-volume')).toHaveText('320 kg Volumen');
    await expect(page.locator('.page-subtitle')).toHaveText('Gespeichert');

    // Nur eine Übungsliste je Training: eine Option plus „Leer starten“, kein A/B-Vorschlag
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Push: Training starten' }).click();
    await expect(page.locator('.start-option')).toHaveCount(1);
    await expect(page.locator('.start-option')).toContainText('noch nie gemacht');
    await expect(page.locator('.start-option.is-suggested')).toHaveCount(0);
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Leer starten' })).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Ohne Vorlage starten' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await startFromToday(page, 'Push', 'Push');
    await expect(page.getByRole('button', { name: 'Bankdrücken, Satz 1: Aufwärmsatz' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('Bankdrücken, Satz 2: kg').fill('42,5');
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1 abhaken' }).click();
    await page.getByRole('button', { name: 'Bankdrücken, Satz 2 abhaken' }).click();
    await expect(page.locator('.wo-stats')).toContainText('340 kg');
    await finish(page);
    await expect(page.getByText('Neuer Rekord')).toHaveCount(0); // beim ersten Mal nichts zum Vergleichen

    // Eine Woche später: zuletzt benutzt wird angezeigt
    await page.clock.setFixedTime(at(NEXT_MONDAY));
    await page.goto('/#/heute');
    await page.reload();
    await page.getByRole('button', { name: 'Push: Training starten' }).click();
    await expect(page.locator('.start-option')).toHaveCount(1);
    await expect(page.locator('.start-option')).toContainText('zuletzt vor 7 Tagen');
    await page.getByRole('dialog').getByRole('button', { name: 'Push starten', exact: true }).click();

    // Vorbefüllt mit den Werten vom letzten Mal, die stehen auch in „Vorher“
    await expect(page.getByLabel('Bankdrücken, Satz 2: kg')).toHaveValue('42,5');
    await expect(page.locator('.wo-prev')).toHaveText(['20 × 10', '42,5 × 8']);
    await expect(page.locator('.wo-last')).toHaveText('Letztes Mal: 14. Dez.');
    await page.getByLabel('Bankdrücken, Satz 2: kg').fill('45');
    // Leeres Wdh-Feld: beim Abhaken kommt der Wert vom letzten Mal – und muss auch im Feld stehen
    await page.getByLabel('Bankdrücken, Satz 2: Wiederholungen').fill('');
    // Wie auf dem iPhone: Antippen des Häkchens nimmt dem Feld den Fokus nicht
    await page.getByRole('button', { name: 'Bankdrücken, Satz 2 abhaken' }).dispatchEvent('click');
    await expect(page.getByLabel('Bankdrücken, Satz 2: Wiederholungen')).toBeFocused();
    await expect(page.getByLabel('Bankdrücken, Satz 2: Wiederholungen')).toHaveValue('8');
    await finish(page);
    await expect(page.locator('.record-row')).toHaveCount(1);
    await expect(page.locator('.record-row')).toContainText('Bankdrücken');
    await expect(page.locator('.record-row')).toContainText('45 kg × 8 (vorher 42,5 kg × 8)');

    await page.goto('/#/training/verlauf');
    await expect(page.locator('.history-row')).toHaveCount(2);
    await expect(page.locator('.history-row').first()).toContainText('1 Rekord');
  });

  test('überlebt einen Neustart; der Timer rechnet mit der Uhrzeit', async ({ page }) => {
    await openAt(page, MONDAY);
    await startFromToday(page, 'Push');
    await expect(page.getByRole('heading', { level: 1, name: 'Push' })).toBeVisible();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Kniebeuge');
    await page.getByLabel('Kniebeuge, Satz 1: kg').fill('60');
    await page.getByLabel('Kniebeuge, Satz 1: Wiederholungen').fill('5');
    await page.getByRole('button', { name: 'Kniebeuge, Satz 1 abhaken' }).click();
    await expect(restTime(page)).toHaveText('1:30');
    await page.waitForTimeout(600); // automatisches Speichern abwarten

    // 40 Sekunden später, App neu gestartet: alles da, Pause läuft weiter
    await page.clock.setFixedTime(at('2026-12-14T09:00:40'));
    await page.reload();
    // Nach dem Neustart ist der Aufbau gesperrt; kg und Wiederholungen bleiben eintragbar
    await expect(page.locator('.exercise-title')).toHaveText('Kniebeuge');
    await expect(page.getByLabel('Kniebeuge, Satz 1: kg')).toHaveValue('60');
    await expect(page.getByRole('button', { name: 'Kniebeuge, Satz 1: Abhaken zurücknehmen' })).toBeVisible();
    await expect(restTime(page)).toHaveText('0:50');

    // Bildschirm war länger gesperrt: Pause ist seit 15 s vorbei
    await page.clock.setFixedTime(at('2026-12-14T09:01:45'));
    await page.reload();
    await expect(restBar(page)).toHaveClass(/is-over/);
    await expect(restBar(page)).toContainText('Pause vorbei');
    await expect(restTime(page)).toHaveText('+0:15');

    // Von überall erreichbar
    await page.getByRole('link', { name: 'Heute' }).click();
    const resume = page.locator('.resume-bar');
    await expect(resume).toContainText('Push läuft');
    await expect(resume).toContainText('Pause vorbei');
    await expect(unitRow(page, 'push').getByRole('link', { name: 'Training fortsetzen' })).toBeVisible();
    await expect(tabBar(page)).toBeVisible();
    expect(await touchProblems(page)).toEqual([]);
    await page.goto('/#/woche');
    await resume.click();
    await expect(page).toHaveURL(/#\/training\/laufend$/);

    // Verwerfen: nichts bleibt zurück, Einheit offen
    await page.getByRole('button', { name: 'Training verwerfen' }).click();
    await page.getByRole('dialog', { name: 'Training verwerfen?' }).getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page).toHaveURL(/#\/heute$/);
    await expect(page.getByRole('button', { name: 'Push abhaken', exact: true })).toBeVisible();
    await expect(page.locator('.resume-bar')).toHaveCount(0);
  });

  test('nur ein Training gleichzeitig', async ({ page }) => {
    await openAt(page, MONDAY);
    await startFromToday(page, 'Push');
    await page.goto('/#/heute');
    await page.getByRole('button', { name: 'Bauch: Training starten' }).click();
    const dialog = page.getByRole('dialog', { name: 'Bauch starten' });
    await expect(dialog).toContainText('Es läuft schon ein Training');
    await dialog.getByRole('button', { name: 'Zum laufenden Training' }).click();
    await expect(page).toHaveURL(/#\/training\/laufend$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Push' })).toBeVisible();
  });

  test('Pausenzeit einstellen: unter Mehr und direkt im Training', async ({ page }) => {
    await openAt(page, MONDAY, '#/mehr/timer');
    await expect(page.locator('.stepper-value')).toContainText('1:30');
    await page.getByRole('button', { name: '15 Sekunden länger' }).click();
    await page.getByRole('button', { name: '15 Sekunden länger' }).click();
    await expect(page.locator('.stepper-value')).toContainText('2:00');
    await page.getByRole('button', { name: 'Ton testen' }).click();
    expect(await touchProblems(page)).toEqual([]);

    await startFromToday(page, 'Push');
    await expect(restTime(page)).toHaveText('2:00');
    await page.getByRole('button', { name: 'Pausenzeit 15 Sekunden kürzer' }).click();
    await expect(restTime(page)).toHaveText('1:45');
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Dips');
    await page.getByRole('button', { name: 'Dips, Satz 1 abhaken' }).click();
    await expect(restTime(page)).toHaveText('1:45');
  });
});

test.describe('Training bearbeiten', () => {
  test('gesperrt bis „Bearbeiten“; nur heute ändert die Übungen nicht, für immer schon', async ({ page }) => {
    await openAt(page, MONDAY);
    await createPushTemplate(page, [
      ['Bankdrücken', '60', '8', 2],
      ['Dips', '', '12', 1],
    ]);

    await startFromToday(page, 'Push', 'Push');
    // Gesperrt: nur kg, Wiederholungen und Haken
    await expect(page.locator('.wo-edit-bar')).toContainText('Übungen und Sätze sind gesperrt');
    await expect(page.getByRole('button', { name: 'Übung hinzufügen' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bankdrücken: Satz hinzufügen' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bankdrücken entfernen' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bankdrücken, Satz 1: Aufwärmsatz' })).toBeDisabled();
    await page.getByLabel('Bankdrücken, Satz 1: kg').fill('62,5');
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1 abhaken' }).click();
    expect(await touchProblems(page)).toEqual([]);

    // Nur heute: Extrasatz bei Dips
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    const sheet = page.getByRole('dialog', { name: 'Training bearbeiten' });
    await expect(sheet).toContainText('Ändert auch die Übungen von „Push“ für alle nächsten Trainings.');
    await expect(sheet).toContainText('Nur dieses Training. Die gespeicherten Übungen bleiben, wie sie sind.');
    await sheet.getByRole('button', { name: /Nur heute/ }).click();
    await expect(page.locator('.wo-edit-bar')).toContainText('Bearbeiten · nur heute');
    await page.getByRole('button', { name: 'Dips: Satz hinzufügen' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByLabel('Dips, Satz 2: Wiederholungen')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dips: Satz hinzufügen' })).toHaveCount(0);

    // Für immer: Bankdrücken einen Satz weniger, neue Übung Fliegende
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByRole('dialog', { name: 'Training bearbeiten' }).getByRole('button', { name: /Für immer/ }).click();
    await expect(page.locator('.wo-edit-bar')).toContainText('Bearbeiten · für immer („Push“)');
    await page.getByRole('button', { name: 'Bankdrücken: letzten Satz entfernen' }).click();
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 3: Name').fill('Fliegende');
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByText('Übungen von „Push“ geändert')).toBeVisible();
    await finish(page);

    // Gespeicherte Übungen: Bankdrücken 1 Satz, Dips weiter 1 Satz (Extrasatz war nur heute), Fliegende neu
    await page.goto('/#/training');
    await page.getByRole('link', { name: 'Push bearbeiten' }).click();
    await expect(page.getByLabel('Übung 1: Name')).toHaveValue('Bankdrücken');
    await expect(page.getByLabel('Bankdrücken, Satz 2: kg')).toHaveCount(0);
    await expect(page.getByLabel('Dips, Satz 2: Wiederholungen')).toHaveCount(0);
    await expect(page.getByLabel('Übung 3: Name')).toHaveValue('Fliegende');
  });
});

test.describe('Verlauf', () => {
  test('Notiz, Bearbeiten mit Aufwärmsatz und Dauer, Löschen', async ({ page }) => {
    await openAt(page, MONDAY);
    await startFromToday(page, 'Push');
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Bankdrücken');
    await page.getByLabel('Bankdrücken, Satz 1: kg').fill('40');
    await page.getByLabel('Bankdrücken, Satz 1: Wiederholungen').fill('10');
    await page.getByRole('button', { name: 'Bankdrücken: Satz hinzufügen' }).click();
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1: Aufwärmsatz' }).click();
    await page.getByRole('button', { name: 'Bankdrücken, Satz 1 abhaken' }).click();
    await page.getByRole('button', { name: 'Bankdrücken, Satz 2 abhaken' }).click();
    await expect(page.locator('.wo-stats')).toContainText('400 kg');
    await finish(page);
    await expect(page.locator('.stat-tile', { hasText: 'Volumen' })).toContainText('400 kg');
    await expect(page.locator('.wo-set-no.is-warmup')).toHaveText('A');

    // Notiz zum Training
    await page.getByLabel('Schlaf letzte Nacht (Stunden)').fill('7,5');
    await page.getByRole('radio', { name: 'Energie 4' }).click();
    await page.getByLabel('Notiz', { exact: true }).fill('Gut geschlafen, Bank ging leicht');
    await page.waitForTimeout(700);
    await page.reload();
    await expect(page.getByLabel('Schlaf letzte Nacht (Stunden)')).toHaveValue('7,5');
    await expect(page.getByRole('radio', { name: 'Energie 4' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('Notiz', { exact: true })).toHaveValue('Gut geschlafen, Bank ging leicht');

    // Bearbeiten: Werte und Dauer ändern, Auswertung passt sich an
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByLabel('Bankdrücken, Satz 2: Wiederholungen').fill('12');
    await expect(page.locator('.stat-tile', { hasText: 'Volumen' })).toContainText('480 kg');
    await page.getByLabel('Dauer in Minuten').fill('45');
    await expect(page.locator('.stat-tile', { hasText: 'Dauer' })).toContainText('45 min');
    expect(await touchProblems(page)).toEqual([]);
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.locator('.wo-summary-ex')).toContainText('40 × 12');
    await page.waitForTimeout(700);
    await page.goto('/#/training/verlauf');
    await expect(page.locator('.history-row')).toContainText('45 min · 480 kg');

    // Löschen: Training weg, Einheit bleibt abgehakt
    await page.locator('.history-row').click();
    await page.getByRole('button', { name: 'Training löschen' }).click();
    await page.getByRole('dialog', { name: 'Training löschen?' }).getByRole('button', { name: 'Löschen' }).click();
    await expect(page).toHaveURL(/#\/training\/verlauf$/);
    await expect(page.locator('.history-row')).toHaveCount(0);
    await page.goto('/#/heute');
    await expect(page.getByRole('button', { name: 'Push: Abhaken zurücknehmen' })).toBeVisible();
    await expect(unitRow(page, 'push').getByRole('link', { name: 'Push: Training ansehen' })).toHaveCount(0);
  });
});

test.describe('Pausen-Timer aus', () => {
  test('unter Mehr ausschalten: im Training keine Pause, wieder an: Pause startet', async ({ page }) => {
    await openAt(page, MONDAY, '#/mehr/timer');
    const timer = page.getByRole('radiogroup', { name: 'Pausen-Timer' });
    await expect(timer.getByRole('radio', { name: 'An' })).toHaveAttribute('aria-checked', 'true');
    await timer.getByRole('radio', { name: 'Aus' }).click();
    await expect(page.getByRole('button', { name: '15 Sekunden länger' })).toHaveCount(0);
    await expect(page.getByText('Aus: Nach einem Satz startet keine Pause')).toBeVisible();

    await startFromToday(page, 'Push');
    await expect(restBar(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
    await page.getByLabel('Übung 1: Name').fill('Dips');
    await page.getByRole('button', { name: 'Dips, Satz 1 abhaken' }).click();
    await expect(page.getByRole('button', { name: 'Dips, Satz 1: Abhaken zurücknehmen' })).toBeVisible();
    await expect(restBar(page)).toHaveCount(0);
    // Warten, bis der abgehakte Satz in der Datenbank steht (sonst geht er beim sofortigen Neuladen verloren)
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise<boolean>((resolve) => {
              const req = indexedDB.open('trainings-app');
              req.onsuccess = () => {
                const q = req.result.transaction('workouts').objectStore('workouts').getAll();
                q.onsuccess = () => {
                  req.result.close();
                  resolve(q.result.some((w) => w.exercises.some((e: { name: string; sets: Array<{ done: boolean }> }) => e.name === 'Dips' && e.sets[0]?.done)));
                };
              };
            }),
        ),
      )
      .toBe(true);

    // Nach Neustart bleibt es aus; wieder einschalten
    await page.goto('/#/mehr/timer');
    await page.reload();
    await expect(timer.getByRole('radio', { name: 'Aus' })).toHaveAttribute('aria-checked', 'true');
    await timer.getByRole('radio', { name: 'An' }).click();
    await expect(page.locator('.stepper-value')).toContainText('1:30');
    await page.goto('/#/training/laufend');
    // Satz neu abhaken → jetzt startet die Pause
    await page.getByRole('button', { name: 'Dips, Satz 1: Abhaken zurücknehmen' }).click();
    await page.getByRole('button', { name: 'Dips, Satz 1 abhaken' }).click();
    await expect(restBar(page)).toHaveClass(/is-running/);
  });
});
