import { describe, expect, it } from 'vitest';
import { isRangeInvalid, parsePinnedPeriod, transactionInPeriod } from '../periodFilter';

const now = new Date(2026, 5, 15);

describe('period filter', () => {
  it('shows everything for "all"', () => {
    expect(transactionInPeriod('2020-01-01', 'all', '', '', now)).toBe(true);
  });

  it('filters by month and year', () => {
    expect(transactionInPeriod('2026-06-01', 'month', '', '', now)).toBe(true);
    expect(transactionInPeriod('2026-05-31', 'month', '', '', now)).toBe(false);
    expect(transactionInPeriod('2026-01-01', 'year', '', '', now)).toBe(true);
    expect(transactionInPeriod('2025-12-31', 'year', '', '', now)).toBe(false);
  });

  it('filters by the last 7 days', () => {
    expect(transactionInPeriod('2026-06-08', 'week', '', '', now)).toBe(true);
    expect(transactionInPeriod('2026-06-07', 'week', '', '', now)).toBe(false);
  });

  it('filters by a custom range, both ends included', () => {
    expect(transactionInPeriod('2026-03-01', 'custom', '2026-03-01', '2026-03-31', now)).toBe(true);
    expect(transactionInPeriod('2026-03-31', 'custom', '2026-03-01', '2026-03-31', now)).toBe(true);
    expect(transactionInPeriod('2026-04-01', 'custom', '2026-03-01', '2026-03-31', now)).toBe(false);
  });

  it('flags an upside-down range', () => {
    expect(isRangeInvalid('2026-04-01', '2026-03-01')).toBe(true);
    expect(isRangeInvalid('2026-03-01', '2026-04-01')).toBe(false);
  });

  it('reads a saved period and ignores broken ones', () => {
    expect(parsePinnedPeriod('{"start":"2026-01-01","end":"2026-01-31"}')).toEqual({ start: '2026-01-01', end: '2026-01-31' });
    expect(parsePinnedPeriod('not json')).toBeNull();
    expect(parsePinnedPeriod('{"start":"2026-02-01","end":"2026-01-01"}')).toBeNull();
    expect(parsePinnedPeriod(null)).toBeNull();
  });
});
