import { PERIODS } from '../../domain/analysis';
import type { Period } from '../../domain/analysis';
import { Segmented } from '../../ui/components';

/** Umschalter für den Zeitraum eines Verlaufs: 4 Wochen | 3 Monate | 1 Jahr | Alles. */
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return <Segmented label="Zeitraum" value={value} options={PERIODS} onChange={onChange} />;
}
