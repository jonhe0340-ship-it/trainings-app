import type { ThemePref } from './domain/types';

/*
 * Hell/Dunkel: nach Systemeinstellung oder manuell. Die Einstellung liegt in der Datenbank;
 * eine Kopie in localStorage sorgt dafür, dass beim Start nichts aufblitzt (siehe index.html).
 */

const COLORS = { light: '#f2f3f5', dark: '#000000' } as const;
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

let pref: ThemePref = readMirror();

function readMirror(): ThemePref {
  try {
    const v = localStorage.getItem('theme');
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function resolved(): 'light' | 'dark' {
  if (pref === 'system') return media?.matches ? 'dark' : 'light';
  return pref;
}

function apply(): void {
  const mode = resolved();
  document.documentElement.dataset.theme = mode;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = COLORS[mode];
  }
}

export function setThemePref(next: ThemePref): void {
  pref = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    // Nur ein Spiegel; die Einstellung selbst liegt in IndexedDB.
  }
  apply();
}

export function initTheme(): void {
  media?.addEventListener('change', () => {
    if (pref === 'system') apply();
  });
  apply();
}
