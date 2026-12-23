// Renombrar o juntar categorías: arma la lista de cambios y sabe volver atrás. Funciones puras, no guardan nada.
// Cambia la categoría de los movimientos y Fijos de ese tipo, y acompaña con presupuestos, metas y la lista propia.
import type { BudgetLimits } from './budgets';
import { DEFAULT_CATEGORIES, getGroupedCategory, sameName, type Transaction, type TransactionType } from './categories';
import type { Goals } from './goals';
import type { RecurringRule } from './recurring';

export type CategoryLists = Record<TransactionType, string[]>;

export type CategoryState = {
  transactions: Pick<Transaction, 'id' | 'type' | 'category' | 'description'>[];
  recurring: Pick<RecurringRule, 'id' | 'type' | 'category'>[];
  custom: CategoryLists;
  hidden: CategoryLists;
  budgets: BudgetLimits;
  goals: Goals;
};

// Dentro de users/{uid}/. Los "update" tocan solo esos campos; los "set" son documentos de ajustes completos.
export type CategoryWrite = { path: string; data: Record<string, unknown>; mode: 'set' | 'update' };

export type CategoryChange = {
  type: TransactionType;
  from: string;
  to: string;
  transactionIds: string[];
  ruleIds: string[];
  goalIds: string[];
  wasCustom: boolean; // estaba en la lista propia
  addsTo: boolean; // el nombre nuevo se suma a la lista propia
  hidFrom: boolean;
  hidTo: boolean;
  budget: { from: string; to: string; fromLimit: number; toLimit: number | null } | null;
};

export const NO_LISTS: CategoryLists = { expense: [], income: [], refund: [], saving: [] };

export function cleanLists(raw: unknown): CategoryLists {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (value: unknown) =>
    [...new Set((Array.isArray(value) ? value : []).filter((name): name is string => typeof name === 'string' && !!name.trim()))].slice(0, 200);
  return { expense: list(data.expense), income: list(data.income), refund: list(data.refund), saving: list(data.saving) };
}

export function planCategoryChange(state: CategoryState, type: TransactionType, from: string, to: string): CategoryChange {
  const basics = DEFAULT_CATEGORIES[type];
  const isBasic = basics.includes(from);
  const mine = (row: { type: string; category: string }) => row.type === type && row.category === from;

  // El límite del presupuesto acompaña solo si nada más sigue sumando en ese grupo.
  let budget: CategoryChange['budget'] = null;
  if (type === 'expense' && !isBasic) {
    const group = getGroupedCategory(from, type);
    const target = getGroupedCategory(to, type);
    const limit = state.budgets[group];
    const others = state.transactions.some((t) => t.type === type && t.category !== from && getGroupedCategory(t.category, type, t.description) === group);
    if (limit && group !== target && !basics.includes(group) && !others) {
      budget = { from: group, to: target, fromLimit: limit, toLimit: state.budgets[target] ?? null };
    }
  }

  return {
    type,
    from,
    to,
    transactionIds: state.transactions.filter(mine).map((t) => t.id),
    ruleIds: state.recurring.filter(mine).map((rule) => rule.id),
    goalIds: type === 'saving' ? state.goals.items.filter((goal) => goal.category === from).map((goal) => goal.id) : [],
    wasCustom: state.custom[type].includes(from),
    addsTo: !basics.includes(to) && !state.custom[type].includes(to),
    hidFrom: state.hidden[type].includes(from) && !isBasic,
    hidTo: state.hidden[type].includes(to),
    budget,
  };
}

const without = (list: string[], name: string) => list.filter((item) => item !== name);
const withName = (list: string[], name: string) => (list.includes(name) ? list : [...list, name]);

function settingWrites(state: CategoryState, next: Pick<CategoryState, 'custom' | 'hidden' | 'budgets' | 'goals'>): CategoryWrite[] {
  const writes: CategoryWrite[] = [];
  const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  if (changed(state.custom, next.custom)) writes.push({ path: 'customCategories/categories', data: { ...next.custom }, mode: 'set' });
  if (changed(state.hidden, next.hidden)) writes.push({ path: 'settings/categories', data: { hidden: next.hidden }, mode: 'set' });
  if (changed(state.budgets, next.budgets)) writes.push({ path: 'settings/budgets', data: { limits: next.budgets }, mode: 'set' });
  if (changed(state.goals, next.goals)) writes.push({ path: 'settings/goals', data: { ...next.goals }, mode: 'set' });
  return writes;
}

const rowWrites = (transactionIds: string[], ruleIds: string[], category: string): CategoryWrite[] => [
  ...transactionIds.map((id) => ({ path: `transactions/${id}`, data: { category }, mode: 'update' as const })),
  ...ruleIds.map((id) => ({ path: `recurringTransactions/${id}`, data: { category }, mode: 'update' as const })),
];

