import { describe, expect, it } from 'vitest';
import { ME, groupBalances } from './groups';
import {
  canDeleteSharedExpense, cleanMemberName, cleanSharedGroup, inviteLink, parseJoinParam, toViewExpense, toViewGroup,
  type SharedExpenseDoc, type SharedGroupDoc,
} from './sharedGroups';

const group: SharedGroupDoc = {
  id: 'g1', name: 'Casa', ownerUid: 'ana', memberUids: ['ana', 'beto'], inviteOpen: true,
  members: { ana: { name: 'Ana' }, beto: { name: 'Beto' }, carla: { name: 'Carla' } },
};
const exp = (over: Partial<SharedExpenseDoc>): SharedExpenseDoc => ({
  id: 'e', groupId: 'g1', kind: 'expense', description: 'Super', amount: 100, paidBy: 'ana', splitAmong: ['ana', 'beto'], date: '2026-12-01', createdBy: 'ana', ...over,
});

describe('vista de un grupo compartido', () => {
  it('te ve a vos primero como "Yo" y a los demás por nombre', () => {
    const view = toViewGroup(group, 'beto');
    expect(view.members.map((m) => m.id)).toEqual([ME, 'ana', 'carla']);
    expect(view.members[0].name).toBe('Yo');
    expect(view.members[1].name).toBe('Ana');
  });
  it('quien se fue sigue en la lista, marcado, para no perder sus gastos', () => {
    const view = toViewGroup(group, 'ana');
    expect(view.members.at(-1)).toEqual({ id: 'carla', name: 'Carla (ya no está)', left: true });
  });
  it('cada uno ve su saldo desde su propia cuenta', () => {
    const e = exp({ amount: 100, paidBy: 'ana', splitAmong: ['ana', 'beto'] });
    const ana = groupBalances(toViewGroup(group, 'ana'), [toViewExpense(e, 'ana')]);
    const beto = groupBalances(toViewGroup(group, 'beto'), [toViewExpense(e, 'beto')]);
    expect(ana[ME]).toBe(50);
    expect(beto[ME]).toBe(-50);
  });
  it('los gastos de quien se fue siguen contando', () => {
    const e = exp({ paidBy: 'carla', splitAmong: ['carla', 'ana'], amount: 60 });
    const bal = groupBalances(toViewGroup(group, 'ana'), [toViewExpense(e, 'ana')]);
    expect(bal.carla).toBe(30);
    expect(bal[ME]).toBe(-30);
  });
});

describe('permisos en pantalla', () => {
  it('borra quien lo cargó o quien creó el grupo', () => {
    const e = exp({ createdBy: 'beto' });
    expect(canDeleteSharedExpense(e, group, 'beto')).toBe(true);
    expect(canDeleteSharedExpense(e, group, 'ana')).toBe(true);
    expect(canDeleteSharedExpense(e, group, 'otra')).toBe(false);
  });
});

describe('link de invitación', () => {
  it('arma y lee el link', () => {
    const id = '3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d';
    const link = inviteLink('https://app.example', id);
    expect(link).toBe(`https://app.example/?unirme=${id}`);
    expect(parseJoinParam(new URL(link).search)).toBe(id);
  });
  it('rechaza valores raros', () => {
    expect(parseJoinParam('')).toBeNull();
    expect(parseJoinParam('?unirme=corto')).toBeNull();
    expect(parseJoinParam('?unirme=../../users/otro/transactions')).toBeNull();
  });
});

describe('limpieza de datos', () => {
  it('un grupo con datos incompletos no rompe', () => {
    const g = cleanSharedGroup('x', { name: 5, members: null, memberUids: 'raro' });
    expect(g.name).toBe('5');
    expect(g.memberUids).toEqual([]);
    expect(g.inviteOpen).toBe(false);
  });
  it('el nombre del miembro queda corto y nunca vacío', () => {
    expect(cleanMemberName('  ')).toBe('Sin nombre');
    expect(cleanMemberName(null)).toBe('Sin nombre');
    expect(cleanMemberName('a'.repeat(100))).toHaveLength(40);
  });
});
