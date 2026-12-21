import { describe, expect, it } from 'vitest';
import type { Transaction } from './categories';
import { boxCategories, filterMovements, periodTotals, spendingCategories } from './moneySummary';

const t = (type: Transaction['type'], amount: number, category: string, description = '') =>
  ({ id: `${type}${amount}`, userId: 'u', type, amount, category, description, date: '2026-12-01' }) as Transaction;
const rows = [
  t('income', 1000, 'Sueldo'),
  t('expense', 300, 'Comida', 'Cena'),
  t('expense', 100, 'Ropa'),
  t('refund', 50, 'Comida'),
  t('saving', 200, 'FCI'),
  t('saving', -80, 'FCI', 'Retiro'),
];

describe('cuentas de Inicio', () => {
  it('totales: la devolución baja los gastos y el retiro vuelve a lo disponible', () => {
    expect(periodTotals(rows)).toEqual({ totalIncome: 1000, totalExpense: 350, totalRefund: 50, totalSaving: 120, balance: 530 });
    expect(periodTotals([])).toEqual({ totalIncome: 0, totalExpense: 0, totalRefund: 0, totalSaving: 0, balance: 0 });
  });
  it('filtra por tarjeta y por búsqueda, sin importar mayúsculas', () => {
    expect(filterMovements(rows, null, '')).toBe(rows);
    expect(filterMovements(rows, 'balance', '')).toHaveLength(6);
    expect(filterMovements(rows, 'expense', 'CENA').map((x) => x.amount)).toEqual([300]);
  });
  it('categorías de la tarjeta abierta, de mayor a menor', () => {
    expect(boxCategories(rows, null)).toBeNull();
    expect(boxCategories(rows, 'balance')).toBeNull();
    expect(boxCategories(rows, 'expense')?.reduce((sum, c) => sum + c.value, 0)).toBe(350);
    expect(boxCategories(rows, 'saving')).toEqual([{ name: 'FCI', value: 120 }]);
  });
  it('sin tarjeta abierta junta gastos y ahorros', () => {
    expect(spendingCategories(rows)).toEqual([{ name: 'Comida', value: 300 }, { name: 'FCI', value: 120 }, { name: 'Ropa', value: 100 }]);
  });
});
