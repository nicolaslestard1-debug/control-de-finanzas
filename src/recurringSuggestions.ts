// Spots expenses that are paid every month but are not set up as Fijos yet. Read-only.
import { addMonths, calendarMonth, dayFromIsoDate, monthFromIsoDate, type RecurringRule } from './recurring';

export type SuggestionRow = {
  id: string;
  type: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  recurringId?: string;
};

export type RecurringSuggestion = {
  key: string;
  description: string;
  category: string;
  amount: number;
  dayOfMonth: number;
  months: number;
  lastDate: string;
};

// How far back we look, and how many of those months it has to show up in.
const WINDOW_MONTHS = 5;
const MIN_MONTHS = 3;
// Prices move (inflation), but the same bill should not double from one month to the next.
const MAX_AMOUNT_RATIO = 2;

// Same text for "Netflix", "netflix " and "Netflix (Automático)"; numbers and installment tags are dropped.
export function suggestionKey(description: string): string {
  return description
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(automatico\)/g, ' ')
    .replace(/cuota\s*\d+\s*\/\s*\d+/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const IGNORED_KEYS = new Set(['', 'sin descripcion']);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function coveredByRule(key: string, ruleKeys: string[]): boolean {
  return ruleKeys.some((ruleKey) => ruleKey === key || (ruleKey.length >= 4 && key.length >= 4 && (key.includes(ruleKey) || ruleKey.includes(key))));
}

export function recurringSuggestions(
  transactions: SuggestionRow[],
  rules: Pick<RecurringRule, 'description'>[],
  dismissed: string[],
  now: Date = new Date(),
): RecurringSuggestion[] {
  const current = calendarMonth(now);
  const first = addMonths(current, -(WINDOW_MONTHS - 1));
  const ruleKeys = rules.map((rule) => suggestionKey(rule.description || '')).filter((key) => !IGNORED_KEYS.has(key));
  const skip = new Set(dismissed);

  const groups = new Map<string, SuggestionRow[]>();
  for (const t of transactions) {
    if (t.type !== 'expense' || t.recurringId || t.id.startsWith('recur_')) continue;
    if (!(Number(t.amount) > 0)) continue;
    const month = monthFromIsoDate(t.date);
    if (month < first || month > current) continue;
    const key = suggestionKey(t.description || '');
    if (IGNORED_KEYS.has(key) || skip.has(key)) continue;
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }

  const suggestions: RecurringSuggestion[] = [];
  for (const [key, rows] of groups) {
    if (coveredByRule(key, ruleKeys)) continue;
    const months = new Set(rows.map((t) => monthFromIsoDate(t.date)));
    if (months.size < MIN_MONTHS) continue;
    // Still being paid: seen this month or last month.
    if (!months.has(current) && !months.has(addMonths(current, -1))) continue;
    // Bought several times a month (super, café) is a habit, not a fixed bill.
    if (rows.length > months.size * 1.5) continue;
    const amounts = rows.map((t) => Number(t.amount));
    if (Math.max(...amounts) > Math.min(...amounts) * MAX_AMOUNT_RATIO) continue;

    const latest = [...rows].sort((a, b) => b.date.localeCompare(a.date))[0];
    suggestions.push({
      key,
      description: latest.description.replace(/\s*\(Automático\)\s*$/, '').trim(),
      category: latest.category,
      amount: Number(latest.amount),
      dayOfMonth: Math.round(median(rows.map((t) => dayFromIsoDate(t.date)))),
      months: months.size,
      lastDate: latest.date,
    });
  }
  return suggestions.sort((a, b) => b.amount - a.amount || a.description.localeCompare(b.description, 'es'));
}

export function cleanDismissed(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((value): value is string => typeof value === 'string' && value.trim() !== ''))];
}
