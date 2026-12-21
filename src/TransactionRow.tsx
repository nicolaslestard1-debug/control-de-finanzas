import { Edit2, Trash2 } from 'lucide-react';
import { MovementAvatar } from './MovementAvatar';
import { formatUsd, usdOf } from './savings';
import { formatTransactionDate } from './dates';
import type { Transaction } from './categories';

interface TransactionRowProps {
  t: Transaction;
  selectable: boolean;
  selectedTransactionIds: string[];
  toggleTransactionSelection: (id: string) => void;
  handleEdit: (t: Transaction) => void;
  handleDelete: (id: string) => void;
  formatCurrency: (value: number) => string;
}

export function TransactionRow({ t, selectable, selectedTransactionIds, toggleTransactionSelection, handleEdit, handleDelete, formatCurrency }: TransactionRowProps) {
  return (
                    <div key={t.id} className={`p-4 sm:px-6 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors flex items-center justify-between gap-3 group ${selectedTransactionIds.includes(t.id) ? 'bg-zinc-50 dark:bg-zinc-800/30' : ''}`}>
                      <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0 sm:group-hover:pr-[76px] sm:group-focus-within:pr-[76px]">
                        {selectable && (
                          <input
                            type="checkbox"
                            checked={selectedTransactionIds.includes(t.id)}
                            onChange={() => toggleTransactionSelection(t.id)}
                            aria-label={`Seleccionar ${t.category}`}
                            className="w-4 h-4 shrink-0 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:checked:bg-zinc-100 cursor-pointer"
                          />
                        )}
                        <MovementAvatar type={t.type} description={t.description} category={t.category} />
                        
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{t.category}</p>
                          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 min-w-0">
                            {t.description?.trim() && (
                              <>
                                <span className="truncate">{t.description}</span>
                                <span className="hidden sm:inline shrink-0">•</span>
                              </>
                            )}
                            <span className="whitespace-nowrap shrink-0">
                              {formatTransactionDate(t.date)}
                              {usdOf(t) !== null && !t.description?.includes('US$') && ` · ${formatUsd(usdOf(t)!)}`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* On a computer the amount sits at the right edge; on hover it slides left to make room for the buttons. */}
                      <div className="relative flex flex-col items-end sm:flex-row sm:items-center gap-1 shrink-0">
                        <span className={`font-medium whitespace-nowrap sm:transition-transform sm:group-hover:-translate-x-[76px] sm:group-focus-within:-translate-x-[76px] ${
                          t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' :
                          t.type === 'expense' ? 'text-red-600 dark:text-red-400' :
                          t.type === 'saving' ? 'text-violet-600 dark:text-violet-400' :
                          'text-blue-600 dark:text-blue-400'
                        }`}>
                          {(() => {
                            const isNegative = t.amount < 0;
                            const absAmount = Math.abs(t.amount);
                            if (t.type === 'income' || t.type === 'refund') {
                              return (isNegative ? '-' : '+') + formatCurrency(absAmount);
                            } else {
                              // expense or saving
                              return (isNegative ? '+' : '-') + formatCurrency(absAmount);
                            }
                          })()}
                        </span>
                        <div className="flex sm:absolute sm:right-0 sm:top-1/2 sm:-translate-y-1/2 sm:opacity-0 sm:pointer-events-none sm:group-hover:opacity-100 sm:group-hover:pointer-events-auto sm:focus-within:opacity-100 sm:focus-within:pointer-events-auto transition-opacity">
                          <button
                            onClick={() => handleEdit(t)}
                            className="p-2 text-zinc-400 dark:text-zinc-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-all"
                            title="Editar"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button
                            onClick={() => handleDelete(t.id)}
                            className="p-2 text-zinc-400 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-all"
                            title="Eliminar"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    </div>
  );
}
