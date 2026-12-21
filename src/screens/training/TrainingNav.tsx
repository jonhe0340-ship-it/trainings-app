import { href } from '../../router';

/** Umschalter oben im Training-Tab: Trainings | Verlauf. */
export function TrainingNav({ active }: { active: 'vorlagen' | 'verlauf' }) {
  return (
    <nav class="segmented seg-links" aria-label="Training">
      <a href={href('training')} aria-current={active === 'vorlagen' ? 'page' : undefined}>
        Trainings
      </a>
      <a href={href('training/verlauf')} aria-current={active === 'verlauf' ? 'page' : undefined}>
        Verlauf
      </a>
    </nav>
  );
}
