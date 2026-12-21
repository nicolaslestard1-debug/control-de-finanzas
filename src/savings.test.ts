import { describe, expect, it } from 'vitest';
import { buildWithdrawal, savedTotals, signedUsd, usdOf } from './savings';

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

describe('dólares', () => {
  it('un retiro descuenta dólares solo si los hay', () => {
    expect(buildWithdrawal(100, 'USD', 1400, 100)?.usd).toBe(-100);
    expect(buildWithdrawal(100, 'USD', 1400, 99)).not.toHaveProperty('usd');
    expect(buildWithdrawal(100, 'ARS', 0, 500)).not.toHaveProperty('usd');
  });
  it('solo cuentan en ahorros y con un número válido', () => {
    expect(usdOf({ type: 'saving', amount: 1, usd: 5 })).toBe(5);
    expect(usdOf({ type: 'expense', amount: 1, usd: 5 })).toBeNull();
    expect(usdOf({ type: 'saving', amount: 1, usd: null })).toBeNull();
    expect(usdOf({ type: 'saving', amount: 1, usd: NaN })).toBeNull();
    expect(signedUsd(10, -500)).toBe(-10);
    expect(signedUsd(0, 500)).toBeNull();
  });
  it('comprar barato y vender caro no deja los ahorros en pesos en rojo', () => {
    expect(savedTotals([
      { type: 'saving', amount: 30000 },
      { type: 'saving', amount: 500000, usd: 500 },
      { type: 'saving', amount: -750000, usd: -500 },
      { type: 'saving', amount: -10000 },
      { type: 'expense', amount: 999 },
    ])).toEqual({ pesos: 20000, usd: 0, hasUsd: true });
  });
});
