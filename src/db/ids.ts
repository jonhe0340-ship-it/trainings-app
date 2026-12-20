/** Zufällige ID. `crypto.randomUUID` gibt es in Safari ab 15.4; sonst Ersatz aus Zufallsbytes. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
