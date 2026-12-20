import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from './components';
import { Sheet } from './Sheet';

/** Rückfrage vor einer Aktion, die sich nicht rückgängig machen lässt. */
export function ConfirmSheet({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ComponentChildren;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      setBusy(false); // Fehler wird oben angezeigt.
    }
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <p>{children}</p>
      <div class="sheet-actions">
        <Button variant="danger" block disabled={busy} onClick={confirm}>
          {confirmLabel}
        </Button>
        <Button block disabled={busy} onClick={onClose}>
          Abbrechen
        </Button>
      </div>
    </Sheet>
  );
}
