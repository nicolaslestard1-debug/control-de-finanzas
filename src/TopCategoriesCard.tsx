import { ChevronRight, PieChart } from 'lucide-react';

// Side card on Inicio: where the money went in the selected period.
export default function TopCategoriesCard({
  items,
  total,
  periodLabel,
  formatCurrency,
  onSeeAnalysis,
}: {
  items: { name: string; value: number }[];
  total: number;
  periodLabel: string;
  formatCurrency: (value: number) => string;
  onSeeAnalysis: () => void;
}) {
  return (
    <section
      aria-label="Gastos por categoría"
      className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <PieChart size={18} className="text-zinc-500 dark:text-zinc-400" />
          En qué se fue la plata
        </h2>
        <span className="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-[45%]">{periodLabel}</span>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Todavía no hay gastos en este período.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const share = total > 0 ? Math.round((item.value / total) * 100) : 0;
            return (
              <li key={item.name}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{item.name}</span>
                  <span className="shrink-0 tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatCurrency(item.value)}
                    <span className="ml-1.5 text-xs text-zinc-400 dark:text-zinc-500">{share}%</span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div className="h-full rounded-full bg-rose-500/80 dark:bg-rose-400/80" style={{ width: `${Math.max(share, 2)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={onSeeAnalysis}
        className="mt-4 flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
      >
        Ver análisis
        <ChevronRight size={16} />
      </button>
    </section>
  );
}
