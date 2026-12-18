import { describe, expect, it } from 'vitest';
import { buildMonthSummary, budgetLine, formatChange, monthTitle, summaryText } from '../monthlySummary';

const tx = (type: 'expense' | 'income' | 'refund' | 'saving', amount: number, category: string, date: string, description = '') => ({
  type,
  amount,
  category,
  date,
  description,
});

const NOW = new Date(2026, 11, 17, 22, 30); // 17 dic 2026, 22:30

const DATA = [
  tx('income', 1000000, 'Sueldo', '2026-12-01'),
  tx('expense', 120000, 'Ropa', '2026-12-03'),
  tx('expense', 45000, 'Nafta', '2026-12-04'),
  tx('expense', 6500, 'Uber', '2026-12-05'),
  tx('expense', 15400, 'Comida', '2026-12-10'),
  tx('refund', 400, 'Comida', '2026-12-11'),
  tx('saving', 150000, 'Plazo Fijo', '2026-12-12'),
  // November: only 1–17 count when comparing against December in progress.
  tx('expense', 200000, 'Ropa', '2026-11-10'),
  tx('expense', 999999, 'Comida', '2026-11-25'),
  tx('expense', 50000, 'Comida', '2026-01-05'),
];

describe('monthlySummary', () => {
  it('sums the month in progress and compares with the same days of last month', () => {
    const s = buildMonthSummary(DATA, '2026-12', { Comida: 10000, Transporte: 60000 }, NOW);
    expect(s.title).toBe('diciembre 2026');
    expect(s.partialNote).toBe('al 17 de diciembre');
    expect(s.totals).toEqual({ income: 1000000, expense: 186500, saving: 150000, balance: 663500 });
    expect(s.compareLabel).toBe('vs 1–17 de noviembre');
    expect(Math.round(s.expenseChange as number)).toBe(-7); // 186.500 vs 200.000
    expect(s.savingRate).toBe(15);
    expect(s.topExpenses).toEqual([
      { name: 'Ropa', value: 120000 },
      { name: 'Transporte', value: 51500 },
      { name: 'Comida', value: 15000 },
    ]);
    expect(s.budgets).toEqual({ total: 2, over: ['Comida'] });
    expect(s.movements).toBe(7);
  });

  it('compares a finished month with the whole month before', () => {
    const s = buildMonthSummary(DATA, '2026-11', {}, NOW);
    expect(s.partialNote).toBeNull();
    expect(s.compareLabel).toBe('vs octubre');
    expect(s.totals.expense).toBe(1199999);
    expect(s.expenseChange).toBeNull(); // nothing in October
    expect(s.budgets).toBeNull();
  });

  it('writes a text ready for WhatsApp', () => {
    const text = summaryText(buildMonthSummary(DATA, '2026-12', { Comida: 10000, Transporte: 60000 }, NOW));
    expect(text).toBe(
      [
        '📊 Mis finanzas · diciembre 2026 (al 17 de diciembre)',
        '',
        '💰 Ingresos: $ 1.000.000',
        '💸 Gastos: $ 186.500 (−7% vs 1–17 de noviembre)',
        '🐷 Ahorros: $ 150.000 (15% de lo que entró)',
        '✅ Disponible: $ 663.500',
        '',
        'En qué se fue la plata:',
        '1. Ropa: $ 120.000',
        '2. Transporte: $ 51.500',
        '3. Comida: $ 15.000',
        '',
        'Presupuestos: 1 de 2 pasado (Comida)',
      ].join('\n'),
    );
  });

  it('handles an empty month and small details', () => {
    const text = summaryText(buildMonthSummary([], '2026-12', {}, NOW));
    expect(text).toContain('💸 Gastos: $ 0\n');
    expect(text).not.toContain('En qué se fue');
    expect(formatChange(0.3)).toBe('igual');
    expect(formatChange(12.6)).toBe('+13%');
    expect(formatChange(-5000)).toBe('−999%');
    expect(budgetLine({ total: 3, over: [] })).toBe('Presupuestos: los 3 dentro del límite');
    expect(monthTitle('2027-01')).toBe('enero 2027');
  });

  it('follows a custom cutoff: counts from payday and compares the same number of days', () => {
    // Cobro el 30: el ciclo de diciembre va del 30 nov al 29 dic; hoy es el día 18 del ciclo.
    const data = [...DATA, tx('expense', 5000, 'Comida', '2026-11-30'), tx('expense', 777, 'Comida', '2026-12-30')];
    const s = buildMonthSummary(data, '2026-12', {}, NOW, { kind: 'day', day: 30 });
    expect(s.title).toBe('diciembre 2026');
    expect(s.rangeNote).toBe('30 nov – 29 dic');
    expect(s.partialNote).toBe('al 17 de diciembre');
    expect(s.totals.expense).toBe(186500 + 5000); // el gasto del 30 de nov entra; el del 30 de dic ya es del ciclo siguiente
    expect(s.movements).toBe(8);
    // Ciclo anterior: 30 oct al 16 nov (18 días), no el mes completo.
    expect(s.compareLabel).toBe('vs 30 oct – 16 nov');
    expect(Math.round(s.expenseChange as number)).toBe(-4); // 191.500 vs 200.000
    expect(summaryText(s)).toContain('📊 Mis finanzas · diciembre 2026 (30 nov – 29 dic) (al 17 de diciembre)');
  });

  it('treats a finished custom cycle as a whole and the natural month as before', () => {
    const done = buildMonthSummary(DATA, '2026-11', {}, NOW, { kind: 'day', day: 30 });
    expect(done.partialNote).toBeNull();
    expect(done.compareLabel).toBe('vs octubre');
    expect(buildMonthSummary(DATA, '2026-12', {}, NOW).rangeNote).toBeNull();
  });
});
