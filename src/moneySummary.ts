// Cuentas que se muestran en Inicio, Historial y Análisis. Funciones puras: no guardan nada.
import { getGroupedCategory, type Transaction, type TransactionType } from './categories';

export type SummaryBox = TransactionType | 'balance' | null; // la tarjeta abierta en Inicio
export type CategoryTotal = { name: string; value: number };

export function filterMovements(transactions: Transaction[], box: SummaryBox, searchTerm: string): Transaction[] {
  let result = transactions;

  if (box && box !== 'balance') {
    result = result.filter(t => t.type === box);
  }

  if (searchTerm) {
    const lowerSearch = searchTerm.toLowerCase();
    result = result.filter(t =>
      t.category.toLowerCase().includes(lowerSearch) ||
      t.description.toLowerCase().includes(lowerSearch)
    );
  }

  return result;
}

export function periodTotals(transactions: Transaction[]) {
  return transactions.reduce(
    (acc, curr) => {
      if (curr.type === 'income') {
        acc.totalIncome += curr.amount;
        acc.balance += curr.amount;
      } else if (curr.type === 'expense') {
        acc.totalExpense += curr.amount;
        acc.balance -= curr.amount;
      } else if (curr.type === 'refund') {
        acc.totalRefund += curr.amount;
        acc.balance += curr.amount;
        acc.totalExpense -= curr.amount;
      } else if (curr.type === 'saving') {
        acc.totalSaving += curr.amount;
        acc.balance -= curr.amount;
      }
      return acc;
    },
    { totalIncome: 0, totalExpense: 0, totalRefund: 0, totalSaving: 0, balance: 0 }
  );
}

// Las categorías de la tarjeta abierta, de mayor a menor.
export function boxCategories(transactions: Transaction[], box: SummaryBox): CategoryTotal[] | null {
  if (!box || box === 'balance') return null;

  let relevantTx = transactions.filter(t => t.type === box);

  // If we are looking at expenses, we should also include refunds as negative expenses
  // to match the net totalExpense calculation
  if (box === 'expense') {
    const refunds = transactions.filter(t => t.type === 'refund');
    relevantTx = [...relevantTx, ...refunds.map(r => ({ ...r, amount: -r.amount }))];
  }

  const grouped = relevantTx.reduce((acc, curr) => {
    const categoryName = getGroupedCategory(curr.category, curr.type, curr.description);
    acc[categoryName] = (acc[categoryName] || 0) + curr.amount;
    return acc;
  }, {} as Record<string, number>);

  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value: value as number }))
    .sort((a, b) => b.value - a.value);
}

// Sin ninguna tarjeta abierta: gastos y ahorros juntos.
export function spendingCategories(transactions: Transaction[]): CategoryTotal[] {
  // Default: Gastos + Ahorros
  const expenses = transactions.filter(t => t.type === 'expense' || t.type === 'saving');
  const grouped = expenses.reduce((acc, curr) => {
    const categoryName = getGroupedCategory(curr.category, curr.type, curr.description);
    acc[categoryName] = (acc[categoryName] || 0) + curr.amount;
    return acc;
  }, {} as Record<string, number>);
  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value: Number(value) }))
    .sort((a, b) => b.value - a.value);
}

export const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
  }).format(value);
};
