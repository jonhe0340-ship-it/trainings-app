import { useRef } from 'preact/hooks';

/**
 * Waagerechtes Wischen erkennen (z. B. Woche vor/zurück). Senkrechtes Scrollen bleibt unberührt;
 * der Bereich braucht dafür `touch-action: pan-y`. Nach einem Wisch wird der folgende Klick
 * verschluckt, damit kein Tag geöffnet wird.
 */
export function useSwipe(onSwipe: (direction: 'left' | 'right') => void, threshold = 60) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swallowClick = useRef(false);

  return {
    onPointerDown: (e: PointerEvent) => {
      if (!e.isPrimary) return;
      // Nicht in Blättern und Eingabefeldern (dort wird z. B. Text markiert).
      const target = e.target as Element | null;
      if (target?.closest('.sheet-layer, input, textarea, select')) {
        start.current = null;
        return;
      }
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      swallowClick.current = false;
    },
    onPointerUp: (e: PointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 2) {
        swallowClick.current = true;
        onSwipe(dx < 0 ? 'left' : 'right');
      }
    },
    onPointerCancel: () => {
      start.current = null;
    },
    onClickCapture: (e: MouseEvent) => {
      if (swallowClick.current) {
        swallowClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };
}
