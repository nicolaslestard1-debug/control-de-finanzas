// Metas de ahorro (opcionales, apagadas hasta que la persona las activa).
// Un solo documento: users/{uid}/settings/goals = { enabled, items }. No modifica ningún movimiento.
import type { Transaction } from './categories';
import { savedTotals } from './savings';

export type Goal = {
  id: string;
  name: string;
  target: number;
  currency: 'ARS' | 'USD';
  category: string; // '' = todo lo ahorrado en esa moneda
};
export type Goals = { enabled: boolean; items: Goal[] };
export type GoalProgress = Goal & { saved: number; share: number; left: number };

export const NO_GOALS: Goals = { enabled: false, items: [] };
export const MAX_GOALS = 20;

export function cleanGoals(raw: unknown): Goals {
  if (!raw || typeof raw !== 'object') return NO_GOALS;
  const data = raw as { enabled?: unknown; items?: unknown };
  const items: Goal[] = [];
  const seen = new Set<string>();
  for (const value of Array.isArray(data.items) ? data.items : []) {
    if (!value || typeof value !== 'object') continue;
    const goal = value as Record<string, unknown>;
    const id = typeof goal.id === 'string' ? goal.id.slice(0, 64) : '';
    const name = typeof goal.name === 'string' ? goal.name.trim().slice(0, 60) : '';
    const target = Math.round(Number(goal.target) * 100) / 100;
    if (!id || seen.has(id) || !name || !(target > 0) || !Number.isFinite(target)) continue;
    seen.add(id);
    items.push({
      id,
      name,
      target,
      currency: goal.currency === 'USD' ? 'USD' : 'ARS',
      category: typeof goal.category === 'string' ? goal.category.trim().slice(0, 100) : '',
    });
    if (items.length === MAX_GOALS) break;
  }
  return { enabled: data.enabled === true, items };
}

export function goalProgress(goals: Goal[], transactions: Transaction[]): GoalProgress[] {
  return goals.map((goal) => {
    const rows = goal.category ? transactions.filter((t) => t.category === goal.category) : transactions;
    const totals = savedTotals(rows);
    const saved = goal.currency === 'USD' ? totals.usd : totals.pesos;
    return { ...goal, saved, share: Math.min(1, Math.max(0, saved / goal.target)), left: Math.max(0, goal.target - saved) };
  });
}

// Las categorías donde hay ahorros cargados. Los ajustes no son un destino de ahorro.
export function savingCategories(transactions: Transaction[]): string[] {
  const names = new Set(transactions.filter((t) => t.type === 'saving' && t.category !== 'Ajuste').map((t) => t.category));
  return [...names].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}