export function changeWrites(state: CategoryState, change: CategoryChange): CategoryWrite[] {
  const { type, from, to, budget } = change;
  const custom = { ...state.custom, [type]: without(state.custom[type], from) };
  if (change.addsTo) custom[type] = withName(custom[type], to);
  const hidden = { ...state.hidden, [type]: without(state.hidden[type], to) };
  if (change.hidFrom) hidden[type] = without(hidden[type], from);
  const budgets = { ...state.budgets };
  if (budget) {
    delete budgets[budget.from];
    budgets[budget.to] = budget.fromLimit + (budget.toLimit ?? 0);
  }
  const goals = { ...state.goals, items: state.goals.items.map((goal) => (change.goalIds.includes(goal.id) ? { ...goal, category: to } : goal)) };
  return [...rowWrites(change.transactionIds, change.ruleIds, to), ...settingWrites(state, { custom, hidden, budgets, goals })];
}

// Vuelve atrás sobre lo que hay ahora: solo toca lo que ese cambio movió y que nadie modificó después.
export function undoWrites(state: CategoryState, change: CategoryChange): CategoryWrite[] {
  const { type, from, to, budget } = change;
  const stillThere = (rows: { id: string; type: string; category: string }[], ids: string[]) => {
    const set = new Set(ids);
    return rows.filter((row) => set.has(row.id) && row.type === type && row.category === to).map((row) => row.id);
  };
  const custom = { ...state.custom };
  if (change.addsTo) custom[type] = without(custom[type], to);
  if (change.wasCustom) custom[type] = withName(custom[type], from);
  const hidden = { ...state.hidden };
  if (change.hidTo) hidden[type] = withName(hidden[type], to);
  if (change.hidFrom) hidden[type] = withName(hidden[type], from);
  const budgets = { ...state.budgets };
  if (budget && budgets[budget.to] === budget.fromLimit + (budget.toLimit ?? 0)) {
    budgets[budget.from] = budget.fromLimit;
    if (budget.toLimit === null) delete budgets[budget.to];
    else budgets[budget.to] = budget.toLimit;
  }
  const goals = {
    ...state.goals,
    items: state.goals.items.map((goal) => (change.goalIds.includes(goal.id) && goal.category === to ? { ...goal, category: from } : goal)),
  };
  return [
    ...rowWrites(stillThere(state.transactions, change.transactionIds), stillThere(state.recurring, change.ruleIds), from),
    ...settingWrites(state, { custom, hidden, budgets, goals }),
  ];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// "9 movimientos, 1 Fijo y tu presupuesto"
export function describeChange(change: CategoryChange): string {
  const parts = [
    change.transactionIds.length > 0 && plural(change.transactionIds.length, 'movimiento', 'movimientos'),
    change.ruleIds.length > 0 && plural(change.ruleIds.length, 'Fijo', 'Fijos'),
    change.goalIds.length > 0 && plural(change.goalIds.length, 'meta', 'metas'),
    change.budget && 'su presupuesto',
  ].filter((part): part is string => !!part);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0] ?? 'ningún movimiento';
}

export type CategoryRow = { name: string; basic: boolean; hidden: boolean; count: number; rules: number; goals: number };

// Todas las categorías de un tipo, para la pantalla "Mis categorías".
export function categoryRows(state: CategoryState, type: TransactionType): CategoryRow[] {
  const basics = DEFAULT_CATEGORIES[type];
  const count = new Map<string, number>();
  const rules = new Map<string, number>();
  for (const t of state.transactions) if (t.type === type) count.set(t.category, (count.get(t.category) ?? 0) + 1);
  for (const r of state.recurring) if (r.type === type) rules.set(r.category, (rules.get(r.category) ?? 0) + 1);
  const names = [...new Set([...basics, ...state.custom[type], ...count.keys(), ...rules.keys()])].filter((name) => name && name !== 'Ajuste');
  return names
    .map((name) => ({
      name,
      basic: basics.includes(name),
      hidden: name !== 'Otros' && state.hidden[type].includes(name),
      count: count.get(name) ?? 0,
      rules: rules.get(name) ?? 0,
      goals: type === 'saving' ? state.goals.items.filter((goal) => goal.category === name).length : 0,
    }))
    .sort((a, b) => Number(a.name === 'Otros') - Number(b.name === 'Otros') || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
}

export const MAX_NAME = 40;

// Valida un nombre escrito a mano. Si ya hay una igual (sin importar mayúsculas ni tildes), devuelve esa.
export function checkName(rows: CategoryRow[], raw: string): { name: string; existing: string | null } | { error: string } {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) return { error: 'Escribí un nombre.' };
  if (name.length > MAX_NAME) return { error: `El nombre puede tener hasta ${MAX_NAME} letras.` };
  if (sameName(name, 'Ajuste')) return { error: '«Ajuste» lo usa la app para los ajustes de totales. Elegí otro nombre.' };
  return { name, existing: rows.find((row) => sameName(row.name, name))?.name ?? null };
}

