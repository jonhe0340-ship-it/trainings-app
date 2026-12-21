import { describe, expect, it } from 'vitest';
import { settingsFromRecords } from './repo';

describe('Einstellungen: Pausen-Timer an/aus', () => {
  it('ohne Eintrag an, gespeichertes „aus“ bleibt aus, Unsinn gilt als an', () => {
    expect(settingsFromRecords([]).restEnabled).toBe(true);
    expect(settingsFromRecords([{ key: 'restEnabled', value: false }]).restEnabled).toBe(false);
    expect(settingsFromRecords([{ key: 'restEnabled', value: 'kaputt' }]).restEnabled).toBe(true);
  });
});
