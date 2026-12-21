import { useEffect, useState } from 'preact/hooks';

/*
 * Kleiner Hash-Router: Adressen wie „#/tag/2026-12-19“.
 * Funktioniert auf GitHub Pages ohne Server-Konfiguration und offline.
 */

function currentPath(): string {
  const hash = location.hash.replace(/^#\/?/, '');
  return hash.split('?')[0].replace(/\/+$/, '');
}

const scrollPositions = new Map<string, number>();

/** Pfadsegmente der aktuellen Adresse, z. B. ["tag", "2026-12-19"]. */
export function useRoute(): string[] {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    // Scrollposition je Seite merken: Zurück zur Liste landet wieder an derselben Stelle.
    let shown = currentPath();
    const onChange = () => {
      scrollPositions.set(shown, window.scrollY);
      shown = currentPath();
      setPath(shown);
      const y = scrollPositions.get(shown) ?? 0;
      window.scrollTo(0, 0);
      if (y > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path ? path.split('/') : [];
}

export function href(path: string): string {
  return `#/${path.replace(/^\//, '')}`;
}

export function navigate(path: string): void {
  location.hash = href(path);
}
