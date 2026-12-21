// Retiro de ahorros: es un movimiento de tipo "ahorro" en negativo, igual que el ajuste manual.
// Baja los ahorros y sube el disponible. No cambia cómo se guardan los datos.
export type WithdrawCurrency = 'ARS' | 'USD';

const usd = (value: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(value);

// Devuelve null si falta el monto o, en dólares, la cotización.
export function buildWithdrawal(value: number, currency: WithdrawCurrency, rate: number): { amount: number; description: string } | null {
  if (!(value > 0) || !Number.isFinite(value)) return null;
  if (currency === 'USD' && !(rate > 0 && Number.isFinite(rate))) return null;
  const pesos = Math.round((currency === 'USD' ? value * rate : value) * 100) / 100;
  if (!(pesos > 0)) return null;
  return {
    amount: -pesos,
    description: currency === 'USD' ? `Retiro de ahorros (US$ ${usd(value)} a $ ${usd(rate)})` : 'Retiro de ahorros',
  };
}

// Todo lo ahorrado menos lo retirado, en pesos.
export function totalSaved(transactions: { type: string; amount: number }[]): number {
  const sum = transactions.reduce((total, t) => (t.type === 'saving' ? total + t.amount : total), 0);
  return Math.round(sum * 100) / 100;
}
