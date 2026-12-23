import { describe, expect, it } from 'vitest';
import { buildBackup } from '../backup';
import { NATURAL_CUTOFF } from '../cycles';
import { parseBackupText, planRestore, type RestoreCurrent } from '../restore';

const NOW = new Date(2026, 11, 18);
const empty = (): RestoreCurrent => ({
  transactionIds: new Set(), recurringIds: new Set(), groupIds: new Set(), groupExpenseIds: new Set(),
  customCategories: { expense: [], income: [], refund: [], saving: [] },
  budgets: {}, cutoff: NATURAL_CUTOFF, dismissed: [],
});
const tx = (id: string, over: Record<string, unknown> = {}) => ({
  id, userId: 'otra-cuenta', type: 'expense', amount: 100, category: 'Comida', description: 'Almuerzo', date: '2026-12-01', createdAt: '2026-12-01T10:00:00.000Z', ...over,
});
const backup = (over: Record<string, unknown> = {}) => ({
  app: 'control-de-finanzas', version: 1, transactions: [], recurring: [], groups: [], groupExpenses: [],
  customCategories: { expense: [], income: [], refund: [], saving: [] }, budgets: {}, dismissedSuggestions: [], ...over,
});
const run = (data: Record<string, unknown>, current = empty()) => {
  const result = planRestore(data, current, 'yo', NOW);
  if ('error' in result) throw new Error(result.error);
  return result.plan;
};

