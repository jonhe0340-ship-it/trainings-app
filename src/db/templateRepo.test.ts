import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseBackup } from './backup';
import { createBackupFile, importBackup } from './backupActions';
import { closeDb, configureDb } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS } from './migrations';
import {
  createTemplate,
  deleteTemplate,
  duplicateTemplateById,
  loadTemplates,
  moveTemplate,
  saveTemplate,
} from './templateRepo';

let n = 0;
beforeEach(async () => {
  n += 1;
  for (const e of getErrors()) dismissError(e.id);
  await configureDb({ name: `tpl-${n}`, snapshotDbName: `tpl-snap-${n}`, steps: MIGRATIONS });
});
afterEach(() => closeDb());

const names = async (unitTypeId = 'push') =>
  (await loadTemplates()).filter((t) => t.unitTypeId === unitTypeId).map((t) => t.name);

describe('Vorlagen', () => {
  it('anlegen und mit Übungen speichern', async () => {
    const t = await createTemplate('push', 'Push A');
    await saveTemplate({
      ...t,
      exercises: [{ id: 'e1', name: 'Bankdrücken', note: 'eng', sets: [{ kg: 62.5, reps: 8 }, { kg: null, reps: 12 }] }],
    });
    const [saved] = await loadTemplates();
    expect(saved.exercises[0].sets).toEqual([{ kg: 62.5, reps: 8 }, { kg: null, reps: 12 }]);
    expect(saved.exercises[0].note).toBe('eng');
    expect(saved.updatedAt).toBeGreaterThanOrEqual(t.createdAt);
  });

  it('mehrere pro Typ, Reihenfolge änderbar', async () => {
    await createTemplate('push', 'Push A');
    const b = await createTemplate('push', 'Push B');
    await createTemplate('pull', 'Pull A');
    expect(await names()).toEqual(['Push A', 'Push B']);
    await moveTemplate(b.id, -1);
    expect(await names()).toEqual(['Push B', 'Push A']);
    await moveTemplate(b.id, -1); // schon oben → bleibt
    expect(await names()).toEqual(['Push B', 'Push A']);
    expect(await names('pull')).toEqual(['Pull A']);
  });

  it('Duplikat landet direkt unter dem Original', async () => {
    const a = await createTemplate('push', 'Push A');
    await createTemplate('push', 'Push B');
    const copy = await duplicateTemplateById(a.id);
    expect(copy.name).toBe('Push A (Kopie)');
    expect(await names()).toEqual(['Push A', 'Push A (Kopie)', 'Push B']);
  });

  it('Löschen zählt die Reihenfolge neu', async () => {
    const a = await createTemplate('push', 'Push A');
    await createTemplate('push', 'Push B');
    await createTemplate('push', 'Push C');
    await deleteTemplate(a.id);
    const list = await loadTemplates();
    expect(list.map((t) => [t.name, t.order])).toEqual([
      ['Push B', 0],
      ['Push C', 1],
    ]);
  });

  it('verspätetes Speichern legt eine gelöschte Vorlage nicht wieder an', async () => {
    const a = await createTemplate('push', 'Push A');
    await deleteTemplate(a.id);
    await saveTemplate({ ...a, name: 'Zombie' });
    expect(await loadTemplates()).toEqual([]);
  });

  it('Typwechsel hängt die Vorlage hinten an; Editor-Stand überschreibt die Reihenfolge nicht', async () => {
    const a = await createTemplate('push', 'Push A');
    await createTemplate('pull', 'Pull A');
    await saveTemplate({ ...a, unitTypeId: 'pull' });
    expect(await names('pull')).toEqual(['Pull A', 'Push A']);
    await saveTemplate({ ...a, unitTypeId: 'pull', order: 0, name: 'Push A2' }); // veraltete order aus dem Editor
    expect(await names('pull')).toEqual(['Pull A', 'Push A2']);
  });

  it('Vorlagen überstehen Backup und Import', async () => {
    const a = await createTemplate('push', 'Push A');
    await saveTemplate({ ...a, exercises: [{ id: 'e1', name: 'Dips', sets: [{ kg: null, reps: 10 }] }] });
    const { file } = await createBackupFile();
    await deleteTemplate(a.id);
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) throw new Error(parsed.error);
    await importBackup(parsed.value);
    const [restored] = await loadTemplates();
    expect(restored.exercises[0]).toEqual({ id: 'e1', name: 'Dips', sets: [{ kg: null, reps: 10 }] });
  });
});
