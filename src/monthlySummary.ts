// A month's summary to share (WhatsApp, etc.). Pure functions: nothing is saved or sent.
import { sumTotals, type PeriodTotals } from './analysisStats';
import { budgetProgress, monthlySpending, type BudgetLimits } from './budgets';
import type { Transaction } from './categories';
import { addMonths, calendarMonth } from './recurring';

type Tx = Pick<Transaction, 'type' | 'amount' | 'date' | 'category' | 'description'>;

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export interface MonthSummary {
  month: string; // YYYY-MM
  title: string; // "diciembre 2026"
  /** Only for the month in progress: "al 17 de diciembre". */
  partialNote: string | null;
  totals: PeriodTotals;
  /** Change in expenses against the month before (same days if the month is in progress). */
  expenseChange: number | null;
  compareLabel: string;
  /** Savings as a share of income, 0–100. */
  savingRate: number | null;
  topExpenses: { name: string; value: number }[];
  budgets: { total: number; over: string[] } | null;
  movements: number;
}

function monthParts(month: string) {
  const [year, number] = month.split('-').map(Number);
  return { year, index: number - 1 };
}

export function monthTitle(month: string): string {
  const { year, index } = monthParts(month);
  return `${MONTH_NAMES[index]} ${year}`;
}

export function buildMonthSummary(
  transactions: Tx[],
  month: string,
  limits: BudgetLimits = {},
  now: Date = new Date(),
): MonthSummary {
  const current = calendarMonth(now);
  const inProgress = month === current;
  const { index } = monthParts(month);
  const previous = addMonths(month, -1);
  const prevName = MONTH_NAMES[monthParts(previous).index];

  // A month in progress is compared with the same days of the month before.
  const day = now.getDate();
  const prevDays = new Date(monthParts(previous).year, monthParts(previous).index + 1, 0).getDate();
  const cutDay = inProgress ? Math.min(day, prevDays) : prevDays;
  const cut = `${previous}-${String(cutDay).padStart(2, '0')}`;

  const rows = transactions.filter((t) => t.date?.startsWith(month));
  const prevRows = transactions.filter((t) => t.date?.startsWith(previous) && t.date <= cut);

  const totals = sumTotals(rows);
  const prevTotals = sumTotals(prevRows);
  const expenseChange = prevRows.length > 0 && prevTotals.expense > 0
    ? ((totals.expense - prevTotals.expense) / prevTotals.expense) * 100
    : null;

  const spending = monthlySpending(rows, month);
  const topExpenses = Object.entries(spending)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);

  const progress = budgetProgress(limits, spending);

  return {
    month,
    title: monthTitle(month),
    partialNote: inProgress ? `al ${day} de ${MONTH_NAMES[index]}` : null,
    totals,
    expenseChange,
    compareLabel: inProgress && cutDay < prevDays ? `vs 1–${cutDay} de ${prevName}` : `vs ${prevName}`,
    savingRate: totals.income > 0 ? (totals.saving / totals.income) * 100 : null,
    topExpenses,
    budgets: progress.length > 0 ? { total: progress.length, over: progress.filter((p) => p.level === 'over').map((p) => p.name) } : null,
    movements: rows.length,
  };
}

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
export const formatPesos = (value: number) => pesos.format(Math.round(value)).replace(/\u00a0/g, ' ');

export function formatChange(change: number): string {
  const rounded = Math.round(change);
  if (rounded === 0) return 'igual';
  return `${rounded > 0 ? '+' : '−'}${Math.min(Math.abs(rounded), 999)}%`;
}

export function budgetLine(budgets: NonNullable<MonthSummary['budgets']>): string {
  const { total, over } = budgets;
  if (over.length === 0) return total === 1 ? 'Presupuesto: dentro del límite' : `Presupuestos: los ${total} dentro del límite`;
  return `Presupuestos: ${over.length} de ${total} pasado${over.length === 1 ? '' : 's'} (${over.join(', ')})`;
}

// Plain text that reads well in WhatsApp.
export function summaryText(s: MonthSummary): string {
  const lines = [`📊 Mis finanzas · ${s.title}${s.partialNote ? ` (${s.partialNote})` : ''}`, ''];
  lines.push(`💰 Ingresos: ${formatPesos(s.totals.income)}`);
  lines.push(`💸 Gastos: ${formatPesos(s.totals.expense)}${s.expenseChange !== null ? ` (${formatChange(s.expenseChange)} ${s.compareLabel})` : ''}`);
  lines.push(`🐷 Ahorros: ${formatPesos(s.totals.saving)}${s.savingRate !== null ? ` (${Math.round(s.savingRate)}% de lo que entró)` : ''}`);
  lines.push(`${s.totals.balance < 0 ? '⚠️' : '✅'} Disponible: ${formatPesos(s.totals.balance)}`);
  if (s.topExpenses.length > 0) {
    lines.push('', 'En qué se fue la plata:');
    s.topExpenses.forEach((item, i) => lines.push(`${i + 1}. ${item.name}: ${formatPesos(item.value)}`));
  }
  if (s.budgets) lines.push('', budgetLine(s.budgets));
  return lines.join('\n');
}
