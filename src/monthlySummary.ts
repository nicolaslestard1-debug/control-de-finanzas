// A month's summary to share (WhatsApp, etc.). Pure functions: nothing is saved or sent.
import { sumTotals, type PeriodTotals } from './analysisStats';
import { budgetProgress, rangeSpending, type BudgetLimits } from './budgets';
import type { Transaction } from './categories';
import { NATURAL_CUTOFF, currentCycleKey, cycleRange, rangeCaption, shiftKey, type Cutoff } from './cycles';
import { localIsoDate } from './dates';

type Tx = Pick<Transaction, 'type' | 'amount' | 'date' | 'category' | 'description'>;

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export interface MonthSummary {
  month: string; // YYYY-MM (con corte propio, el mes en que termina el ciclo)
  title: string; // "diciembre 2026"
  /** Only for the month in progress: "al 17 de diciembre". */
  partialNote: string | null;
  /** Solo con corte propio: los días que abarca el ciclo, "30 nov – 29 dic". */
  rangeNote: string | null;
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

const addDays = (iso: string, days: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return localIsoDate(new Date(y, m - 1, d + days));
};
const daysBetween = (from: string, to: string) => {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((new Date(ty, tm - 1, td).getTime() - new Date(fy, fm - 1, fd).getTime()) / 86_400_000);
};

export function buildMonthSummary(
  transactions: Tx[],
  month: string,
  limits: BudgetLimits = {},
  now: Date = new Date(),
  cutoff: Cutoff = NATURAL_CUTOFF,
): MonthSummary {
  const custom = cutoff.kind !== 'natural';
  const inProgress = month === currentCycleKey(cutoff, now);
  const previous = shiftKey(month, -1);
  const prevName = MONTH_NAMES[monthParts(previous).index];
  const range = cycleRange(month, cutoff);
  const prevRange = cycleRange(previous, cutoff);

  // A cycle in progress is compared with the same number of days of the one before.
  const today = localIsoDate(now);
  const elapsed = daysBetween(range.start, today) + 1;
  const prevCut = inProgress && addDays(prevRange.start, elapsed - 1) < prevRange.end ? addDays(prevRange.start, elapsed - 1) : prevRange.end;
  const partialPrev = prevCut < prevRange.end;

  const rows = transactions.filter((t) => t.date && t.date >= range.start && t.date <= range.end);
  const prevRows = transactions.filter((t) => t.date && t.date >= prevRange.start && t.date <= prevCut);

  const totals = sumTotals(rows);
  const prevTotals = sumTotals(prevRows);
  const expenseChange = prevRows.length > 0 && prevTotals.expense > 0
    ? ((totals.expense - prevTotals.expense) / prevTotals.expense) * 100
    : null;

  const spending = rangeSpending(rows, range.start, range.end);
  const topExpenses = Object.entries(spending)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);

  const progress = budgetProgress(limits, spending);

  return {
    month,
    title: monthTitle(month),
    partialNote: inProgress ? `al ${now.getDate()} de ${MONTH_NAMES[now.getMonth()]}` : null,
    rangeNote: custom ? rangeCaption(range.start, range.end) : null,
    totals,
    expenseChange,
    compareLabel: !partialPrev ? `vs ${prevName}` : custom ? `vs ${rangeCaption(prevRange.start, prevCut)}` : `vs 1–${Number(prevCut.slice(8))} de ${prevName}`,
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
  const lines = [`📊 Mis finanzas · ${s.title}${s.rangeNote ? ` (${s.rangeNote})` : ''}${s.partialNote ? ` (${s.partialNote})` : ''}`, ''];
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
