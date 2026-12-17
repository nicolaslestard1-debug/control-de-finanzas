import { describe, expect, it } from 'vitest';
import { ME, groupBalances, myShare, parseMemberNames, settleUp, type Group, type GroupExpense } from '../groups';

const group: Group = {
  id: 'g1',
  name: 'Viaje',
  members: [
    { id: ME, name: 'Vos' },
    { id: 'a', name: 'Ana' },
  ],
};

const expense = (extra: Partial<GroupExpense>): GroupExpense => ({
  id: 'e1',
  groupId: 'g1',
  kind: 'expense',
  description: 'Cena',
  amount: 1000,
  paidBy: ME,
  splitAmong: [ME, 'a'],
  date: '2026-06-01',
  ...extra,
});

describe('groups', () => {
  it('splits an expense evenly', () => {
    const balance = groupBalances(group, [expense({})]);
    expect(balance[ME]).toBe(500);
    expect(balance.a).toBe(-500);
  });

  it('says who pays whom', () => {
    const debts = settleUp(groupBalances(group, [expense({})]));
    expect(debts).toEqual([{ from: 'a', to: ME, amount: 500 }]);
  });

  it('leaves nothing pending after a payment', () => {
    const payment = expense({ id: 'p1', kind: 'payment', amount: 500, paidBy: 'a', splitAmong: [ME] });
    const balance = groupBalances(group, [expense({}), payment]);
    expect(settleUp(balance)).toEqual([]);
  });

  it('computes my part of an expense', () => {
    expect(myShare({ amount: 1000, splitAmong: [ME, 'a'] })).toBe(500);
    expect(myShare({ amount: 1000, splitAmong: ['a'] })).toBe(0);
  });

  it('reads member names from free text', () => {
    expect(parseMemberNames('ana, beto y carla, yo, Ana')).toEqual(['Ana', 'Beto', 'Carla']);
  });
});
