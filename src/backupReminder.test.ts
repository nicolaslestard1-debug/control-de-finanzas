import { describe, expect, it } from 'vitest';
import { backupReminder } from './backupReminder';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 21);

describe('backupReminder', () => {
  it('avisa si nunca se hizo una copia y ya hay movimientos', () => {
    expect(backupReminder({}, 10, now)).toEqual({ days: null });
    expect(backupReminder({}, 9, now)).toBeNull();
  });
  it('avisa a los 30 días, no antes', () => {
    expect(backupReminder({ lastAt: now - 29 * DAY }, 50, now)).toBeNull();
    expect(backupReminder({ lastAt: now - 30 * DAY }, 50, now)).toEqual({ days: 30 });
  });
  it('«Más tarde» lo calla 7 días', () => {
    expect(backupReminder({ snoozedAt: now - 6 * DAY }, 50, now)).toBeNull();
    expect(backupReminder({ snoozedAt: now - 7 * DAY }, 50, now)).toEqual({ days: null });
  });
});
