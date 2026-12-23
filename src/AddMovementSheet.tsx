import type { FormEvent } from 'react';
import { Calendar, Edit2, Plus, RefreshCw, Tag, X, AlignLeft, DollarSign } from 'lucide-react';
import { firstCategory, type CategoryChoices, type TransactionType } from './categories';
import { dayFromIsoDate } from './recurring';

type Rate = 'blue' | 'mep' | 'custom';

// The "Nuevo movimiento" / "Editar movimiento" sheet. Moved out of App.tsx as it was:
// the form values still live in App, this only draws them.
export function AddMovementSheet({
  type, setType,
  amount, setAmount,
  category, setCategory,
  isCustomCategory, setIsCustomCategory,
  customCategoryName, setCustomCategoryName,
  choices,
  description, setDescription,
  date, setDate,
  currency, setCurrency,
  rateType, setRateType,
  customRate, setCustomRate,
  exchangeRate, isFetchingRate,
  usdInput, setUsdInput,
  isRecurring, setIsRecurring,
  recurringMode, setRecurringMode,
  installmentCount, setInstallmentCount,
  parsedInstallments,
  editingId, subtracts,
  formatCurrency,
  handleSubmit,
  closeAddSheet,
  openCategories,
}: {
  type: TransactionType; setType: (value: TransactionType) => void;
  amount: string; setAmount: (value: string) => void;
  category: string; setCategory: (value: string) => void;
  isCustomCategory: boolean; setIsCustomCategory: (value: boolean) => void;
  customCategoryName: string; setCustomCategoryName: (value: string) => void;
  choices: CategoryChoices;
  description: string; setDescription: (value: string) => void;
  date: string; setDate: (value: string) => void;
  currency: 'ARS' | 'USD'; setCurrency: (value: 'ARS' | 'USD') => void;
  rateType: Rate; setRateType: (value: Rate) => void;
  customRate: string; setCustomRate: (value: string) => void;
  exchangeRate: number; isFetchingRate: boolean;
  usdInput: string; setUsdInput: (value: string) => void;
  isRecurring: boolean; setIsRecurring: (value: boolean) => void;
  recurringMode: 'forever' | 'installments'; setRecurringMode: (value: 'forever' | 'installments') => void;
  installmentCount: string; setInstallmentCount: (value: string) => void;
  parsedInstallments: number | null;
  editingId: string | null;
  subtracts: boolean; // se está editando un retiro o ajuste que resta
  formatCurrency: (value: number) => string;
  handleSubmit: (event: FormEvent) => void | Promise<void>;
  closeAddSheet: () => void;
  openCategories: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={closeAddSheet}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingId ? 'Editar movimiento' : 'Nuevo movimiento'}
        onClick={(event) => event.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto overflow-x-hidden overscroll-x-none bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
      >
        <div className="sticky top-0 z-10 bg-white dark:bg-zinc-900 px-5 pt-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{editingId ? 'Editar movimiento' : 'Nuevo movimiento'}</h2>
            <button onClick={closeAddSheet} aria-label="Cerrar" className="p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Type Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setType('expense')}
                className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                  type === 'expense' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                }`}
              >
                Gasto
              </button>
              <button
                type="button"
                onClick={() => setType('income')}
                className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                  type === 'income' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                }`}
              >
                Ingreso
              </button>
              <button
                type="button"
                onClick={() => setType('refund')}
                className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                  type === 'refund' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                }`}
              >
                Reembolso
              </button>
              <button
                type="button"
                onClick={() => setType('saving')}
                className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                  type === 'saving' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                }`}
              >
                Ahorro
              </button>
            </div>

            {/* Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Monto</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <span className="text-zinc-500 dark:text-zinc-400 sm:text-sm">$</span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="block w-full pl-7 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                    placeholder="0.00"
                  />
                </div>
                {subtracts && (
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Es un retiro o un ajuste hacia abajo. Poné el monto sin el signo.</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Moneda</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <DollarSign size={16} className="text-zinc-400 dark:text-zinc-500" />
                  </div>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as 'ARS' | 'USD')}
                    className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none appearance-none"
                  >
                    <option value="ARS">ARS (Pesos)</option>
                    <option value="USD">USD (Dólares)</option>
                  </select>
                </div>
              </div>
            </div>

            {editingId && type === 'saving' && currency === 'ARS' && (
              <div>
                <label htmlFor="movement-usd" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">¿Eran dólares? ¿Cuántos? (opcional)</label>
                <input
                  id="movement-usd"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={usdInput}
                  onChange={(e) => setUsdInput(e.target.value)}
                  className="block w-full px-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 outline-none"
                  placeholder="US$"
                />
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">El monto en pesos no cambia.</p>
              </div>
            )}

            {currency === 'USD' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRateType('blue')}
                    className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold rounded-lg transition-all ${
                      rateType === 'blue' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Blue
                  </button>
                  <button
                    type="button"
                    onClick={() => setRateType('mep')}
                    className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold rounded-lg transition-all ${
                      rateType === 'mep' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    MEP
                  </button>
                  <button
                    type="button"
                    onClick={() => setRateType('custom')}
                    className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold rounded-lg transition-all ${
                      rateType === 'custom' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Propio
                  </button>
                </div>

                {rateType === 'custom' ? (
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Edit2 size={14} className="text-zinc-400 dark:text-zinc-500" />
                    </div>
                    <input
                      type="number"
                      value={customRate}
                      onChange={(e) => setCustomRate(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 outline-none text-sm"
                      placeholder="Tipo de cambio acordado"
                    />
                  </div>
                ) : (
                  <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-xl border border-blue-100 dark:border-blue-800/50 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 text-sm">
                      <RefreshCw size={14} className={isFetchingRate ? 'animate-spin' : ''} />
                      <span>Cambio {rateType === 'blue' ? 'Blue' : 'MEP'}: <strong>{formatCurrency(exchangeRate)}</strong></span>
                    </div>
                    <div className="text-blue-700 dark:text-blue-300 text-sm font-medium">
                      Total: {formatCurrency(Number(amount) * exchangeRate)}
                    </div>
                  </div>
                )}
                
                {rateType === 'custom' && Number(amount) > 0 && Number(customRate) > 0 && (
                  <div className="px-3 py-1 text-xs text-zinc-500 dark:text-zinc-400 flex justify-between bg-zinc-50 dark:bg-zinc-800/50 rounded-lg">
                    <span>Total convertido:</span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">{formatCurrency(Number(amount) * Number(customRate))}</span>
                  </div>
                )}
              </div>
            )}

            {/* Category */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">Categoría</label>
                <button type="button" onClick={openCategories} className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline">Mis categorías</button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Tag size={16} className="text-zinc-400 dark:text-zinc-500" />
                </div>
                {isCustomCategory ? (
                  <div className="flex items-center">
                    <input
                      type="text"
                      required
                      value={customCategoryName}
                      onChange={(e) => setCustomCategoryName(e.target.value)}
                      className="block w-full pl-10 pr-10 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                      placeholder="Escribe tu categoría..."
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomCategory(false);
                        setCustomCategoryName('');
                        setCategory(firstCategory(type, choices));
                      }}
                      className="absolute right-2 p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <select
                    value={category}
                    onChange={(e) => {
                      if (e.target.value === 'custom_new') {
                        setIsCustomCategory(true);
                      } else {
                        setCategory(e.target.value);
                      }
                    }}
                    className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none appearance-none"
                  >
                    {/* Una oculta o un ajuste que se está editando: se muestra igual, para no cambiarla sin querer. */}
                    {!choices.basic.includes(category) && !choices.own.includes(category) && <option value={category}>{category}</option>}
                    <optgroup label="Básicas">
                      {choices.basic.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                    </optgroup>
                    {choices.own.length > 0 && (
                      <optgroup label="Tus categorías">
                        {choices.own.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                      </optgroup>
                    )}
                    <option value="custom_new" className="font-semibold text-zinc-900 dark:text-zinc-100">
                      + Agregar personalizada...
                    </option>
                  </select>
                )}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Descripción (Opcional)</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <AlignLeft size={16} className="text-zinc-400 dark:text-zinc-500" />
                </div>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                  placeholder="Ej. Cena con amigos"
                />
              </div>
            </div>

            {/* Date */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Fecha</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Calendar size={16} className="text-zinc-400 dark:text-zinc-500" />
                </div>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                />
              </div>
            </div>

            {!editingId && (
              <div className="mt-2 space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="recurring"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:checked:bg-zinc-100"
                  />
                  <label htmlFor="recurring" className="text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    Hacer recurrente (mensual)
                  </label>
                </div>

                {isRecurring && (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 space-y-3">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg" role="radiogroup" aria-label="Duración">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={recurringMode === 'forever'}
                        onClick={() => setRecurringMode('forever')}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                          recurringMode === 'forever' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        Todos los meses
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={recurringMode === 'installments'}
                        onClick={() => setRecurringMode('installments')}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                          recurringMode === 'installments' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        En cuotas
                      </button>
                    </div>

                    {recurringMode === 'installments' && (
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Cantidad de cuotas
                        <input
                          type="number"
                          inputMode="numeric"
                          min={2}
                          max={120}
                          step={1}
                          value={installmentCount}
                          onChange={(e) => setInstallmentCount(e.target.value)}
                          className="mt-1 block w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
                        />
                      </label>
                    )}

                    <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                      {recurringMode === 'installments'
                        ? parsedInstallments
                          ? `El monto es por cuota. Esta carga es la cuota 1 de ${parsedInstallments}; las otras ${parsedInstallments - 1} se agregan el día ${dayFromIsoDate(date) || '—'} de cada mes y después se termina sola. Si la fecha es de un mes anterior, también se cargan las cuotas que ya pasaron.`
                          : 'Poné entre 2 y 120 cuotas.'
                        : `Se agrega el día ${dayFromIsoDate(date) || '—'} de cada mes hasta que lo finalices.`}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 text-white py-3 px-4 rounded-xl hover:bg-emerald-700 transition-colors font-semibold mt-2"
              >
                {editingId ? <RefreshCw size={18} /> : <Plus size={18} />}
                {editingId ? 'Guardar cambios' : 'Agregar'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={closeAddSheet}
                  className="flex items-center justify-center gap-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 py-3 px-4 rounded-xl hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors font-medium mt-2"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
