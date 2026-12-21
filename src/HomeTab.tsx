// La pantalla de Inicio: resumen del período, carga rápida, presupuestos y últimos movimientos.
// Solo muestra y avisa; los datos y el guardado siguen en App.tsx.
import React from 'react';
import { ArrowDownCircle, ArrowUpCircle, ChevronRight, PiggyBank, RefreshCcw, X } from 'lucide-react';
import type { AppTab } from './AppHeader';
import BudgetsCard from './BudgetsCard';
import type { BudgetLimits } from './budgets';
import type { Transaction, TransactionType } from './categories';
import type { Cutoff } from './cycles';
import QuickAddCard from './QuickAddCard';
import type { RecurringRule } from './recurring';
import { formatUsd } from './savings';
import { StatCard, type StatCardProps } from './StatCard';
import TopCategoriesCard from './TopCategoriesCard';
import UpcomingPaymentsCard from './UpcomingPaymentsCard';

type Props = {
  transactions: Transaction[];
  filteredTransactions: Transaction[];
  timeFilteredTransactions: Transaction[];
  searchTerm: string;
  balance: number;
  totalSaving: number;
  accumulatedSaving: { pesos: number; usd: number; hasUsd: boolean };
  usdRate: number;
  goalsCard: React.ReactNode; // null = metas apagadas
  activateGoals: () => void;
  totalIncome: number;
  totalExpense: number;
  totalRefund: number;
  activePeriodLabel: string;
  formatCurrency: (value: number) => string;
  formatDisplayValue: (value: number, categoryName: string) => string;
  expandedBox: TransactionType | 'balance' | null;
  setExpandedBox: (box: TransactionType | 'balance' | null) => void;
  boxBreakdown: { name: string; value: number }[] | null;
  exchangeRate: number;
  rateType: 'blue' | 'mep' | 'custom';
  onWithdraw: () => void;
  isEditingSavings: boolean;
  setIsEditingSavings: (editing: boolean) => void;
  savingsInput: string;
  setSavingsInput: (value: string) => void;
  handleSavingsAdjustment: () => void;
  isEditingIncome: boolean;
  setIsEditingIncome: (editing: boolean) => void;
  incomeInput: string;
  setIncomeInput: (value: string) => void;
  handleIncomeAdjustment: () => void;
  isEditingExpense: boolean;
  setIsEditingExpense: (editing: boolean) => void;
  expenseInput: string;
  setExpenseInput: (value: string) => void;
  handleExpenseAdjustment: () => void;
  quickCategoriesFor: React.ComponentProps<typeof QuickAddCard>['categoriesFor'];
  saveQuickItems: React.ComponentProps<typeof QuickAddCard>['onSave'];
  isDesktop: boolean;
  showAccumulated: boolean;
  budgetLimits: BudgetLimits;
  expenseCategories: string[];
  cutoff: Cutoff;
  saveBudgets: React.ComponentProps<typeof BudgetsCard>['onSave'];
  goToTab: (tab: AppTab) => void;
  renderTransactionRow: (t: Transaction, selectable: boolean) => React.ReactNode;
  recurringRules: RecurringRule[];
  topExpenseCategories: { items: React.ComponentProps<typeof TopCategoriesCard>['items']; total: number };
};

