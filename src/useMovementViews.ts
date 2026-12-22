import { useMemo, useState } from 'react';
import type { AppTab } from './AppHeader';
import { inRange, monthlySeries, previousPeriod, seriesEndMonth, sumTotals } from './analysisStats';
import { topCategories, type Transaction } from './categories';
import { previousSelection, type Cutoff, type Span } from './cycles';
import { categoryOptions, matchesCategory, type CategoryFilter } from './historyFilter';
import { boxCategories, filterMovements, periodTotals, spendingCategories, type SummaryBox } from './moneySummary';
import { transactionInPeriod, type TimeFilter } from './periodFilter';
import { savedTotals } from './savings';

// Qué movimientos se ven (período, búsqueda, tarjeta y categoría) y las cuentas que salen de ellos. Solo lee.
export function useMovementViews({ transactions, activeTab, timeFilter, startDate, endDate, cycleEnd, cycleSpan, cutoff }: {
  transactions: Transaction[];
  activeTab: AppTab;
  timeFilter: TimeFilter;
  startDate: string;
  endDate: string;
  cycleEnd: string;
  cycleSpan: Span;
  cutoff: Cutoff;
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(null);
  const [expandedBox, setExpandedBox] = useState<SummaryBox>(null);

  const timeFilteredTransactions = useMemo(() => {
    return transactions.filter(t => transactionInPeriod(t.date, timeFilter, startDate, endDate));
  }, [transactions, timeFilter, startDate, endDate]);

  const filteredTransactions = useMemo(() => {
    return filterMovements(timeFilteredTransactions, expandedBox, searchTerm);
  }, [timeFilteredTransactions, expandedBox, searchTerm]);

  // Historial also narrows by category (from its picker or from a bar in Análisis).
  const historyTransactions = useMemo(
    () => (categoryFilter ? filteredTransactions.filter((t) => matchesCategory(t, categoryFilter)) : filteredTransactions),
    [filteredTransactions, categoryFilter],
  );
  const historyCategories = useMemo(() => categoryOptions(filteredTransactions), [filteredTransactions]);

  const { totalIncome, totalExpense, totalRefund, totalSaving, balance } = useMemo(() => {
    // If searching, we use filteredTransactions to show the sum of results
    // Otherwise we use timeFilteredTransactions for the period totals
    const source = searchTerm ? filteredTransactions : timeFilteredTransactions;

    return periodTotals(source);
  }, [timeFilteredTransactions, filteredTransactions, searchTerm]);

  // Todo lo ahorrado menos lo retirado, sin importar el período elegido.
  const accumulatedSaving = useMemo(() => savedTotals(transactions), [transactions]);

  const boxBreakdown = useMemo(() => {
    return boxCategories(filteredTransactions, expandedBox);
  }, [filteredTransactions, expandedBox]);

  // Chart Data
  const topExpenseCategories = useMemo(() => topCategories(timeFilteredTransactions, 'expense', 5), [timeFilteredTransactions]);

  const chartPieData = useMemo(() => {
    if (!expandedBox || expandedBox === 'balance') {
      return spendingCategories(filteredTransactions);
    }
    
    // If a box is expanded, show its categories
    return boxBreakdown || [];
  }, [expandedBox, filteredTransactions, boxBreakdown]);

  // Análisis: totals of the period, the same stretch just before it, and the last 6 months.
  // The search box applies here too, so the numbers match the list.
  const analysisData = useMemo(() => {
    if (activeTab !== 'analysis') return null;
    const search = searchTerm.toLowerCase();
    const matches = (t: Transaction) =>
      !search || t.category.toLowerCase().includes(search) || t.description.toLowerCase().includes(search);
    const searched = search ? transactions.filter(matches) : transactions;
    const prevRange = timeFilter === 'cycle' ? previousSelection(cycleEnd, cycleSpan, cutoff) : previousPeriod(timeFilter, startDate, endDate);
    return {
      current: sumTotals(search ? timeFilteredTransactions.filter(matches) : timeFilteredTransactions),
      previous: prevRange ? sumTotals(searched.filter((t) => inRange(t.date, prevRange.start, prevRange.end))) : null,
      compareLabel: prevRange?.label ?? (timeFilter === 'all' ? 'Todo el historial' : 'Sin período para comparar'),
      months: monthlySeries(searched, seriesEndMonth(timeFilter, endDate), 6),
    };
  }, [activeTab, searchTerm, transactions, timeFilteredTransactions, timeFilter, startDate, endDate, cycleEnd, cycleSpan, cutoff]);

  return {
    searchTerm, setSearchTerm, categoryFilter, setCategoryFilter, expandedBox, setExpandedBox,
    timeFilteredTransactions, filteredTransactions, historyTransactions, historyCategories,
    totalIncome, totalExpense, totalRefund, totalSaving, balance, accumulatedSaving,
    boxBreakdown, topExpenseCategories, chartPieData, analysisData,
  };
}
