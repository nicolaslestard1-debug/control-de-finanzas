import { describe, expect, it } from 'vitest';
import type { TransactionType } from './categories';
import { NO_LISTS, categoryRows, changeWrites, checkName, cleanLists, describeChange, planCategoryChange, undoWrites, type CategoryState, type CategoryWrite } from './categoryChange';

const t = (id: string, category: string, type: TransactionType = 'expense') => ({ id, type, category, description: '' });
const base = (over: Partial<CategoryState> = {}): CategoryState => ({
  transactions: [t('a', 'Kiosko'), t('b', 'Kiosko'), t('c', 'Comida'), t('d', 'Kiosko', 'income')],
  recurring: [{ id: 'r', type: 'expense', category: 'Kiosko' }],
  custom: { ...NO_LISTS, expense: ['Kiosko', 'Terapia'] },
  hidden: NO_LISTS,
  budgets: {},
  goals: { enabled: false, items: [] },
  ...over,
});

// Aplica los cambios en memoria, como haría la base.
function apply(state: CategoryState, writes: CategoryWrite[]): CategoryState {
  const next = structuredClone(state);
  for (const { path, data } of writes) {
    const [table, id] = path.split('/');
    if (table === 'transactions') Object.assign(next.transactions.find((x) => x.id === id)!, data);
    else if (table === 'recurringTransactions') Object.assign(next.recurring.find((x) => x.id === id)!, data);
    else if (table === 'customCategories') next.custom = data as CategoryState['custom'];
    else if (id === 'categories') next.hidden = data.hidden as CategoryState['hidden'];
    else if (id === 'budgets') next.budgets = data.limits as CategoryState['budgets'];
    else if (id === 'goals') next.goals = data as CategoryState['goals'];
  }
  return next;
}
const roundTrip = (state: CategoryState, type: TransactionType, from: string, to: string) => {
  const change = planCategoryChange(state, type, from, to);
  const after = apply(state, changeWrites(state, change));
  return { change, after, back: apply(after, undoWrites(after, change)) };
};

describe('juntar y renombrar', () => {
  it('juntar mueve movimientos y Fijos de ese tipo, nada más, y se deshace', () => {
    const state = base();
    const { change, after, back } = roundTrip(state, 'expense', 'Kiosko', 'Comida');
    expect(describeChange(change)).toBe('2 movimientos y 1 Fijo');
    expect(after.transactions.map((x) => x.category)).toEqual(['Comida', 'Comida', 'Comida', 'Kiosko']);
    expect(after.recurring[0].category).toBe('Comida');
    expect(after.custom.expense).toEqual(['Terapia']);
    // Los que ya eran "Comida" no se tocan al deshacer.
    expect(back.transactions).toEqual(state.transactions);
    expect(back.recurring).toEqual(state.recurring);
    expect([...back.custom.expense].sort()).toEqual(['Kiosko', 'Terapia']);
  });

  it('solo escribe el campo categoría en cada movimiento', () => {
    const state = base();
    const writes = changeWrites(state, planCategoryChange(state, 'expense', 'Kiosko', 'Comida'));
    const rows = writes.filter((w) => w.path.startsWith('transactions/'));
    expect(rows).toEqual([
      { path: 'transactions/a', data: { category: 'Comida' }, mode: 'update' },
      { path: 'transactions/b', data: { category: 'Comida' }, mode: 'update' },
    ]);
  });

  it('renombrar suma el nombre nuevo a la lista propia y se deshace', () => {
    const { after, back } = roundTrip(base(), 'expense', 'Kiosko', 'Kiosco');
    expect(after.custom.expense).toEqual(['Terapia', 'Kiosco']);
    expect(back.custom.expense).toEqual(['Terapia', 'Kiosko']);
  });

  it('deshacer no pisa lo que se editó o borró después', () => {
    const state = base();
    const change = planCategoryChange(state, 'expense', 'Kiosko', 'Comida');
    const after = apply(state, changeWrites(state, change));
    after.transactions = after.transactions.filter((x) => x.id !== 'a').map((x) => (x.id === 'b' ? { ...x, category: 'Ropa' } : x));
    expect(undoWrites(after, change).filter((w) => w.path.startsWith('transactions/'))).toEqual([]);
  });

  it('el presupuesto se suma al destino y vuelve al deshacer', () => {
    const { after, back } = roundTrip(base({ budgets: { Kiosko: 100, Comida: 500 } }), 'expense', 'Kiosko', 'Comida');
    expect(after.budgets).toEqual({ Comida: 600 });
    expect(back.budgets).toEqual({ Kiosko: 100, Comida: 500 });
    const renamed = roundTrip(base({ budgets: { Kiosko: 100 } }), 'expense', 'Kiosko', 'Kiosco');
    expect(renamed.after.budgets).toEqual({ Kiosco: 100 });
    expect(renamed.back.budgets).toEqual({ Kiosko: 100 });
  });

  it('el presupuesto de un grupo básico no se mueve', () => {
    const state = base({ transactions: [t('a', 'Uber')], custom: { ...NO_LISTS, expense: ['Uber'] }, budgets: { Transporte: 100 } });
    expect(planCategoryChange(state, 'expense', 'Uber', 'Viajes').budget).toBeNull();
  });

  it('las metas de ahorro siguen a su categoría', () => {
    const goals = { enabled: true, items: [{ id: 'g', name: 'Viaje', target: 10, currency: 'ARS' as const, category: 'Ahorros' }] };
    const { after, back } = roundTrip(base({ transactions: [t('s', 'Ahorros', 'saving')], goals }), 'saving', 'Ahorros', 'FCI');
    expect(after.goals.items[0].category).toBe('FCI');
    expect(back.goals).toEqual(goals);
  });

  it('si el destino estaba oculto, se vuelve a mostrar', () => {
    const { after, back } = roundTrip(base({ hidden: { ...NO_LISTS, expense: ['Comida'] } }), 'expense', 'Kiosko', 'Comida');
    expect(after.hidden.expense).toEqual([]);
    expect(back.hidden.expense).toEqual(['Comida']);
  });
});

describe('lista y nombres', () => {
  it('muestra básicas, propias y en uso, con cuántos movimientos tienen', () => {
    const rows = categoryRows(base({ transactions: [t('a', 'Kiosko'), t('b', 'Uber'), t('c', 'Ajuste')] }), 'expense');
    expect(rows.find((r) => r.name === 'Kiosko')).toMatchObject({ basic: false, count: 1, rules: 1 });
    expect(rows.find((r) => r.name === 'Uber')).toMatchObject({ basic: false, count: 1 });
    expect(rows.some((r) => r.name === 'Ajuste')).toBe(false);
    expect(rows.at(-1)?.name).toBe('Otros');
  });

  it('reconoce un nombre repetido sin importar mayúsculas ni tildes', () => {
    const rows = categoryRows(base(), 'expense');
    expect(checkName(rows, ' educacion ')).toEqual({ name: 'educacion', existing: 'Educación' });
    expect(checkName(rows, 'Mascotas')).toEqual({ name: 'Mascotas', existing: null });
    expect(checkName(rows, '  ')).toHaveProperty('error');
    expect(checkName(rows, 'ajuste')).toHaveProperty('error');
    expect(checkName(rows, 'x'.repeat(41))).toHaveProperty('error');
  });

  it('limpia lo guardado', () => {
    expect(cleanLists(null)).toEqual(NO_LISTS);
    expect(cleanLists({ expense: ['A', 'A', 3, ''] })).toEqual({ ...NO_LISTS, expense: ['A'] });
  });
});
