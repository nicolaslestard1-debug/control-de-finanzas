// Numbers for the Análisis tab: period totals, the same totals for the period
// just before (to compare), and a month-by-month series. Pure functions.
import { localIsoDate, parseIsoDate } from './dates';
import type { TimeFilter } from './periodFilter';
import type { Transaction } from './categories';

type Tx = Pick<Transaction, 'type' | 'amount' | 'date'>;

export interface PeriodTotals {
  income: number;
  /** Expenses minus refunds, like the Gastos card in Inicio. */
  expense: number;
  saving: number;
  /** What is left: income + refunds − expenses − savings. */
  balance: number;
}

export function sumTotals(transactions: Tx[]): PeriodTotals {
  const totals: PeriodTotals = { income: 0, expense: 0, saving: 0, balance: 0 };
  for (const t of transactions) {
    const amount = Number(t.amount) || 0;
    if (t.type === 'income') {
      totals.income += amount;
      totals.balance += amount;
    } else if (t.type === 'expense') {
      totals.expense += amount;
      totals.balance -= amount;
    } else if (t.type === 'refund') {
      totals.expense -= amount;
      totals.balance += amount;
    } else if (t.type === 'saving') {
      totals.saving += amount;
      totals.balance -= amount;
    }
  }
  return totals;
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export interface PreviousPeriod {
  start: string;
  end: string;
  /** Short text shown next to each change, e.g. "vs 1–17 nov". */
  label: string;
}

// The stretch of time to compare the selected period against. For "this month"
// and "this year" it is the same stretch so far (1–17 Nov against 1–17 Dec),
// so a half-finished month is not compared with a full one.
export function previousPeriod(
  timeFilter: TimeFilter,
  startDate: string,
  endDate: string,
  now = new Date(),
): PreviousPeriod | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (timeFilter === 'month') {
    const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const daysInPrev = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    const lastDay = Math.min(today.getDate(), daysInPrev);
    const end = new Date(first.getFullYear(), first.getMonth(), lastDay);
    const month = MONTHS[first.getMonth()];
    const label = lastDay === daysInPrev ? `vs ${month}` : `vs 1–${lastDay} ${month}`;
    return { start: localIsoDate(first), end: localIsoDate(end), label };
  }

  if (timeFilter === 'year') {
    const year = today.getFullYear() - 1;
    const daysInMonth = new Date(year, today.getMonth() + 1, 0).getDate();
    const end = new Date(year, today.getMonth(), Math.min(today.getDate(), daysInMonth));
    return { start: `${year}-01-01`, end: localIsoDate(end), label: `vs ${year} a la misma fecha` };
  }

  if (timeFilter === 'week') {
    // "Últimos 7 días" covers today and the 7 days before it.
    return { start: localIsoDate(addDays(today, -15)), end: localIsoDate(addDays(today, -8)), label: 'vs 7 días anteriores' };
  }

  if (timeFilter === 'custom') {
    const start = parseIsoDate(startDate);
    const end = parseIsoDate(endDate);
    if (!start || !end || start > end) return null;
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
    return {
      start: localIsoDate(addDays(start, -days)),
      end: localIsoDate(addDays(start, -1)),
      label: 'vs período anterior',
    };
  }

  return null;
}

export function inRange(date: string, start: string, end: string): boolean {
  return !!date && date >= start && date <= end;
}

/** Percent change, or null when there is nothing to compare against. */
export function percentChange(current: number, previous: number): number | null {
  if (!previous || !Number.isFinite(previous)) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export interface MonthPoint {
  key: string;
  label: string;
  Ingresos: number;
  Gastos: number;
  Ahorros: number;
}

// The month the series should end on: the selected period's end, or this month.
export function seriesEndMonth(
  timeFilter: TimeFilter,
  endDate: string,
  now = new Date(),
): string {
  if ((timeFilter === 'custom' || timeFilter === 'cycle') && parseIsoDate(endDate)) return endDate.slice(0, 7);
  return localIsoDate(now).slice(0, 7);
}

export function monthlySeries(transactions: Tx[], endMonth: string, months = 6): MonthPoint[] {
  const [year, month] = endMonth.split('-').map(Number);
  const points: MonthPoint[] = [];
  const byKey = new Map<string, Tx[]>();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(year, month - 1 - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.getMonth() === 0 || i === months - 1
      ? `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`
      : MONTHS[d.getMonth()];
    points.push({ key, label, Ingresos: 0, Gastos: 0, Ahorros: 0 });
    byKey.set(key, []);
  }
  for (const t of transactions) {
    const bucket = byKey.get((t.date ?? '').slice(0, 7));
    if (bucket) bucket.push(t);
  }
  for (const p of points) {
    const totals = sumTotals(byKey.get(p.key) ?? []);
    p.Ingresos = totals.income;
    p.Gastos = Math.max(0, totals.expense);
    p.Ahorros = totals.saving;
  }
  return points;
}
