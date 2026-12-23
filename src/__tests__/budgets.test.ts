import { describe, expect, it } from 'vitest';
import {
  budgetCategoryOptions,
  budgetLevel,
  budgetProgress,
  cleanLimits,
  daysLeftInMonth,
  daysLeftUntil,
  rangeSpending,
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

  it('un límite guardado como "Social" sigue valiendo como "Salidas"', () => {
    expect(cleanLimits({ Social: 5000, Ropa: 10 })).toEqual({ Salidas: 5000, Ropa: 10 });
    expect(cleanLimits({ Social: 5000, Salidas: 700 })).toEqual({ Salidas: 700 });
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
      'Salidas',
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

  it('adds up spending between two days, both included', () => {
    const rows = [
      { type: 'expense', category: 'Comida', description: '', amount: 100, date: '2026-11-29' },
      { type: 'expense', category: 'Comida', description: '', amount: 200, date: '2026-11-30' },
      { type: 'expense', category: 'Comida', description: '', amount: 300, date: '2026-12-29' },
      { type: 'refund', category: 'Comida', description: '', amount: 50, date: '2026-12-10' },
      { type: 'expense', category: 'Comida', description: '', amount: 400, date: '2026-12-30' },
      { type: 'income', category: 'Sueldo', description: '', amount: 999, date: '2026-12-05' },
    ] as Parameters<typeof rangeSpending>[0];
    expect(rangeSpending(rows, '2026-11-30', '2026-12-29')).toEqual({ Comida: 450 });
  });

  it('counts the days left until the end of a period that does not end with the month', () => {
    expect(daysLeftUntil('2026-12-29', new Date(2026, 11, 18))).toBe(11);
    expect(daysLeftUntil('2026-12-29', new Date(2026, 11, 29))).toBe(0);
    expect(daysLeftUntil('2026-12-29', new Date(2026, 11, 30))).toBe(0);
    expect(daysLeftUntil('2027-01-02', new Date(2026, 11, 30, 23, 59))).toBe(3);
  });
});
