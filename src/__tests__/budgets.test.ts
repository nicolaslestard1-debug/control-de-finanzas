import { describe, expect, it } from 'vitest';
import {
  budgetCategoryOptions,
  budgetLevel,
  budgetProgress,
  cleanLimits,
  daysLeftInMonth,
  monthKey,
  monthlySpending,
} from '../budgets';

const tx = (type: 'expense' | 'refund' | 'income' | 'saving', category: string, amount: number, date: string, description = '') => ({
  type,
  category,
  amount,
  date,
  description,
});

describe('budgets', () => {
  it('keeps only positive numeric limits', () => {
    expect(cleanLimits({ Comida: '300000', Ropa: '', Uber: 0, Social: -5, Otros: 'abc', Transporte: 80000.456 })).toEqual({
      Comida: 300000,
      Transporte: 80000.46,
    });
    expect(cleanLimits(null)).toEqual({});
    expect(cleanLimits('nope')).toEqual({});
  });

  it('turns yellow from 80% and red only above the limit', () => {
    expect(budgetLevel(79, 100)).toBe('ok');
    expect(budgetLevel(80, 100)).toBe('warning');
    expect(budgetLevel(100, 100)).toBe('warning');
    expect(budgetLevel(100.01, 100)).toBe('over');
  });

  it('adds up only this month, groups categories and subtracts refunds', () => {
    const spent = monthlySpending(
      [
        tx('expense', 'Comida', 1000, '2026-12-01'),
        tx('expense', 'Comida', 500, '2026-12-31'),
        tx('expense', 'Comida', 9999, '2026-11-30'),
        tx('expense', 'Uber', 300, '2026-12-05'),
        tx('expense', 'Nafta', 200, '2026-12-06'),
        tx('refund', 'Comida', 400, '2026-12-07'),
        tx('income', 'Comida', 7777, '2026-12-08'),
        tx('saving', 'Comida', 6666, '2026-12-08'),
      ],
      '2026-12',
    );
    expect(spent).toEqual({ Comida: 1100, Transporte: 500 });
  });

  it('reports progress, most used first, never below zero', () => {
    const progress = budgetProgress({ Comida: 1000, Transporte: 500, Ropa: 200 }, { Comida: 850, Transporte: 600, Ropa: -50 });
    expect(progress.map((p) => [p.name, p.spent, p.level])).toEqual([
      ['Transporte', 600, 'over'],
      ['Comida', 850, 'warning'],
      ['Ropa', 0, 'ok'],
    ]);
  });

  it('offers grouped categories plus the ones already budgeted', () => {
    expect(budgetCategoryOptions(['Comida', 'Uber', 'Transporte', 'Shows', 'Otros'], { Viejo: 100 })).toEqual([
      'Comida',
      'Social',
      'Transporte',
      'Viejo',
      'Otros',
    ]);
  });

  it('uses the local month and counts the days left', () => {
    expect(monthKey(new Date(2026, 11, 31, 23, 30))).toBe('2026-12');
    expect(daysLeftInMonth(new Date(2026, 11, 18))).toBe(13);
    expect(daysLeftInMonth(new Date(2026, 1, 28))).toBe(0);
  });
});
