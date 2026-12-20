/*
 * Dateien teilen (iOS-Teilen-Menü → „In Dateien sichern“, AirDrop, …) oder herunterladen.
 */

export type ShareResult = 'shared' | 'cancelled' | 'unsupported';

export function canShareFiles(): boolean {
  try {
    const probe = new File(['{}'], 'probe.json', { type: 'application/json' });
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [probe] }) === true;
  } catch {
    return false;
  }
}

export async function shareFile(file: File): Promise<ShareResult> {
  if (!canShareFiles()) return 'unsupported';
  try {
    await navigator.share({ files: [file], title: file.name });
    return 'shared';
  } catch (err) {
    if ((err as { name?: string }).name === 'AbortError') return 'cancelled';
    throw err;
  }
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
