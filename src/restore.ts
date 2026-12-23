// Restaurar una copia de seguridad: solo AGREGA lo que falta. Nunca pisa ni borra lo que ya hay.
// Este archivo solo calcula el plan (qué se agregaría); no escribe nada.
import { cleanLimits, type BudgetLimits } from './budgets';
import { cleanCutoff, NATURAL_CUTOFF, type Cutoff } from './cycles';
import { cleanLists, type CategoryLists } from './categoryChange';
import { cleanGoals, type Goals } from './goals';
import { cleanDismissed } from './recurringSuggestions';
import { calendarMonth } from './recurring';

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const MAX_PER_KIND = 20_000;

export type Kind = 'transactions' | 'recurring' | 'groups' | 'groupExpenses';
export type KindCounts = { inBackup: number; existing: number; toAdd: number; skipped: number };

export type Cats = { expense: string[]; income: string[]; refund: string[]; saving: string[] };

export type RestoreCurrent = {
  transactionIds: Set<string>;
  recurringIds: Set<string>;
  groupIds: Set<string>;
  groupExpenseIds: Set<string>;
  customCategories: Cats;
  budgets: BudgetLimits;
  goals?: Goals;
  hiddenCategories?: CategoryLists;
  cutoff: Cutoff;
  dismissed: string[];
};

export type RestoreWrite = { path: string; data: Record<string, unknown> }; // path dentro de users/{uid}/

export type RestorePlan = {
  counts: Record<Kind, KindCounts>;
  writes: RestoreWrite[]; // documentos nuevos
  categories: { next: Cats; added: number } | null;
  budgets: BudgetLimits | null;
  goals: Goals | null;
  hidden: CategoryLists | null;
  cutoff: Cutoff | null;
  dismissed: { next: string[]; added: number } | null;
  /** Grupos compartidos que trae la copia: se informan, no se restauran. */
  sharedGroups: number;
  /** Hay algo para agregar. */
  hasChanges: boolean;
};

export type RestoreResult = { ok: true; plan: RestorePlan } | { ok: false; error: string };

const TYPES = ['expense', 'income', 'refund', 'saving'];
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12 ? v : null);

function validDay(value: unknown): string | null {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? value : null;
}

function isoStamp(value: unknown): string | undefined {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : undefined;
}

function cleanTransaction(raw: unknown, uid: string): { id: string; data: Record<string, unknown> } | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !SAFE_ID.test(raw.id)) return null;
  const amount = num(raw.amount);
  const category = str(raw.category, 100)?.trim();
  const date = validDay(raw.date);
  if (amount === null || !category || !date || !TYPES.includes(String(raw.type))) return null;
  const createdAt = isoStamp(raw.createdAt);
  const usd = raw.type === 'saving' ? num(raw.usd) : null;
  return {
    id: raw.id,
    data: { userId: uid, type: raw.type, amount, category, description: str(raw.description, 500) ?? '', date, ...(usd ? { usd } : {}), ...(createdAt ? { createdAt } : {}) },
  };
}

function cleanRule(raw: unknown, uid: string, thisMonth: string): { id: string; data: Record<string, unknown> } | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !SAFE_ID.test(raw.id)) return null;
  const amount = num(raw.amount);
  const category = str(raw.category, 100)?.trim();
  const day = Math.trunc(Number(raw.dayOfMonth));
  if (amount === null || !category || !TYPES.includes(String(raw.type)) || !(day >= 1 && day <= 31)) return null;
  const last = typeof raw.lastProcessedMonth === 'string' && MONTH.test(raw.lastProcessedMonth) ? raw.lastProcessedMonth : thisMonth;
  const createdAt = isoStamp(raw.createdAt);
  const total = Math.trunc(Number(raw.totalCount));
  const generated = Math.trunc(Number(raw.generatedCount));
  return {
    id: raw.id,
    data: {
      userId: uid,
      type: raw.type,
      amount,
      category,
      description: str(raw.description, 500) ?? '',
      dayOfMonth: day,
      // Un fijo restaurado sigue desde este mes: no se cargan meses atrasados por sorpresa.
      lastProcessedMonth: last > thisMonth ? last : thisMonth,
      ...(raw.active === false ? { active: false } : { active: true }),
      ...(typeof raw.endedAt === 'string' && isoStamp(raw.endedAt) ? { endedAt: raw.endedAt } : {}),
      ...(total >= 1 && total <= 600 ? { totalCount: total } : {}),
      ...(generated >= 0 && generated <= 600 ? { generatedCount: generated } : {}),
      ...(createdAt ? { createdAt } : {}),
    },
  };
}

