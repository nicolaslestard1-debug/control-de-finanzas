import { describe, expect, it } from 'vitest';
import {
  addMonths,
  automaticDuplicateIds,
  chargeDate,
  dueMonths,
  isRuleActive,
  nextChargeDate,
  recurringChargeId,
  type RecurringRule,
} from '../recurring';

const rule = (extra: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'r1',
  type: 'expense',
  amount: 1000,
  category: 'Otros',
  description: 'Alquiler',
  dayOfMonth: 10,
  ...extra,
});

describe('recurring: dates', () => {
  it('clamps the charge day to the end of short months', () => {
    expect(chargeDate('2026-02', 31)).toBe('2026-02-28');
    expect(chargeDate('2024-02', 31)).toBe('2024-02-29');
    expect(chargeDate('2026-04', 30)).toBe('2026-04-30');
  });

  it('adds months across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });

  it('builds a stable id per rule and month', () => {
    expect(recurringChargeId('abc', '2026-06')).toBe('recur_abc_2026-06');
  });
});

describe('recurring: fixed charges', () => {
  it('charges once the day arrives', () => {
    expect(dueMonths(rule(), new Date(2026, 5, 15))).toEqual(['2026-06']);
  });

  it('does not charge before the day', () => {
    expect(dueMonths(rule(), new Date(2026, 5, 5))).toEqual([]);
  });

  it('does not charge twice in the same month', () => {
    expect(dueMonths(rule({ lastProcessedMonth: '2026-06' }), new Date(2026, 5, 20))).toEqual([]);
  });

  it('does not charge a paused rule', () => {
    expect(dueMonths(rule({ active: false }), new Date(2026, 5, 15))).toEqual([]);
  });
});

describe('recurring: installments', () => {
  const plan = (extra: Partial<RecurringRule> = {}) =>
    rule({ totalCount: 6, generatedCount: 1, lastProcessedMonth: '2026-03', ...extra });

  it('catches up on months that already passed', () => {
    expect(dueMonths(plan(), new Date(2026, 5, 15))).toEqual(['2026-04', '2026-05', '2026-06']);
  });

  it('leaves the current month for when its day arrives', () => {
    expect(dueMonths(plan(), new Date(2026, 5, 5))).toEqual(['2026-04', '2026-05']);
  });

  it('never goes past the total number of installments', () => {
    expect(dueMonths(plan({ totalCount: 3, generatedCount: 2 }), new Date(2026, 5, 15))).toEqual(['2026-04']);
  });

  it('is finished once all installments were generated', () => {
    expect(isRuleActive(plan({ totalCount: 3, generatedCount: 3 }))).toBe(false);
    expect(dueMonths(plan({ totalCount: 3, generatedCount: 3 }), new Date(2026, 5, 15))).toEqual([]);
  });

  it('shows the next charge date', () => {
    expect(nextChargeDate(rule({ lastProcessedMonth: '2026-05' }), new Date(2026, 5, 15))).toBe('2026-06-10');
  });
});

describe('recurring: duplicates', () => {
  const row = (id: string) => ({
    id,
    type: 'expense',
    amount: 1000,
    category: 'Otros',
    description: 'Alquiler (Automático)',
    date: '2026-06-10',
  });

  it('keeps the generated entry and drops the extra copy', () => {
    expect(automaticDuplicateIds([row('manual1'), row('recur_r1_2026-06')])).toEqual(['manual1']);
  });

  it('leaves normal entries alone', () => {
    expect(automaticDuplicateIds([{ ...row('a'), description: 'Café' }, { ...row('b'), description: 'Café' }])).toEqual([]);
  });
});
