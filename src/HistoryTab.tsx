import type { ReactNode } from 'react';
import { ChevronDown, Search, Tags, Trash2, Wallet, X } from 'lucide-react';
import type { Transaction, TransactionType } from './categories';
import type { CategoryFilter } from './historyFilter';

const HISTORY_TYPE_CHIPS: { value: TransactionType | null; label: string }[] = [
  { value: null, label: 'Todos' },
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Ingresos' },
  { value: 'saving', label: 'Ahorros' },
  { value: 'refund', label: 'Reembolsos' },
];

// The Historial tab: filters, the list of movements and the bulk delete button.
// Moved out of App.tsx as it was; the data and the actions still live in App.
export function HistoryTab({
  historyTransactions,
  historyCategories,
  activePeriodLabel,
  expandedBox,
  setExpandedBox,
  categoryFilter,
  setCategoryFilter,
  searchTerm,
  setSearchTerm,
  selectedTransactionIds,
  toggleAllTransactionsSelection,
  handleDeleteSelected,
  renderTransactionRow,
  openCategories,
}: {
  historyTransactions: Transaction[];
  historyCategories: string[];
  activePeriodLabel: string;
  expandedBox: TransactionType | 'balance' | null;
  setExpandedBox: (value: TransactionType | 'balance' | null) => void;
  categoryFilter: CategoryFilter;
  setCategoryFilter: (value: CategoryFilter) => void;
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  selectedTransactionIds: string[];
  toggleAllTransactionsSelection: () => void;
  handleDeleteSelected: () => void;
  renderTransactionRow: (t: Transaction, selectable: boolean) => ReactNode;
  openCategories: () => void;
}) {
  return (
    <>
      <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Historial</h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-full truncate">
              {historyTransactions.length} {historyTransactions.length === 1 ? 'movimiento' : 'movimientos'} · {activePeriodLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5" role="group" aria-label="Tipo de movimiento">
              {HISTORY_TYPE_CHIPS.map(({ value, label }) => {
                const active = (expandedBox === 'balance' ? null : expandedBox) === value;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setExpandedBox(value);
                      setCategoryFilter(null);
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                      active
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="relative">
              <select
                aria-label="Categoría"
                value={categoryFilter?.name ?? ''}
                onChange={(e) => {
                  const name = e.target.value;
                  const types: TransactionType[] = expandedBox && expandedBox !== 'balance' ? [expandedBox] : ['expense', 'income', 'refund', 'saving'];
                  setCategoryFilter(name ? { name, types } : null);
                }}
                className={`appearance-none pl-3 pr-8 py-1.5 rounded-full text-sm font-medium border outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                  categoryFilter
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-700'
                    : 'bg-white text-zinc-600 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700'
                }`}
              >
                <option value="">Todas las categorías</option>
                {categoryFilter && !historyCategories.includes(categoryFilter.name) && (
                  <option value={categoryFilter.name}>{categoryFilter.name}</option>
                )}
                {historyCategories.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            </div>
            <button type="button" onClick={openCategories} className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline">
              <Tags size={14} />
              Mis categorías
            </button>
            {categoryFilter && (
              <button
                type="button"
                onClick={() => setCategoryFilter(null)}
                className="flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <X size={14} />
                Quitar categoría
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-800/50 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500 transition-all duration-200 w-full sm:w-72">
              <Search size={16} className="text-zinc-400 dark:text-zinc-500" />
              <input
                type="text"
                placeholder="Buscar por categoría o descripción"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-transparent text-sm text-zinc-700 dark:text-zinc-300 outline-none w-full min-w-0"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} aria-label="Borrar búsqueda" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                  <X size={14} />
                </button>
              )}
            </div>
            {historyTransactions.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedTransactionIds.length === historyTransactions.length && historyTransactions.length > 0}
                  onChange={toggleAllTransactionsSelection}
                  className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:checked:bg-zinc-100 cursor-pointer"
                />
                Seleccionar todos
              </label>
            )}
            {selectedTransactionIds.length > 0 && (
              <button
                onClick={handleDeleteSelected}
                className="text-sm flex items-center gap-1.5 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 px-3 py-1.5 rounded-lg hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors"
              >
                <Trash2 size={14} />
                Eliminar ({selectedTransactionIds.length})
              </button>
            )}
          </div>
        </div>
        
        {historyTransactions.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400">
            <div className="bg-zinc-50 dark:bg-zinc-800 p-4 rounded-full mb-4">
              <Wallet size={32} className="text-zinc-300 dark:text-zinc-600" />
            </div>
            <p className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-1">No hay transacciones</p>
            {categoryFilter || (expandedBox && expandedBox !== 'balance') || searchTerm ? (
              <>
                <p className="text-sm">No hay movimientos con estos filtros en este período.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter(null);
                    setExpandedBox(null);
                    setSearchTerm('');
                  }}
                  className="mt-4 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Quitar filtros
                </button>
              </>
            ) : (
              <p className="text-sm">No se encontraron registros para este período.</p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 ">
            {historyTransactions.map((t) => renderTransactionRow(t, true))}
          </div>
        )}
      </div>
    </>
  );
}
