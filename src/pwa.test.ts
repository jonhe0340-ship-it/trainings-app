import { describe, expect, it, vi } from 'vitest';

vi.mock('virtual:pwa-register', () => ({ registerSW: () => async () => undefined }));
const { shouldCheckForUpdate, UPDATE_CHECK_INTERVAL_MS } = await import('./pwa');

describe('Update-Prüfung beim Öffnen', () => {
  it('nur sichtbar, online und höchstens einmal pro Minute', () => {
    expect(shouldCheckForUpdate(0, UPDATE_CHECK_INTERVAL_MS, true, true)).toBe(true);
    expect(shouldCheckForUpdate(0, UPDATE_CHECK_INTERVAL_MS - 1, true, true)).toBe(false);
    expect(shouldCheckForUpdate(0, UPDATE_CHECK_INTERVAL_MS, false, true)).toBe(false);
    expect(shouldCheckForUpdate(0, UPDATE_CHECK_INTERVAL_MS, true, false)).toBe(false);
  });
});
