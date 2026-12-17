import { describe, expect, it } from 'vitest';
import { parseQuickEntry, type QuickType } from '../quickEntry';

const categories = (_type: QuickType) => ['Comida', 'Transporte', 'Otros'];

describe('quick entry', () => {
  it('reads several entries separated by commas', () => {
    const { items, skipped } = parseQuickEntry('café 2800, uber 3200', categories);
    expect(skipped).toEqual([]);
    expect(items.map((item) => item.amount)).toEqual([2800, 3200]);
    expect(items.every((item) => item.type === 'expense')).toBe(true);
  });

  it('skips text without an amount instead of guessing', () => {
    const { items, skipped } = parseQuickEntry('hola', categories);
    expect(items).toEqual([]);
    expect(skipped).toEqual(['hola']);
  });

  it('always returns a category from the available ones', () => {
    const { items } = parseQuickEntry('almuerzo 5000', categories);
    expect(categories('expense')).toContain(items[0].category);
  });
});
