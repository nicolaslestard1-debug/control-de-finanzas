import { Suspense, lazy } from 'react';
import { BarChart3, PieChart as PieChartIcon, Share2 } from 'lucide-react';
import type { Transaction, TransactionType } from './categories';
import type { CategoryFilter } from './historyFilter';
import type { MonthPoint, PeriodTotals } from './analysisStats';
import { AnalysisSummary } from './AnalysisSummary';
import { LazySection, lazyRetry } from './LazySection';

const MonthlyEvolutionChart = lazy(() => import('./AnalysisCharts').then((m) => ({ default: m.MonthlyEvolutionChart })));
const DistributionBarChart = lazy(() => import('./AnalysisCharts').then((m) => ({ default: m.DistributionBarChart })));
export const loadFinancialAnalysis = () => import('./FinancialAnalysis').then((m) => ({ default: m.FinancialAnalysis }));
const FinancialAnalysis = lazyRetry(loadFinancialAnalysis);

const ChartFallback = () => (
  <div className="h-full w-full flex items-center justify-center text-sm text-zinc-400 dark:text-zinc-500">Cargando gráfico…</div>
);

const COLORS = ['#f87171', '#fb923c', '#fbbf24', '#a3e635', '#34d399', '#2dd4bf', '#38bdf8', '#818cf8', '#c084fc', '#f472b6'];

export type AnalysisData = {
  current: PeriodTotals;
  previous: PeriodTotals | null;
  compareLabel: string;
  months: MonthPoint[];
};

// The Análisis tab: totals, month by month chart, categories and the financial analysis.
// Moved out of App.tsx as it was; the numbers are still worked out in App.
export function AnalysisTab({
  analysisData,
  chartPieData,
  filteredTransactions,
  balance,
  expandedBox,
  activePeriodLabel,
  isDarkMode,
  compactNumber,
  formatCurrency,
  formatDisplayValue,
  setCategoryFilter,
  goToTab,
  openMonthSummary,
}: {
  analysisData: AnalysisData | null;
  chartPieData: { name: string; value: number }[];
  filteredTransactions: Transaction[];
  balance: number;
  expandedBox: TransactionType | 'balance' | null;
  activePeriodLabel: string;
  isDarkMode: boolean;
  compactNumber: Intl.NumberFormat;
  formatCurrency: (value: number) => string;
  formatDisplayValue: (value: number, categoryName?: string) => string;
  setCategoryFilter: (value: CategoryFilter) => void;
  goToTab: (tab: 'history') => void;
  openMonthSummary: () => void;
}) {
  return (
          <>
            <div className="flex items-center justify-between gap-3 rounded-3xl border border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-5 py-3 sm:py-4">
              <div className="min-w-0">
                <p className="font-semibold text-emerald-900 dark:text-emerald-100">Resumen del mes</p>
                <p className="hidden sm:block text-sm text-emerald-800/80 dark:text-emerald-200/70">Una imagen o texto con lo principal, para mandar por WhatsApp.</p>
              </div>
              <button
                type="button"
                onClick={() => openMonthSummary()}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white"
              >
                <Share2 size={16} />
                Compartir
              </button>
            </div>
            {filteredTransactions.length === 0 && (
              <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                <p className="font-medium text-zinc-900 dark:text-zinc-100 mb-1">No hay movimientos para analizar</p>
                <p>Probá con otro período o cargá algunos movimientos.</p>
              </div>
            )}
        {filteredTransactions.length > 0 && analysisData && (
          <AnalysisSummary
            current={analysisData.current}
            previous={analysisData.previous}
            compareLabel={analysisData.compareLabel}
          />
        )}

        {filteredTransactions.length > 0 && analysisData && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
                <div className="flex items-center gap-2">
                  <BarChart3 size={20} className="text-zinc-400 dark:text-zinc-500" />
                  <h2 className="text-lg font-semibold">Evolución mes a mes</h2>
                </div>
                <ul className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400" aria-label="Últimos 6 meses">
                  <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" />Ingresos</li>
                  <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-500" />Gastos</li>
                  <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-violet-500" />Ahorros</li>
                </ul>
              </div>
              <div className="h-[280px] w-full">
                <Suspense fallback={<ChartFallback />}>
                  <MonthlyEvolutionChart data={analysisData.months} isDarkMode={isDarkMode} compactNumber={compactNumber} formatCurrency={formatCurrency} />
                </Suspense>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-4">
                <PieChartIcon size={20} className="text-zinc-400 dark:text-zinc-500" />
                <h2 className="text-lg font-semibold">
                  {expandedBox === 'saving' ? 'Distribución de Ahorros' : 
                   expandedBox === 'income' ? 'Distribución de Ingresos' : 
                   expandedBox === 'expense' ? 'Distribución de Gastos' : 
                   expandedBox === 'refund' ? 'Distribución de Reembolsos' : 'Gastos y ahorros por categoría'}
                </h2>
              </div>
              {chartPieData.length > 0 && (
                <p className="-mt-2 mb-3 text-xs text-zinc-500 dark:text-zinc-400">Tocá una barra para ver sus movimientos.</p>
              )}
              {chartPieData.length > 0 ? (
                <div className="h-[280px] w-full">
                  <Suspense fallback={<ChartFallback />}>
                    <DistributionBarChart
                      data={chartPieData}
                      colors={COLORS}
                      isDarkMode={isDarkMode}
                      formatDisplayValue={formatDisplayValue}
                      onSelect={(name) => {
                        setCategoryFilter({
                          name,
                          types: expandedBox && expandedBox !== 'balance' ? [expandedBox] : ['expense', 'saving'],
                        });
                        goToTab('history');
                      }}
                    />
                  </Suspense>
                </div>
              ) : (
                <div className="h-[280px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 text-center">
                  No hay datos registrados para analizar en esta sección.
                </div>
              )}
            </div>
          </div>
        )}

        {filteredTransactions.length > 0 && (
          <LazySection quiet>
            <FinancialAnalysis 
              transactions={filteredTransactions} 
              balance={balance} 
              periodLabel={activePeriodLabel} 
              expandedBox={expandedBox}
            />
          </LazySection>
        )}
          </>
  );
}
