import { describe, expect, it } from 'vitest';
import { topCategories } from '../categories';

const tx = (type: 'expense' | 'income' | 'saving' | 'refund', category: string, amount: number) => ({
  type,
  category,
  description: '',
  amount,
});

describe('top categories', () => {
  it('ranks expense categories from biggest to smallest', () => {
    const { items, total } = topCategories(
      [tx('expense', 'Comida', 1000), tx('expense', 'Comida', 500), tx('expense', 'Ropa', 2000), tx('income', 'Sueldo', 9000)],
      'expense',
    );
    expect(items).toEqual([
      { name: 'Ropa', value: 2000 },
      { name: 'Comida', value: 1500 },
    ]);
    expect(total).toBe(3500);
  });

  it('groups related categories like the charts do', () => {
    const { items } = topCategories([tx('expense', 'Uber', 100), tx('expense', 'Taxi', 50)], 'expense');
    expect(items).toEqual([{ name: 'Transporte', value: 150 }]);
  });

  it('keeps only the requested number and ignores negative adjustments', () => {
    const many = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => tx('expense', name, (i + 1) * 10));
    const { items, total } = topCategories([...many, tx('expense', 'Ajuste', -500)], 'expense', 3);
    expect(items.map((i) => i.name)).toEqual(['F', 'E', 'D']);
    expect(total).toBe(210);
  });
});
