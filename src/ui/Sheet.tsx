import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { IconButton } from './components';

/**
 * Blatt von unten (Modal). Schiebt sich über die iOS-Tastatur, damit Eingabefelder sichtbar bleiben.
 */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ComponentChildren;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => {
      if (!panel.current || !vv) return;
      const keyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      panel.current.style.setProperty('--kb', `${keyboard}px`);
      // Bei offener Tastatur braucht es keinen Abstand für die Home-Leiste.
      panel.current.classList.toggle('kb-open', keyboard > 0);
    };
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('sheet-open');
    // Fokus ins Blatt – aber nie einem Feld wegnehmen, in das schon getippt wird.
    if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus();
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('sheet-open');
    };
  }, []);

  return (
    <div class="sheet-layer">
      <div class="sheet-backdrop" onClick={() => closeRef.current()} />
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title} ref={panel} tabIndex={-1}>
        <div class="sheet-header">
          <h2>{title}</h2>
          <IconButton icon="close" label="Schließen" onClick={() => closeRef.current()} />
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}