describe('leer el archivo', () => {
  it('acepta una copia hecha por la propia app', () => {
    const text = JSON.stringify(buildBackup({
      transactions: [tx('a')], recurring: [], customCategories: {}, budgets: {}, dismissedSuggestions: [], groups: [], groupExpenses: [],
    }));
    const parsed = parseBackupText(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(run(parsed.data).counts.transactions.toAdd).toBe(1);
  });
  it('rechaza lo que no es una copia', () => {
    expect(parseBackupText('hola').ok).toBe(false);
    expect(parseBackupText('[1,2]').ok).toBe(false);
    expect(parseBackupText('{"app":"otra-cosa"}').ok).toBe(false);
  });
  it('rechaza una copia de una versión más nueva', () => {
    expect(parseBackupText(JSON.stringify(backup({ version: 2 }))).ok).toBe(false);
  });
});

describe('solo agrega lo que falta', () => {
  it('agrega los nuevos y cuenta los que ya están, sin tocarlos', () => {
    const current = empty();
    current.transactionIds = new Set(['a']);
    const plan = run(backup({ transactions: [tx('a'), tx('b'), tx('c')] }), current);
    expect(plan.counts.transactions).toEqual({ inBackup: 3, existing: 1, toAdd: 2, skipped: 0 });
    expect(plan.writes.map((w) => w.path)).toEqual(['transactions/b', 'transactions/c']);
  });
  it('restaurar dos veces no duplica nada', () => {
    const data = backup({ transactions: [tx('a'), tx('b')] });
    const first = run(data);
    const current = empty();
    current.transactionIds = new Set(first.writes.map((w) => w.path.split('/')[1]));
    const second = run(data, current);
    expect(second.counts.transactions.toAdd).toBe(0);
    expect(second.writes).toHaveLength(0);
    expect(second.hasChanges).toBe(false);
  });
  it('los movimientos quedan a nombre de la cuenta actual', () => {
    const plan = run(backup({ transactions: [tx('a', { userId: 'otra-cuenta' })] }));
    expect(plan.writes[0].data.userId).toBe('yo');
  });
  it('no deja pasar campos desconocidos', () => {
    const plan = run(backup({ transactions: [tx('a', { evil: 'x', __proto__: { x: 1 } })] }));
    expect(Object.keys(plan.writes[0].data).sort()).toEqual(['amount', 'category', 'createdAt', 'date', 'description', 'type', 'userId']);
  });
});

describe('descarta lo dañado', () => {
  it('fecha inexistente, monto raro, tipo raro o id con barras', () => {
    const plan = run(backup({
      transactions: [
        tx('ok1'), tx('f', { date: '2026-02-30' }), tx('m', { amount: 'mucho' }), tx('n', { amount: NaN }),
        tx('t', { type: 'regalo' }), tx('../x', {}), tx('c', { category: '  ' }), 'texto', null,
      ],
    }));
    expect(plan.counts.transactions).toEqual({ inBackup: 9, existing: 0, toAdd: 1, skipped: 8 });
  });
  it('un id repetido dentro del archivo se agrega una sola vez', () => {
    const plan = run(backup({ transactions: [tx('a'), tx('a', { amount: 999 })] }));
    expect(plan.counts.transactions).toMatchObject({ toAdd: 1, skipped: 1 });
    expect(plan.writes[0].data.amount).toBe(100);
  });
  it('un archivo con demasiados datos se rechaza', () => {
    const many = Array.from({ length: 20_001 }, (_, i) => tx(`t${i}`));
    expect(planRestore(backup({ transactions: many }), empty(), 'yo', NOW).ok).toBe(false);
  });
});

describe('fijos', () => {
  const rule = (over: Record<string, unknown> = {}) => ({
    id: 'r1', type: 'expense', amount: 5000, category: 'Impuestos', description: 'Alquiler', dayOfMonth: 5, lastProcessedMonth: '2026-06', active: true, ...over,
  });
  it('un fijo restaurado sigue desde este mes: no carga meses atrasados', () => {
    const plan = run(backup({ recurring: [rule()] }));
    expect(plan.writes[0].data.lastProcessedMonth).toBe('2026-12');
  });
  it('si ya estaba al día más adelante, se respeta', () => {
    const plan = run(backup({ recurring: [rule({ lastProcessedMonth: '2027-01' })] }));
    expect(plan.writes[0].data.lastProcessedMonth).toBe('2027-01');
  });
  it('un fijo terminado sigue terminado', () => {
    const plan = run(backup({ recurring: [rule({ active: false, endedAt: '2026-08-01T00:00:00.000Z' })] }));
    expect(plan.writes[0].data).toMatchObject({ active: false, endedAt: '2026-08-01T00:00:00.000Z' });
  });
  it('día inválido se descarta', () => {
    expect(run(backup({ recurring: [rule({ dayOfMonth: 40 })] })).counts.recurring.skipped).toBe(1);
  });
});

describe('grupos', () => {
  const group = { id: 'g1', name: 'Asado', members: [{ id: 'me', name: 'Yo' }, { id: 'm2', name: 'Juan' }] };
  const gx = (id: string, groupId = 'g1') => ({ id, groupId, kind: 'expense', description: 'Carne', amount: 300, paidBy: 'me', splitAmong: ['me', 'm2'], date: '2026-12-01' });
  it('restaura el grupo con sus gastos', () => {
    const plan = run(backup({ groups: [group], groupExpenses: [gx('e1'), gx('e2')] }));
    expect(plan.counts.groups.toAdd).toBe(1);
    expect(plan.counts.groupExpenses.toAdd).toBe(2);
  });
  it('un gasto cuyo grupo no existe se descarta', () => {
    const plan = run(backup({ groups: [], groupExpenses: [gx('e1', 'fantasma')] }));
    expect(plan.counts.groupExpenses).toMatchObject({ toAdd: 0, skipped: 1 });
  });
  it('un gasto de un grupo que ya existe en la cuenta se agrega', () => {
    const current = empty();
    current.groupIds = new Set(['g1']);
    const plan = run(backup({ groups: [group], groupExpenses: [gx('e1')] }), current);
    expect(plan.counts.groups.existing).toBe(1);
    expect(plan.counts.groupExpenses.toAdd).toBe(1);
  });
});

describe('ajustes', () => {
  it('las categorías propias se suman sin repetir', () => {
    const current = empty();
    current.customCategories.expense = ['Mascotas'];
    const plan = run(backup({ customCategories: { expense: ['mascotas', 'Gimnasio'], income: ['Freelance'] } }), current);
    expect(plan.categories?.added).toBe(2);
    expect(plan.categories?.next.expense).toEqual(['Mascotas', 'Gimnasio']);
    expect(plan.categories?.next.income).toEqual(['Freelance']);
  });
  it('presupuestos y corte: solo si no hay ninguno guardado', () => {
    const data = backup({ budgets: { Comida: 5000 }, periodCutoff: { kind: 'lastBusiness' } });
    const plan = run(data);
    expect(plan.budgets).toEqual({ Comida: 5000 });
    expect(plan.cutoff).toEqual({ kind: 'lastBusiness' });
    const current = empty();
    current.budgets = { Ropa: 1 };
    current.cutoff = { kind: 'day', day: 5 };
    const kept = run(data, current);
    expect(kept.budgets).toBeNull();
    expect(kept.cutoff).toBeNull();
  });
  it('lo descartado de antes se suma sin repetir', () => {
    const current = empty();
    current.dismissed = ['a'];
    const plan = run(backup({ dismissedSuggestions: ['a', 'b'] }), current);
    expect(plan.dismissed).toEqual({ next: ['a', 'b'], added: 1 });
  });
  it('una copia vacía no tiene cambios', () => {
    expect(run(backup()).hasChanges).toBe(false);
  });
});

describe('dólares de un ahorro', () => {
  it('vuelven con la copia, y se ignoran si no son un número o no es un ahorro', () => {
    const plan = run(backup({ transactions: [
      tx('a', { type: 'saving', usd: 500 }), tx('b', { type: 'saving', amount: -10, usd: -5 }),
      tx('c', { type: 'saving', usd: 'mil' }), tx('d', { usd: 9 }), tx('e', { type: 'saving', usd: null }),
    ] }));
    expect(plan.writes.map((w) => w.data.usd)).toEqual([500, -5, undefined, undefined, undefined]);
  });
});

describe('metas de ahorro', () => {
  const goals = { enabled: true, items: [{ id: 'g', name: 'Viaje', target: 1000, currency: 'USD', category: '' }] };
  it('vuelven solo si no hay ninguna', () => {
    expect(run(backup({ goals })).goals).toEqual(goals);
    expect(run(backup()).goals).toBeNull();
    const current = { ...empty(), goals: { enabled: false, items: [{ id: 'x', name: 'Otra', target: 5, currency: 'ARS' as const, category: '' }] } };
    expect(run(backup({ goals }), current).goals).toBeNull();
  });
});

describe('categorías ocultas', () => {
  const lists = (expense: string[]) => ({ expense, income: [], refund: [], saving: [] });
  it('vuelven solo si no hay ninguna oculta', () => {
    expect(run(backup({ hiddenCategories: lists(['Ropa']) })).hidden).toEqual(lists(['Ropa']));
    expect(run(backup()).hidden).toBeNull();
    expect(run(backup({ hiddenCategories: lists(['Ropa']) }), { ...empty(), hiddenCategories: lists(['Viajes']) }).hidden).toBeNull();
  });
});
