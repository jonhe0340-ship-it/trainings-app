import { describe, expect, it } from 'vitest';
import { migrateDump, onlyFirstTemplate } from './migrations';

const tpl = (id: string, unitTypeId: string, order: number, createdAt = 0) => ({ id, unitTypeId, name: id, order, exercises: [], createdAt, updatedAt: 0 });

describe('v3: ein Training = eine Übungsliste', () => {
  it('behält je Einheit die erste Vorlage und biegt alte Trainings um', () => {
    const dump = {
      templates: [tpl('push-b', 'push', 1), tpl('push-a', 'push', 0), tpl('pull-a', 'pull', 0, 5), tpl('pull-old', 'pull', 0, 1)],
      workouts: [
        { id: 'w1', templateId: 'push-b' },
        { id: 'w2', templateId: 'push-a' },
        { id: 'w3', templateId: null },
        { id: 'w4', templateId: 'pull-a' },
      ],
    };
    const out = onlyFirstTemplate(dump);
    expect((out.templates as Array<{ id: string }>).map((t) => t.id).sort()).toEqual(['pull-old', 'push-a']);
    expect((out.workouts as Array<{ templateId: string | null }>).map((w) => w.templateId)).toEqual(['push-a', 'push-a', null, 'pull-old']);
  });

  it('läuft auch beim Import eines älteren Backups', () => {
    const out = migrateDump({ templates: [tpl('a', 'push', 0), tpl('b', 'push', 1)] }, 2);
    expect(out.templates).toHaveLength(1);
    // Backups ab v3 bleiben unverändert
    expect(migrateDump({ templates: [tpl('a', 'push', 0), tpl('b', 'push', 1)] }, 3).templates).toHaveLength(2);
  });
});