function cleanGroup(raw: unknown, uid: string): { id: string; data: Record<string, unknown> } | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !SAFE_ID.test(raw.id) || !Array.isArray(raw.members)) return null;
  const name = str(raw.name, 80)?.trim();
  if (!name) return null;
  const members: { id: string; name: string }[] = [];
  for (const m of raw.members) {
    if (!isObj(m)) continue;
    const id = str(m.id, 128);
    const mname = str(m.name, 40)?.trim();
    if (id && SAFE_ID.test(id) && mname) members.push({ id, name: mname });
  }
  if (members.length === 0) return null;
  const createdAt = isoStamp(raw.createdAt);
  return { id: raw.id, data: { userId: uid, name, members, ...(createdAt ? { createdAt } : {}) } };
}

function cleanGroupExpense(raw: unknown, uid: string): { id: string; groupId: string; data: Record<string, unknown> } | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !SAFE_ID.test(raw.id)) return null;
  const groupId = str(raw.groupId, 128);
  const amount = num(raw.amount);
  const date = validDay(raw.date);
  const paidBy = str(raw.paidBy, 128);
  if (!groupId || !SAFE_ID.test(groupId) || amount === null || !(amount > 0) || !date || !paidBy) return null;
  if (!Array.isArray(raw.splitAmong) || raw.splitAmong.length === 0 || !raw.splitAmong.every((x) => typeof x === 'string')) return null;
  const createdAt = isoStamp(raw.createdAt);
  return {
    id: raw.id,
    groupId,
    data: {
      userId: uid,
      groupId,
      kind: raw.kind === 'payment' ? 'payment' : 'expense',
      description: str(raw.description, 200) ?? '',
      amount,
      paidBy,
      splitAmong: (raw.splitAmong as string[]).slice(0, 100),
      date,
      ...(createdAt ? { createdAt } : {}),
    },
  };
}

function cleanCategoryList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 200);
}

export function parseBackupText(text: string): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: 'El archivo es demasiado grande para ser una copia de esta app.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El archivo no se puede leer: no es una copia de seguridad válida.' };
  }
  if (!isObj(parsed) || parsed.app !== 'control-de-finanzas') {
    return { ok: false, error: 'Este archivo no es una copia de seguridad de Control de Finanzas.' };
  }
  if (typeof parsed.version === 'number' && parsed.version > 1) {
    return { ok: false, error: 'La copia es de una versión más nueva de la app. Actualizá la app e intentá de nuevo.' };
  }
  return { ok: true, data: parsed };
}

function arrayOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function planRestore(data: Record<string, unknown>, current: RestoreCurrent, uid: string, now: Date = new Date()): RestoreResult {
  const lists = {
    transactions: arrayOf(data.transactions),
    recurring: arrayOf(data.recurring),
    groups: arrayOf(data.groups),
    groupExpenses: arrayOf(data.groupExpenses),
  };
  for (const list of Object.values(lists)) {
    if (list.length > MAX_PER_KIND) return { ok: false, error: 'La copia tiene demasiados datos para restaurarla de una vez.' };
  }

  const thisMonth = calendarMonth(now);
  const writes: RestoreWrite[] = [];
  const counts: Record<Kind, KindCounts> = {
    transactions: { inBackup: lists.transactions.length, existing: 0, toAdd: 0, skipped: 0 },
    recurring: { inBackup: lists.recurring.length, existing: 0, toAdd: 0, skipped: 0 },
    groups: { inBackup: lists.groups.length, existing: 0, toAdd: 0, skipped: 0 },
    groupExpenses: { inBackup: lists.groupExpenses.length, existing: 0, toAdd: 0, skipped: 0 },
  };

  const seen = new Set<string>();
  const take = (kind: Kind, folder: string, existing: Set<string>, item: { id: string; data: Record<string, unknown> } | null) => {
    if (!item) {
      counts[kind].skipped += 1;
      return;
    }
    const key = `${folder}/${item.id}`;
    if (existing.has(item.id)) {
      counts[kind].existing += 1;
      return;
    }
    if (seen.has(key)) {
      counts[kind].skipped += 1; // repetido dentro del mismo archivo
      return;
    }
    seen.add(key);
    counts[kind].toAdd += 1;
    writes.push({ path: key, data: item.data });
  };

  for (const raw of lists.transactions) take('transactions', 'transactions', current.transactionIds, cleanTransaction(raw, uid));
  for (const raw of lists.recurring) take('recurring', 'recurringTransactions', current.recurringIds, cleanRule(raw, uid, thisMonth));

  const groupIdsAvailable = new Set(current.groupIds);
  for (const raw of lists.groups) {
    const group = cleanGroup(raw, uid);
    if (group) groupIdsAvailable.add(group.id);
    take('groups', 'groups', current.groupIds, group);
  }
  for (const raw of lists.groupExpenses) {
    const expense = cleanGroupExpense(raw, uid);
    // Un gasto suelto, sin su grupo, no se puede ver: se descarta.
    take('groupExpenses', 'groupExpenses', current.groupExpenseIds, expense && groupIdsAvailable.has(expense.groupId) ? expense : null);
  }

  // Categorías propias: se suman a las que ya hay.
  let categories: RestorePlan['categories'] = null;
  if (isObj(data.customCategories)) {
    const next: Cats = {
      expense: [...current.customCategories.expense],
      income: [...current.customCategories.income],
      refund: [...current.customCategories.refund],
      saving: [...current.customCategories.saving],
    };
    let added = 0;
    for (const type of TYPES as (keyof Cats)[]) {
      for (const name of cleanCategoryList(data.customCategories[type])) {
        if (!next[type].some((x) => x.toLowerCase() === name.toLowerCase())) {
          next[type].push(name);
          added += 1;
        }
      }
    }
    if (added > 0) categories = { next, added };
  }

  // Presupuestos y corte de mes: solo si todavía no hay ninguno guardado.
  const backupBudgets = cleanLimits(data.budgets);
  const budgets = Object.keys(current.budgets).length === 0 && Object.keys(backupBudgets).length > 0 ? backupBudgets : null;
  const backupGoals = cleanGoals(data.goals);
  const goals = !current.goals?.items.length && backupGoals.items.length > 0 ? backupGoals : null;
  const someHidden = (lists?: CategoryLists) => !!lists && Object.values(lists).some((list) => list.length > 0);
  const backupHidden = cleanLists(data.hiddenCategories);
  const hidden = !someHidden(current.hiddenCategories) && someHidden(backupHidden) ? backupHidden : null;
  const backupCutoff = cleanCutoff(data.periodCutoff);
  const cutoff = current.cutoff.kind === NATURAL_CUTOFF.kind && backupCutoff.kind !== 'natural' ? backupCutoff : null;

  const backupDismissed = cleanDismissed(data.dismissedSuggestions);
  const newDismissed = backupDismissed.filter((key) => !current.dismissed.includes(key));
  const dismissed = newDismissed.length > 0 ? { next: [...current.dismissed, ...newDismissed], added: newDismissed.length } : null;

  const hasChanges = writes.length > 0 || !!categories || !!budgets || !!goals || !!hidden || !!cutoff || !!dismissed;
  return { ok: true, plan: { counts, writes, categories, budgets, goals, hidden, cutoff, dismissed, sharedGroups: arrayOf(data.sharedGroups).length, hasChanges } };
}
