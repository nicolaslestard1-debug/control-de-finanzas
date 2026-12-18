import { describe, it, expect } from 'vitest';
import { inRange, monthlySeries, percentChange, previousPeriod, seriesEndMonth, sumTotals } from '../analysisStats';

const tx = (type: 'income' | 'expense' | 'refund' | 'saving', amount: number, date: string) => ({ type, amount, date });

describe('sumTotals', () => {
  it('nets refunds against expenses, like the Inicio cards', () => {
    expect(sumTotals([tx('income', 1000, '2026-12-01'), tx('expense', 300, '2026-12-02'), tx('refund', 50, '2026-12-03'), tx('saving', 200, '2026-12-04')]))
      .toEqual({ income: 1000, expense: 250, saving: 200, balance: 550 });
  });
});

describe('previousPeriod', () => {
  const now = new Date(2026, 11, 17, 22, 30); // 17 Dec 2026, late evening (would be the 18th in UTC)

  it('compares this month with the same days of last month', () => {
    expect(previousPeriod('month', '', '', now)).toEqual({ start: '2026-11-01', end: '2026-11-17', label: 'vs 1–17 nov' });
  });

  it('caps at the end of a shorter month and says the whole month', () => {
    expect(previousPeriod('month', '', '', new Date(2026, 2, 31))).toEqual({ start: '2026-02-01', end: '2026-02-28', label: 'vs feb' });
  });

  it('crosses the year for January', () => {
    expect(previousPeriod('month', '', '', new Date(2027, 0, 10))?.start).toBe('2026-12-01');
  });

  it('compares this year with last year up to the same day', () => {
    expect(previousPeriod('year', '', '', now)).toEqual({ start: '2025-01-01', end: '2025-12-17', label: 'vs 2025 a la misma fecha' });
  });

  it('compares the last 7 days with the 8 days before', () => {
    expect(previousPeriod('week', '', '', now)).toEqual({ start: '2026-12-02', end: '2026-12-09', label: 'vs 7 días anteriores' });
  });

  it('uses a window of the same length before a custom range', () => {
    expect(previousPeriod('custom', '2026-12-11', '2026-12-20', now)).toMatchObject({ start: '2026-12-01', end: '2026-12-10' });
  });

  it('has nothing to compare for all time, open or invalid ranges', () => {
    expect(previousPeriod('all', '', '', now)).toBeNull();
    expect(previousPeriod('custom', '2026-12-01', '', now)).toBeNull();
    expect(previousPeriod('custom', '2026-12-20', '2026-12-01', now)).toBeNull();
  });
});

describe('helpers', () => {
  it('percentChange', () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(-50, -100)).toBe(50);
    expect(percentChange(10, 0)).toBeNull();
  });

  it('inRange is inclusive', () => {
    expect(inRange('2026-12-01', '2026-12-01', '2026-12-10')).toBe(true);
    expect(inRange('2026-12-11', '2026-12-01', '2026-12-10')).toBe(false);
    expect(inRange('', '2026-12-01', '2026-12-10')).toBe(false);
  });

  it('seriesEndMonth follows the custom end date, otherwise this month', () => {
    expect(seriesEndMonth('custom', '2026-05-20', new Date(2026, 11, 17))).toBe('2026-05');
    expect(seriesEndMonth('month', '', new Date(2026, 11, 31, 23, 0))).toBe('2026-12');
  });
});

describe('monthlySeries', () => {
  it('builds the last 6 months, oldest first, with empty months at zero', () => {
    const series = monthlySeries(
      [tx('income', 1000, '2026-12-01'), tx('expense', 300, '2026-12-05'), tx('refund', 400, '2026-11-02'), tx('saving', 100, '2026-08-15'), tx('expense', 999, '2026-06-30')],
      '2026-12',
    );
    expect(series.map((p) => p.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(series[0].label).toBe('jul 26');
    expect(series[5]).toMatchObject({ Ingresos: 1000, Gastos: 300, Ahorros: 0 });
    expect(series[1]).toMatchObject({ Ahorros: 100 });
    // A month with only a refund shows no negative expense.
    expect(series[4].Gastos).toBe(0);
  });

  it('labels January with its year', () => {
    expect(monthlySeries([], '2027-02').map((p) => p.label)).toEqual(['sep 26', 'oct', 'nov', 'dic', 'ene 27', 'feb']);
  });
});