export function HomeTab({
  transactions,
  filteredTransactions,
  timeFilteredTransactions,
  searchTerm,
  balance,
  totalSaving,
  accumulatedSaving,
  usdRate,
  goalsCard,
  activateGoals,
  totalIncome,
  totalExpense,
  totalRefund,
  activePeriodLabel,
  formatCurrency,
  formatDisplayValue,
  expandedBox,
  setExpandedBox,
  boxBreakdown,
  exchangeRate,
  rateType,
  onWithdraw,
  isEditingSavings,
  setIsEditingSavings,
  savingsInput,
  setSavingsInput,
  handleSavingsAdjustment,
  isEditingIncome,
  setIsEditingIncome,
  incomeInput,
  setIncomeInput,
  handleIncomeAdjustment,
  isEditingExpense,
  setIsEditingExpense,
  expenseInput,
  setExpenseInput,
  handleExpenseAdjustment,
  quickCategoriesFor,
  saveQuickItems,
  isDesktop,
  showAccumulated,
  budgetLimits,
  expenseCategories,
  cutoff,
  saveBudgets,
  goToTab,
  renderTransactionRow,
  recurringRules,
  topExpenseCategories,
}: Props) {
  // Summary cards (Ahorros, Ingresos, Gastos, Reembolsos).
  const statInputClass = 'w-full mt-2.5 px-2 py-0.5 rounded-lg text-lg sm:text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50 bg-zinc-100 dark:bg-zinc-800 border-none outline-none focus:ring-2 focus:ring-zinc-400';
  const movementCount = (kind: TransactionType) => {
    // Same movements the totals use, so selecting a card doesn't change the others.
    const source = searchTerm ? filteredTransactions : timeFilteredTransactions;
    const count = source.filter((t) => t.type === kind).length;
    return count === 1 ? '1 movimiento' : `${count} movimientos`;
  };
  // "85% de tus ingresos"; without income in the period it falls back to the count.
  const shareOfIncome = (kind: TransactionType, value: number) => {
    if (!(totalIncome > 0)) return movementCount(kind);
    return `${Math.round((value / totalIncome) * 100)}% de tus ingresos`;
  };
  // Con todo el historial a la vista y sin dólares, el total de arriba ya es el acumulado.
  const { pesos, usd, hasUsd } = accumulatedSaving;
  const savingLines = [
    ...(showAccumulated || hasUsd ? [`${hasUsd ? 'En pesos' : 'Acumulado'} ${formatCurrency(pesos)}`] : []),
    ...(hasUsd ? [`${formatUsd(usd)}${usdRate > 0 && usd > 0 ? ` (hoy ${formatCurrency(usd * usdRate)})` : ''}`] : []),
  ];
  const renderStatCard = (props: Omit<StatCardProps, 'expandedBox' | 'setExpandedBox' | 'formatCurrency'>) => (
    <StatCard {...props} expandedBox={expandedBox} setExpandedBox={setExpandedBox} formatCurrency={formatCurrency} />
  );

  return (
    <>
        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div 
            className="col-span-2 lg:row-span-2 flex flex-col justify-center relative overflow-hidden rounded-3xl p-5 sm:p-6 text-white shadow-lg shadow-emerald-900/10 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 dark:from-emerald-800 dark:via-emerald-900 dark:to-teal-950"
          >
            <div className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 rounded-full bg-white/10" />
            <div className="pointer-events-none absolute right-10 -bottom-16 w-32 h-32 rounded-full bg-white/5" />
            <div className="relative flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-emerald-50/90">Disponible</p>
              <span className="text-xs font-medium bg-white/15 rounded-full px-2.5 py-1 truncate">{activePeriodLabel}</span>
            </div>
            <p className="relative mt-2 text-4xl sm:text-[2.6rem] lg:text-5xl font-semibold tracking-tight tabular-nums truncate">
              {formatCurrency(balance)}
            </p>
            <p className="relative mt-2 text-xs text-emerald-50/80">
              {balance < 0 ? 'Gastaste más de lo que entró en este período.' : 'Lo que te queda después de gastos y ahorros.'}
            </p>
          </div>
          
          {renderStatCard({
            kind: 'saving',
            label: 'Ahorros',
            icon: PiggyBank,
            value: totalSaving,
            hint: shareOfIncome('saving', totalSaving),
            extra: savingLines,
            action: { label: 'Retirar', title: 'Retirar de ahorros', run: onWithdraw },
            adjust: {
              editing: isEditingSavings,
              title: 'Ajustar ahorros',
              start: () => {
                setSavingsInput(totalSaving.toString());
                setIsEditingSavings(true);
                setExpandedBox(null);
              },
              input: (
                <div className="flex flex-col gap-1">
                  <input
                    autoFocus
                    type="number"
                    value={savingsInput}
                    onChange={(e) => setSavingsInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSavingsAdjustment();
                      if (e.key === 'Escape') setIsEditingSavings(false);
                    }}
                    onBlur={handleSavingsAdjustment}
                    aria-label="Nuevo total de ahorros"
                    className={statInputClass}
                  />
                  {exchangeRate > 0 && (
                    <p className="text-[10px] text-zinc-400 uppercase tracking-wider">
                      Equiv. USD ({rateType === 'custom' ? 'Propio' : rateType.toUpperCase()}): {(Number(savingsInput) / exchangeRate).toFixed(2)}
                    </p>
                  )}
                </div>
              ),
            },
          })}
          {renderStatCard({
            kind: 'income',
            label: 'Ingresos',
            icon: ArrowUpCircle,
            value: totalIncome,
            hint: movementCount('income'),
            adjust: {
              editing: isEditingIncome,
              title: 'Ajustar ingresos',
              start: () => {
                setIncomeInput(totalIncome.toString());
                setIsEditingIncome(true);
                setExpandedBox(null);
              },
              input: (
                <input
                  autoFocus
                  type="number"
                  value={incomeInput}
                  onChange={(e) => setIncomeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleIncomeAdjustment();
                    if (e.key === 'Escape') setIsEditingIncome(false);
                  }}
                  onBlur={handleIncomeAdjustment}
                  aria-label="Nuevo total de ingresos"
                  className={statInputClass}
                />
              ),
            },
          })}
          {renderStatCard({
            kind: 'expense',
            label: 'Gastos',
            icon: ArrowDownCircle,
            value: totalExpense,
            hint: shareOfIncome('expense', totalExpense),
            adjust: {
              editing: isEditingExpense,
              title: 'Ajustar gastos',
              start: () => {
                setExpenseInput(totalExpense.toString());
                setIsEditingExpense(true);
                setExpandedBox(null);
              },
              input: (
                <input
                  autoFocus
                  type="number"
                  value={expenseInput}
                  onChange={(e) => setExpenseInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleExpenseAdjustment();
                    if (e.key === 'Escape') setIsEditingExpense(false);
                  }}
                  onBlur={handleExpenseAdjustment}
                  aria-label="Nuevo total de gastos"
                  className={statInputClass}
                />
              ),
            },
          })}
          {renderStatCard({
            kind: 'refund',
            label: 'Reembolsos',
            icon: RefreshCcw,
            value: totalRefund,
            hint: movementCount('refund'),
          })}
        </div>

        {/* Breakdown Section */}
        {expandedBox && expandedBox !== 'balance' && boxBreakdown && (
          <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6 animate-in slide-in-from-top-2 duration-300">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                Desglose de {
                  expandedBox === 'saving' ? 'Ahorros' : 
                  expandedBox === 'income' ? 'Ingresos' : 
                  expandedBox === 'expense' ? 'Gastos' : 'Reembolsos'
                }
                {expandedBox === 'saving' && exchangeRate > 0 && (
                  <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full ml-2">
                    Total USD ({rateType === 'custom' ? 'Propio' : rateType.toUpperCase()}): {(totalSaving / exchangeRate).toFixed(2)}
                  </span>
                )}
              </h3>
              <button 
                onClick={() => setExpandedBox(null)}
                className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-400"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {boxBreakdown.map((item, idx) => (
                <div key={idx} className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-xl border border-zinc-100 dark:border-zinc-800">
                  <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">{item.name}</p>
                  <p className="text-xl font-medium">{formatDisplayValue(item.value, item.name)}</p>
                  <div className="mt-2 w-full bg-zinc-200 dark:bg-zinc-800 h-1 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full ${
                        expandedBox === 'saving' ? 'bg-violet-500' : 
                        expandedBox === 'income' ? 'bg-emerald-500' : 
                        expandedBox === 'expense' ? 'bg-red-500' : 'bg-blue-500'
                      }`}
                      style={{ 
                        width: `${(() => {
                          const total = (
                            expandedBox === 'saving' ? totalSaving : 
                            expandedBox === 'income' ? totalIncome : 
                            expandedBox === 'expense' ? totalExpense : totalRefund
                          );
                          if (total === 0) return 0;
                          return (item.value / total) * 100;
                        })()}%` 
                      }}
                    />
                  </div>
                </div>
              ))}
              {boxBreakdown.length === 0 && (
                <p className="col-span-full text-center py-8 text-zinc-500">No hay datos para mostrar en este período.</p>
              )}
            </div>
            {expandedBox === 'saving' && !goalsCard && (
              <p className="mt-5 text-sm text-zinc-500 dark:text-zinc-400">
                ¿Ahorrás para algo en particular?{' '}
                <button type="button" onClick={activateGoals} className="font-medium text-violet-700 dark:text-violet-300 hover:underline">Activar metas de ahorro</button>
              </p>
            )}
          </div>
        )}


            <QuickAddCard
              categoriesFor={quickCategoriesFor}
              history={transactions}
              onSave={saveQuickItems}
              formatCurrency={formatCurrency}
            />

            {goalsCard}

            {!isDesktop && (
              <BudgetsCard
                limits={budgetLimits}
                transactions={transactions}
                expenseCategories={expenseCategories}
                cutoff={cutoff}
                onSave={saveBudgets}
              />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <section aria-label="Últimos movimientos" className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 overflow-hidden">
                <div className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800">
                  <h2 className="text-lg font-semibold">Últimos movimientos</h2>
                  {filteredTransactions.length > 0 && (
                    <button
                      onClick={() => goToTab('history')}
                      className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Ver todos
                      <ChevronRight size={16} />
                    </button>
                  )}
                </div>
                {filteredTransactions.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    <p className="font-medium text-zinc-900 dark:text-zinc-100 mb-1">Todavía no hay movimientos en este período</p>
                    <p>Cargá el primero con la carga rápida o el botón +.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {filteredTransactions.slice(0, 8).map((t) => renderTransactionRow(t, false))}
                  </div>
                )}
              </section>
              <aside className="hidden lg:flex flex-col gap-6" aria-label="Resumen al costado">
                {isDesktop && (
                  <BudgetsCard
                    limits={budgetLimits}
                    transactions={transactions}
                    expenseCategories={expenseCategories}
                    cutoff={cutoff}
                    onSave={saveBudgets}
                  />
                )}
                <UpcomingPaymentsCard rules={recurringRules} formatCurrency={formatCurrency} />
                <TopCategoriesCard
                  items={topExpenseCategories.items}
                  total={topExpenseCategories.total}
                  periodLabel={activePeriodLabel}
                  formatCurrency={formatCurrency}
                  onSeeAnalysis={() => goToTab('analysis')}
                />
              </aside>
            </div>
    </>
  );
}
