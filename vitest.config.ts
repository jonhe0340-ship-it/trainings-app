import { defineConfig } from 'vitest/config';

// Alle Datums-Tests laufen in deutscher Zeitzone, damit die Zeitumstellung
// (letzter Sonntag im März/Oktober) wirklich geprüft wird.
process.env.TZ = 'Europe/Berlin';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    env: { TZ: 'Europe/Berlin' },
  },
});
