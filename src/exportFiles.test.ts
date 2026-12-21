import { describe, expect, it } from 'vitest';
import type { Transaction } from './categories';
import { sortForExport, toCsv } from './exportFiles';

const t = (id: string, over: Partial<Transaction> = {}) =>
  ({ id, userId: 'u', type: 'expense', amount: 100, category: 'Comida', description: 'x', date: '2026-12-01', ...over }) as Transaction;

describe('exportFiles', () => {
  it('ordena por fecha, categoría y monto de mayor a menor, sin tocar la lista original', () => {
    const list = [t('a', { date: '2026-12-02' }), t('b', { amount: 5 }), t('c', { amount: 50 }), t('d', { category: 'Auto' })];
    expect(sortForExport(list).map((x) => x.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(list[0].id).toBe('a');
  });
  it('arma el CSV con comillas y retiros en negativo', () => {
    expect(toCsv([t('r', { type: 'saving', amount: -500, category: 'Ajuste', description: 'Retiro "chico"' })])).toBe(
      'ID,Tipo,Monto,Categoría,Descripción,Fecha\nr,Ahorro,-500,Ajuste,"Retiro ""chico""",2026-12-01',
    );
  });
});
