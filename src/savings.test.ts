import { describe, expect, it } from 'vitest';
import { buildWithdrawal, totalSaved } from './savings';

describe('buildWithdrawal', () => {
  it('en pesos queda en negativo', () => {
    expect(buildWithdrawal(1000, 'ARS', 0)).toEqual({ amount: -1000, description: 'Retiro de ahorros' });
  });
  it('en dólares convierte y deja anotada la cotización', () => {
    expect(buildWithdrawal(100, 'USD', 1400)).toEqual({ amount: -140000, description: 'Retiro de ahorros (US$ 100 a $ 1.400)' });
  });
  it('sin monto o sin cotización no arma nada', () => {
    expect(buildWithdrawal(0, 'ARS', 0)).toBeNull();
    expect(buildWithdrawal(-5, 'ARS', 0)).toBeNull();
    expect(buildWithdrawal(NaN, 'ARS', 0)).toBeNull();
    expect(buildWithdrawal(10, 'USD', 0)).toBeNull();
  });
});

describe('totalSaved', () => {
  it('suma ahorros, resta retiros e ignora el resto', () => {
    expect(totalSaved([{ type: 'saving', amount: 500 }, { type: 'saving', amount: -120.5 }, { type: 'expense', amount: 999 }])).toBe(379.5);
    expect(totalSaved([])).toBe(0);
  });
});
