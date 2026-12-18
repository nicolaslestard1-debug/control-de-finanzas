import { describe, it, expect } from 'vitest';
import { categoryOptions, matchesCategory } from '../historyFilter';

const tx = (type: 'expense' | 'income' | 'refund' | 'saving', category: string, description = '') => ({ type, category, description });

describe('matchesCategory', () => {
  it('lets everything through without a filter', () => {
    expect(matchesCategory(tx('income', 'Sueldo'), null)).toBe(true);
  });

  it('uses the same grouping as the charts', () => {
    const transporte = { name: 'Transporte', types: ['expense' as const] };
    expect(matchesCategory(tx('expense', 'Uber'), transporte)).toBe(true);
    expect(matchesCategory(tx('expense', 'Nafta'), transporte)).toBe(true);
    expect(matchesCategory(tx('expense', 'Comida'), transporte)).toBe(false);
    const fci = { name: 'FCI Mercado Pago', types: ['saving' as const] };
    expect(matchesCategory(tx('saving', 'FCI', 'FCI Mercado Pago'), fci)).toBe(true);
  });

  it('only matches the movement types of the filter', () => {
    // "Transferencias" exists as expense and as income.
    const filter = { name: 'Transferencias', types: ['expense' as const, 'saving' as const] };
    expect(matchesCategory(tx('expense', 'Transferencias'), filter)).toBe(true);
    expect(matchesCategory(tx('income', 'Transferencias'), filter)).toBe(false);
  });
});

describe('categoryOptions', () => {
  it('lists grouped names once, alphabetically, with Otros last', () => {
    expect(categoryOptions([tx('expense', 'Otros'), tx('expense', 'Uber'), tx('expense', 'Comida'), tx('expense', 'Nafta'), tx('income', 'Sueldo')]))
      .toEqual(['Comida', 'Sueldo', 'Transporte', 'Otros']);
  });
});
