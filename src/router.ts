import { useEffect, useState } from 'preact/hooks';

/*
 * Kleiner Hash-Router: Adressen wie „#/tag/2026-12-19“.
 * Funktioniert auf GitHub Pages ohne Server-Konfiguration und offline.
 */

function currentPath(): string {
  const hash = location.hash.replace(/^#\/?/, '');
  return hash.split('?')[0].replace(/\/+$/, '');
}

/** Pfadsegmente der aktuellen Adresse, z. B. ["tag", "2026-12-19"]. */
export function useRoute(): string[] {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const onChange = () => {
      setPath(currentPath());
      window.scrollTo(0, 0);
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
