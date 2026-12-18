import { describe, expect, it } from 'vitest';
import { backupFileName, buildBackup, toPlain } from '../backup';

describe('backup', () => {
  it('turns Firestore timestamps into readable dates', () => {
    const stamp = { toDate: () => new Date('2026-06-01T12:00:00.000Z') };
    expect(toPlain({ createdAt: stamp, amount: 10 })).toEqual({ createdAt: '2026-06-01T12:00:00.000Z', amount: 10 });
  });

  it('keeps every record and counts them', () => {
    const backup = buildBackup(
      {
        transactions: [{ id: 'a', amount: 1 }, { id: 'b', amount: 2 }],
        recurring: [{ id: 'r' }],
        customCategories: { expense: ['Gym'] },
        budgets: { Comida: 300000 },
        dismissedSuggestions: ['spotify'],
        groups: [],
        groupExpenses: [],
      },
      new Date('2026-06-01T00:00:00.000Z'),
    );
    expect(backup.counts).toEqual({ transactions: 2, recurring: 1, groups: 0, groupExpenses: 0 });
    expect(backup.transactions).toHaveLength(2);
    expect(backup.customCategories).toEqual({ expense: ['Gym'] });
    expect(backup.budgets).toEqual({ Comida: 300000 });
    expect(backup.exportedAt).toBe('2026-06-01T00:00:00.000Z');
  });

  it('names the file with the local date', () => {
    expect(backupFileName(new Date(2026, 5, 3))).toBe('finanzas-copia-2026-06-03.json');
  });
});
