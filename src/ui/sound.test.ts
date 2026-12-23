import { afterEach, expect, it, vi } from 'vitest';
import { unlockAudio } from './sound';

afterEach(() => vi.unstubAllGlobals());

it('meldet sich als „ambient“ an, bevor Ton entsteht – sonst stoppt iOS laufende Musik', () => {
  const audioSession = { type: 'auto' };
  let typeAtStart = '';
  vi.stubGlobal('navigator', { audioSession });
  vi.stubGlobal('window', {
    AudioContext: class {
      constructor() {
        typeAtStart = audioSession.type;
      }
    },
  });
  unlockAudio();
  expect(typeAtStart).toBe('ambient');
});
