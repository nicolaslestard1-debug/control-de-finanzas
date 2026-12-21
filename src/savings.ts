// Ahorros en pesos y en dólares. `amount` siempre está en pesos; un ahorro en dólares guarda además
// cuántos fueron en `usd`. Un retiro es un ahorro en negativo: baja los ahorros y sube el disponible.
export type WithdrawCurrency = 'ARS' | 'USD';
type Row = { type: string; amount: number; usd?: number | null };

const round = (value: number) => Math.round(value * 100) / 100;
export const formatUsd = (value: number) =>
  `${value < 0 ? '-' : ''}US$ ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(Math.abs(value))}`;

// Los dólares de un movimiento, o null si no es un ahorro en dólares.
export function usdOf(row: Row): number | null {
  return row.type === 'saving' && typeof row.usd === 'number' && Number.isFinite(row.usd) && row.usd !== 0 ? row.usd : null;
}

// Los dólares van con el mismo signo que los pesos.
export function signedUsd(value: number, pesos: number): number | null {
  if (!(value > 0) || !Number.isFinite(value)) return null;
  const usd = round(value);
  return usd > 0 ? (pesos < 0 ? -usd : usd) : null;
}

export type Withdrawal = { amount: number; description: string; usd?: number };

// Devuelve null si falta el monto o, en dólares, la cotización.
// `heldUsd`: los dólares que figuran en la app. Si no alcanzan, el retiro sale de los ahorros en pesos.
export function buildWithdrawal(value: number, currency: WithdrawCurrency, rate: number, heldUsd = 0): Withdrawal | null {
  if (!(value > 0) || !Number.isFinite(value)) return null;
  if (currency === 'USD' && !(rate > 0 && Number.isFinite(rate))) return null;
  const pesos = round(currency === 'USD' ? value * rate : value);
  if (!(pesos > 0)) return null;
  if (currency === 'ARS') return { amount: -pesos, description: 'Retiro de ahorros' };
  const usd = signedUsd(value, -pesos);
  return {
    amount: -pesos,
    description: `Retiro de ahorros (${formatUsd(value)} a $ ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(rate)})`,
    ...(usd !== null && round(value) <= heldUsd ? { usd } : {}),
  };
}

// Todo lo ahorrado menos lo retirado, sin importar el período. Los dólares se cuentan aparte,
// así su valor en pesos puede subir o bajar sin desarmar la cuenta.
export function savedTotals(transactions: Row[]): { pesos: number; usd: number; hasUsd: boolean } {
  let pesos = 0;
  let usd = 0;
  let hasUsd = false;
  for (const t of transactions) {
    if (t.type !== 'saving') continue;
    const dollars = usdOf(t);
    if (dollars === null) pesos += t.amount;
    else {
      usd += dollars;
      hasUsd = true;
    }
  }
  return { pesos: round(pesos), usd: round(usd), hasUsd };
}
