import { describe, expect, it } from 'vitest';
import { DEFAULT_UNIT_TYPES } from './defaults';
import type { UnitType } from './types';
import { UNIT_COLORS, suggestColor, validateUnitName } from './unitTypes';

const types: UnitType[] = DEFAULT_UNIT_TYPES.map((t) => ({ ...t, createdAt: 0 }));

describe('Einheitstypen', () => {
  it('Name ist Pflicht, kurz und eindeutig', () => {
    expect(validateUnitName('Yoga', types)).toBeNull();
    expect(validateUnitName('   ', types)).toBe('Bitte einen Namen eingeben.');
    expect(validateUnitName('x'.repeat(25), types)).toBe('Höchstens 24 Zeichen.');
    expect(validateUnitName(' push ', types)).toBe('„Push“ gibt es schon.');
    expect(validateUnitName('Push', types, 'push')).toBeNull(); // eigener Name beim Bearbeiten
  });

  it('archivierte Namen gelten als vergeben', () => {
    const withArchived = [...types, { ...types[0], id: 'alt', name: 'Yoga', archived: true }];
    expect(validateUnitName('yoga', withArchived)).toBe('„Yoga“ gibt es schon (archiviert).');
  });

  it('schlägt eine freie Farbe vor', () => {
    const color = suggestColor(types);
    expect(UNIT_COLORS).toContain(color);
    expect(types.map((t) => t.color)).not.toContain(color);
  });
});
