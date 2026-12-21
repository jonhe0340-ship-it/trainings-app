import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseBackup } from './backup';
import { createBackupFile, importBackup } from './backupActions';
import { closeDb, configureDb } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS } from './migrations';
import { createTemplate, createTraining, loadTemplates, saveTemplate } from './templateRepo';
import { loadCore } from './repo';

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

  it('je Training genau eine Übungsliste', async () => {
    const a = await createTemplate('push', 'Push');
    const again = await createTemplate('push', 'Push 2');
    expect(again.id).toBe(a.id);
    expect(await names()).toEqual(['Push']);
  });

  it('neues Training: Kraft-Einheit und leere Übungsliste zusammen', async () => {
    const { unit, template } = await createTraining('  Oberkörper ', '#4f86c6');
    expect(unit).toMatchObject({ name: 'Oberkörper', kind: 'kraft', archived: false });
    expect(template).toMatchObject({ name: 'Oberkörper', unitTypeId: unit.id, exercises: [] });
    const core = await loadCore();
    expect(core.unitTypes.find((u) => u.id === unit.id)?.name).toBe('Oberkörper');
    expect(await names(unit.id)).toEqual(['Oberkörper']);
    // Name doppelt → nichts angelegt
    await expect(createTraining('push', '#4f86c6')).rejects.toThrow();
    expect((await loadCore()).unitTypes.filter((u) => u.name.toLowerCase() === 'push')).toHaveLength(1);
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
    await saveTemplate({ ...a, exercises: [] });
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) throw new Error(parsed.error);
    await importBackup(parsed.value);
    const [restored] = await loadTemplates();
    expect(restored.exercises[0]).toEqual({ id: 'e1', name: 'Dips', sets: [{ kg: null, reps: 10 }] });
  });
});
