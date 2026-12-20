import { duplicateTemplate, moveItem, normalizeTemplate } from '../domain/templates';
import type { Template } from '../domain/types';
import { read, write } from './db';
import type { WriteTx } from './db';
import { newId } from './ids';

/*
 * Trainingsvorlagen. Die Reihenfolge (`order`) verwaltet nur diese Schicht:
 * Der Editor speichert Inhalte, Sortieren läuft über moveTemplate.
 */

function byOrder(a: Template, b: Template): number {
  return a.order - b.order || a.createdAt - b.createdAt;
}

/** Alle Vorlagen, je Einheitstyp sortiert. Fehlerhafte Datensätze werden repariert bzw. übersprungen. */
export function loadTemplates(): Promise<Template[]> {
  return read(['templates'], async (tx) => {
    const raw = await tx.objectStore('templates').getAll();
    return raw.flatMap((r) => normalizeTemplate(r) ?? []).sort(byOrder);
  });
}

async function templatesOfType(tx: WriteTx, unitTypeId: string): Promise<Template[]> {
  const raw = await tx.objectStore('templates').index('unitTypeId').getAll(unitTypeId);
  return raw.flatMap((r) => normalizeTemplate(r) ?? []).sort(byOrder);
}

/** Reihenfolge 0, 1, 2 … neu durchzählen und nur Geänderte schreiben. */
async function renumber(tx: WriteTx, list: Template[]): Promise<void> {
  const store = tx.objectStore('templates');
  for (let i = 0; i < list.length; i++) {
    if (list[i].order !== i) await store.put({ ...list[i], order: i });
  }
}

export function createTemplate(unitTypeId: string, name: string, now: number = Date.now()): Promise<Template> {
  return write('Vorlage anlegen', ['templates'], async (tx) => {
    const siblings = await templatesOfType(tx, unitTypeId);
    const template: Template = {
      id: newId(),
      name,
      unitTypeId,
      order: siblings.length ? siblings[siblings.length - 1].order + 1 : 0,
      exercises: [],
      createdAt: now,
      updatedAt: now,
    };
    await tx.objectStore('templates').put(template);
    return template;
  });
}

/**
 * Speichert Name, Typ und Übungen. Existiert die Vorlage nicht mehr (gerade gelöscht),
 * passiert nichts – so legt ein verspätetes automatisches Speichern sie nicht wieder an.
 */
export function saveTemplate(t: Template, now: number = Date.now()): Promise<void> {
  return write('Vorlage speichern', ['templates'], async (tx) => {
    const store = tx.objectStore('templates');
    const existing = await store.get(t.id);
    if (!existing) return;
    let order = existing.order;
    if (existing.unitTypeId !== t.unitTypeId) {
      const siblings = await templatesOfType(tx, t.unitTypeId);
      order = siblings.length ? siblings[siblings.length - 1].order + 1 : 0;
    }
    await store.put({ ...structuredClone(t), order, createdAt: existing.createdAt, updatedAt: now });
  });
}

export function deleteTemplate(id: string): Promise<void> {
  return write('Vorlage löschen', ['templates'], async (tx) => {
    const existing = await tx.objectStore('templates').get(id);
    if (!existing) return;
    await tx.objectStore('templates').delete(id);
    await renumber(tx, await templatesOfType(tx, existing.unitTypeId));
  });
}

/** Kopie direkt unter dem Original. */
export function duplicateTemplateById(id: string, now: number = Date.now()): Promise<Template> {
  return write('Vorlage duplizieren', ['templates'], async (tx) => {
    const source = normalizeTemplate(await tx.objectStore('templates').get(id));
    if (!source) throw new Error('Die Vorlage gibt es nicht mehr.');
    const all = (await tx.objectStore('templates').getAll()).flatMap((r) => normalizeTemplate(r) ?? []);
    const copy = duplicateTemplate(source, newId, now, all.map((t) => t.name));
    const siblings = await templatesOfType(tx, source.unitTypeId);
    const index = siblings.findIndex((t) => t.id === id);
    // order −1 ist „noch nicht gespeichert“: renumber schreibt die Kopie dadurch in jedem Fall.
    siblings.splice(index + 1, 0, { ...copy, order: -1 });
    await renumber(tx, siblings);
    return { ...copy, order: index + 1 };
  });
}

/** Innerhalb des Einheitstyps nach oben (−1) oder unten (+1) schieben. */
export function moveTemplate(id: string, delta: number): Promise<void> {
  return write('Sortieren', ['templates'], async (tx) => {
    const existing = await tx.objectStore('templates').get(id);
    if (!existing) return;
    const siblings = await templatesOfType(tx, existing.unitTypeId);
    await renumber(tx, moveItem(siblings, siblings.findIndex((t) => t.id === id), delta));
  });
}
