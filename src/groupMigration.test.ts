import { describe, expect, it } from 'vitest';
import { ME, type Group, type GroupExpense } from './groups';
import { cleanMapping, importId, planImport, suggestMapping } from './groupMigration';
import { toViewGroup, type SharedGroupDoc } from './sharedGroups';

const personal: Group = {
  id: 'p1',
  name: 'Viaje',
  members: [{ id: ME, name: 'Yo' }, { id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }],
};
const exp = (id: string, over: Partial<GroupExpense> = {}): GroupExpense => ({
  id, groupId: 'p1', kind: 'expense', description: 'Cena', amount: 300, paidBy: ME, splitAmong: [ME, 'a', 'b'], date: '2026-12-01', ...over,
});
const shared: SharedGroupDoc = {
  id: 's1', name: 'Viaje', ownerUid: 'me', memberUids: ['me', 'ua', 'ub'],
  members: { me: { name: 'Nico' }, ua: { name: 'Ana Pérez' }, ub: { name: 'Beto' } }, inviteOpen: true,
};
const base = { personal, shared, existing: [], myUid: 'me' };

describe('importId', () => {
  it('es estable y seguro', () => {
    expect(importId('p1', 'e1')).toBe('mig-p1-e1');
    expect(importId('p/1', 'e 1')).toBe('mig-p_1-e_1');
  });
});

describe('cleanMapping', () => {
  it('una cuenta no puede ser dos nombres', () => {
    expect(cleanMapping({ a: 'ua', b: 'ua' })).toEqual({ a: 'ua', b: '' });
  });
});

describe('suggestMapping', () => {
  it('propone por nombre cuando es claro', () => {
    const view = toViewGroup(shared, 'me');
    expect(suggestMapping(personal, view)).toEqual({ a: 'ua', b: 'ub' });
  });
  it('no propone si hay dos coincidencias', () => {
    const doc = { ...shared, memberUids: [...shared.memberUids, 'uc'], members: { ...shared.members, uc: { name: 'Ana López' } } };
    expect(suggestMapping(personal, toViewGroup(doc, 'me')).a).toBe('');
  });
});

describe('planImport', () => {
  it('traduce ids y deja los saldos iguales', () => {
    const plan = planImport({ ...base, expenses: [exp('e1')], mapping: { a: 'ua', b: 'ub' } });
    expect(plan.docs).toHaveLength(1);
    expect(plan.docs[0]).toMatchObject({ id: 'mig-p1-e1', paidBy: 'me', splitAmong: ['me', 'ua', 'ub'], amount: 300 });
    expect(plan.balances.find((b) => b.id === ME)?.value).toBeCloseTo(200);
  });
  it('deja afuera gastos con alguien sin cuenta', () => {
    const plan = planImport({ ...base, expenses: [exp('e1'), exp('e2', { splitAmong: [ME, 'a'] })], mapping: { a: 'ua', b: '' } });
    expect(plan.docs.map((d) => d.id)).toEqual(['mig-p1-e2']);
    expect(plan.noAccount).toBe(1);
  });
  it('no duplica lo ya traído', () => {
    const existing = [{ id: 'mig-p1-e1', groupId: 's1', kind: 'expense' as const, description: 'x', amount: 1, paidBy: 'me', splitAmong: ['me'], date: '2026-12-01', createdBy: 'me' }];
    const plan = planImport({ ...base, existing, expenses: [exp('e1'), exp('e2')], mapping: { a: 'ua', b: 'ub' } });
    expect(plan.alreadyThere).toBe(1);
    expect(plan.docs.map((d) => d.id)).toEqual(['mig-p1-e2']);
  });
  it('descarta montos y fechas inválidos', () => {
    const plan = planImport({ ...base, expenses: [exp('e1', { amount: 0 }), exp('e2', { amount: NaN }), exp('e3', { date: 'ayer' }), exp('e4', { splitAmong: [] })], mapping: { a: 'ua', b: 'ub' } });
    expect(plan.docs).toHaveLength(0);
    expect(plan.invalid).toBe(4);
  });
  it('descarta cuentas que ya no están en el grupo y recorta la descripción', () => {
    const left = { ...shared, memberUids: ['me', 'ub'] };
    const plan = planImport({ ...base, shared: left, expenses: [exp('e1'), exp('e2', { splitAmong: [ME, 'b'], description: 'x'.repeat(300) })], mapping: { a: 'ua', b: 'ub' } });
    expect(plan.docs).toHaveLength(1);
    expect(plan.docs[0].description).toHaveLength(200);
  });
  it('ignora gastos de otros grupos', () => {
    const plan = planImport({ ...base, expenses: [exp('e1', { groupId: 'otro' })], mapping: { a: 'ua', b: 'ub' } });
    expect(plan.total).toBe(0);
  });
});
