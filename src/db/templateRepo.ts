import { normalizeTemplate } from '../domain/templates';
import type { Template, UnitType } from '../domain/types';
import { UnitTypeError } from './planRepo';
import { validateUnitName } from '../domain/unitTypes';
import { read, write } from './db';
import type { WriteTx } from './db';
import { newId } from './ids';

/*
 * Übungslisten der Kraft-Trainings (intern „Vorlagen“). Jedes Training hat genau eine.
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

/**
 * Übungsliste für ein Training anlegen. Jedes Training hat genau eine:
 * gibt es schon eine, wird diese zurückgegeben.
 */
export function createTemplate(unitTypeId: string, name: string, now: number = Date.now()): Promise<Template> {
  return write('Übungen anlegen', ['templates'], async (tx) => {
    const siblings = await templatesOfType(tx, unitTypeId);
    if (siblings.length) return siblings[0];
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

/** Neues Kraft-Training: Einheitstyp und leere Übungsliste in einem Schritt. */
export function createTraining(name: string, color: string, now: number = Date.now()): Promise<{ unit: UnitType; template: Template }> {
  return write('Training anlegen', ['unitTypes', 'templates'], async (tx) => {
    const types = tx.objectStore('unitTypes');
    const all = await types.getAll();
    const problem = validateUnitName(name, all);
    if (problem) throw new UnitTypeError(problem);
    const unit: UnitType = {
      id: newId(),
      name: name.trim(),
      color,
      kind: 'kraft',
      archived: false,
      order: all.reduce((max, t) => Math.max(max, t.order), -1) + 1,
      createdAt: now,
    };
    const template: Template = { id: newId(), name: unit.name, unitTypeId: unit.id, order: 0, exercises: [], createdAt: now, updatedAt: now };
    await types.put(unit);
    await tx.objectStore('templates').put(template);
    return { unit, template };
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



