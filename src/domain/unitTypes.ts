import type { UnitKind, UnitType } from './types';

/** Auswahl an Farben für Einheitstypen; in Hell und Dunkel gut unterscheidbar. */
export const UNIT_COLOR_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '#d9774b', label: 'Orange' },
  { value: '#4f86c6', label: 'Blau' },
  { value: '#8a6fc4', label: 'Lila' },
  { value: '#c9a23a', label: 'Senf' },
  { value: '#d0546a', label: 'Himbeere' },
  { value: '#3ba58b', label: 'Grün' },
  { value: '#2f7f99', label: 'Petrol' },
  { value: '#7d9a3c', label: 'Oliv' },
  { value: '#c46aa8', label: 'Rosa' },
  { value: '#a0663f', label: 'Braun' },
  { value: '#3aa6c9', label: 'Himmelblau' },
  { value: '#6b7785', label: 'Schiefer' },
];

export const UNIT_COLORS: readonly string[] = UNIT_COLOR_OPTIONS.map((c) => c.value);

export const UNIT_KINDS: ReadonlyArray<{ value: UnitKind; label: string }> = [
  { value: 'kraft', label: 'Kraft' },
  { value: 'lauf', label: 'Cardio' },
  { value: 'sonstiges', label: 'Sonstiges' },
];

export function kindLabel(kind: UnitKind): string {
  return UNIT_KINDS.find((k) => k.value === kind)?.label ?? 'Sonstiges';
}

export const MAX_UNIT_NAME = 24;

/** Prüft einen Namen. Liefert eine Fehlermeldung oder `null`. */
export function validateUnitName(name: string, types: readonly UnitType[], selfId?: string): string | null {
  const n = name.trim();
  if (!n) return 'Bitte einen Namen eingeben.';
  if (n.length > MAX_UNIT_NAME) return `Höchstens ${MAX_UNIT_NAME} Zeichen.`;
  const clash = types.find((t) => t.id !== selfId && t.name.trim().toLowerCase() === n.toLowerCase());
  if (clash) return `„${clash.name}“ gibt es schon${clash.archived ? ' (archiviert)' : ''}.`;
  return null;
}

/** Erste Farbe, die noch kein aktiver Typ hat. */
export function suggestColor(types: readonly UnitType[]): string {
  const used = new Set(types.filter((t) => !t.archived).map((t) => t.color.toLowerCase()));
  return UNIT_COLORS.find((c) => !used.has(c)) ?? UNIT_COLORS[0];
}
