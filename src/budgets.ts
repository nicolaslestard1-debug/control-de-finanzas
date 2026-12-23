// Monthly spending limits per (grouped) expense category.
// Stored as one document: users/{uid}/settings/budgets = { limits: { [category]: amount } }.
import { getGroupedCategory, type Transaction } from './categories';
import { localIsoDate } from './dates';

export type BudgetLimits = Record<string, number>;
export type BudgetLevel = 'ok' | 'warning' | 'over';

export type BudgetProgress = {
  name: string;
  limit: number;
  spent: number;
  share: number; // 0..n, 1 = exactly the limit
  level: BudgetLevel;
};

export const WARNING_SHARE = 0.8;

// Only positive, finite numbers count as a limit; anything else is dropped.
export function cleanLimits(raw: unknown): BudgetLimits {
  if (!raw || typeof raw !== 'object') return {};
  const out: BudgetLimits = {};
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    const amount = typeof value === 'string' ? Number(value) : value;
    if (name.trim() && typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
      out[name] = Math.round(amount * 100) / 100;
    }
  }
  // El grupo "Social" ahora se llama "Salidas": un límite guardado antes sigue valiendo.
  if ('Social' in out) {
    out.Salidas ??= out.Social;
    delete out.Social;
  }
  return out;
}

export function budgetLevel(spent: number, limit: number): BudgetLevel {
  if (spent > limit) return 'over';
  if (spent >= limit * WARNING_SHARE) return 'warning';
  return 'ok';
}

// "YYYY-MM" of the given day, in local time.
export function monthKey(date: Date = new Date()): string {
  return localIsoDate(date).slice(0, 7);
}

// Net spending per grouped category in one month: expenses minus refunds, like Análisis.
type SpendingRow = Pick<Transaction, 'type' | 'category' | 'description' | 'amount' | 'date'>;

export function monthlySpending(transactions: SpendingRow[], month: string): Record<string, number> {
  return spendingWhere(transactions, (date) => date.startsWith(month));
}

// Same net spending, but between two days (both included, "YYYY-MM-DD"): for a month that starts on payday.
export function rangeSpending(transactions: SpendingRow[], start: string, end: string): Record<string, number> {
  return spendingWhere(transactions, (date) => date >= start && date <= end);
}

function spendingWhere(transactions: SpendingRow[], inRange: (date: string) => boolean): Record<string, number> {
  const spent: Record<string, number> = {};
  for (const t of transactions) {
    if ((t.type !== 'expense' && t.type !== 'refund') || !t.date || !inRange(t.date)) continue;
    const amount = Number(t.amount) || 0;
    const name = getGroupedCategory(t.category, t.type, t.description);
    spent[name] = (spent[name] ?? 0) + (t.type === 'refund' ? -amount : amount);
  }
  return spent;
}

export function budgetProgress(limits: BudgetLimits, spending: Record<string, number>): BudgetProgress[] {
  return Object.entries(limits)
    .map(([name, limit]) => {
      const spent = Math.max(0, spending[name] ?? 0);
      return { name, limit, spent, share: spent / limit, level: budgetLevel(spent, limit) };
    })
    .sort((a, b) => b.share - a.share || a.name.localeCompare(b.name, 'es'));
}

// Category names offered in the editor: the grouped expense categories plus any already budgeted.
export function budgetCategoryOptions(expenseCategories: string[], limits: BudgetLimits): string[] {
  const names = new Set(expenseCategories.map((c) => getGroupedCategory(c, 'expense')));
  Object.keys(limits).forEach((name) => names.add(name));
  return [...names].sort((a, b) => {
    if (a === 'Otros' || b === 'Otros') return a === 'Otros' ? (b === 'Otros' ? 0 : 1) : -1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  });
}

export function daysLeftInMonth(date: Date = new Date()): number {
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return last - date.getDate();
}

// Days from `date` until the last day of the period `end` ("YYYY-MM-DD"); 0 on the last day, never negative.
export function daysLeftUntil(end: string, date: Date = new Date()): number {
  const [y, m, d] = end.split('-').map(Number);
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(0, Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86_400_000));
}
