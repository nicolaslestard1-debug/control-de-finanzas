import { describe, expect, it } from 'vitest';
import type { Transaction } from './categories';
import { NO_GOALS, cleanGoals, goalProgress, savingCategories, type Goal } from './goals';

const t = (amount: number, category: string, over: Partial<Transaction> = {}) =>
  ({ id: `${amount}`, userId: 'u', type: 'saving', amount, category, description: '', date: '2026-12-01', ...over }) as Transaction;
const goal = (over: Partial<Goal> = {}): Goal => ({ id: 'g', name: 'Vacaciones', target: 1000, currency: 'ARS', category: '', ...over });

describe('cleanGoals', () => {
  it('vienen apagadas y descarta lo que no sirve', () => {
    expect(cleanGoals(undefined)).toEqual(NO_GOALS);
    const raw = { enabled: true, items: [goal(), goal(), goal({ id: 'x', target: 0 }), goal({ id: 'y', name: ' ' }), null, { ...goal({ id: 'z' }), currency: 'EUR' }] };
    expect(cleanGoals(raw)).toEqual({ enabled: true, items: [goal(), goal({ id: 'z' })] });
  });
});

describe('goalProgress', () => {
  const rows = [t(600, 'FCI'), t(-100, 'Ajuste'), t(900, 'Efectivo'), t(-200, 'Efectivo'), t(500000, 'Dólares', { usd: 500 }), t(77, 'FCI', { type: 'expense' })];
  it('todo lo ahorrado, con retiros, separando pesos y dólares', () => {
    expect(goalProgress([goal({ target: 2400 })], rows)[0]).toMatchObject({ saved: 1200, share: 0.5, left: 1200 });
    expect(goalProgress([goal({ target: 1000, currency: 'USD' })], rows)[0]).toMatchObject({ saved: 500, share: 0.5 });
  });
  it('por categoría, y nunca pasa del 100% ni baja de 0', () => {
    expect(goalProgress([goal({ category: 'Efectivo' })], rows)[0]).toMatchObject({ saved: 700, share: 0.7 });
    expect(goalProgress([goal({ target: 10 })], rows)[0]).toMatchObject({ share: 1, left: 0 });
    expect(goalProgress([goal()], [t(-50, 'Ajuste')])[0].share).toBe(0);
  });
  it('ofrece las categorías con ahorros, sin los ajustes', () => {
    expect(savingCategories(rows)).toEqual(['Dólares', 'Efectivo', 'FCI']);
  });
});
