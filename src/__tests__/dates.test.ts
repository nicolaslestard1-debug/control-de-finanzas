import { describe, expect, it } from 'vitest';
import { formatTransactionDate, localIsoDate, parseIsoDate } from '../dates';

describe('dates', () => {
  it('uses the local day even late at night (no "one day early" bug)', () => {
    expect(localIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localIsoDate(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });

  it('reads YYYY-MM-DD as a local date', () => {
    const date = parseIsoDate('2026-03-05');
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(2);
    expect(date?.getDate()).toBe(5);
  });

  it('rejects text that is not a date', () => {
    expect(parseIsoDate('05/03/2026')).toBeNull();
    expect(parseIsoDate('')).toBeNull();
  });

  it('formats without shifting the day', () => {
    const text = formatTransactionDate('2026-03-05');
    expect(text).toContain('2026');
    expect(text).toContain('05');
  });
});
