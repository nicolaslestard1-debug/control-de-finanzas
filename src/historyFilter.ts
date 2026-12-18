// Category filter for the Historial list. Categories are grouped the same way
// as the Análisis charts (e.g. "Uber" and "Nafta" count as "Transporte"), so
// tapping a bar there shows exactly the movements behind it.
import { getGroupedCategory, type Transaction, type TransactionType } from './categories';

export type CategoryFilter = { name: string; types: TransactionType[] } | null;

type Tx = Pick<Transaction, 'type' | 'category' | 'description'>;

export function matchesCategory(t: Tx, filter: CategoryFilter): boolean {
  if (!filter) return true;
  return filter.types.includes(t.type) && getGroupedCategory(t.category, t.type, t.description) === filter.name;
}

/** The grouped categories present in these movements, alphabetically ("Otros" last). */
export function categoryOptions(transactions: Tx[]): string[] {
  const names = new Set(transactions.map((t) => getGroupedCategory(t.category, t.type, t.description)));
  return [...names].sort((a, b) => {
    if (a === 'Otros' || b === 'Otros') return a === b ? 0 : a === 'Otros' ? 1 : -1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  });
}
