import { useState } from 'react';
import { RefreshCcw, Edit2, ChevronDown } from 'lucide-react';
import { formatDayShort, formatMonthShort, hasInstallments, isRuleActive, lastInstallmentMonth, MAX_INSTALLMENTS, ruleGroupKey, nextChargeDate, type RecurringRule, type RuleEdit } from './recurring';

export function RecurringRulesCard({
  rules,
  confirmEndRuleId,
  onAskEnd,
  onEnd,
  showEnded,
  onToggleEnded,
  formatCurrency,
  categoryOptions,
  onSave,
}: {
  rules: RecurringRule[];
  confirmEndRuleId: string | null;
  onAskEnd: (id: string | null) => void;
  onEnd: (rule: RecurringRule) => void;
  showEnded: boolean;
  onToggleEnded: () => void;
  formatCurrency: (value: number) => string;
  categoryOptions: (type: string) => string[];
  onSave: (rule: RecurringRule, edit: RuleEdit) => Promise<string | null>;
}) {
  const now = new Date();
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [edit, setEdit] = useState<RuleEdit>({ description: '', amount: '', category: '', dayOfMonth: '', totalCount: '' });
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const startEdit = (rule: RecurringRule) => {
    onAskEnd(null);
    setEditError(null);
    setEditingRuleId(rule.id);
    setEdit({
      description: rule.description || '',
      amount: String(Number(rule.amount) || ''),
      category: rule.category || '',
      dayOfMonth: String(rule.dayOfMonth || ''),
      totalCount: hasInstallments(rule) ? String(rule.totalCount) : '',
    });
  };

  const saveEdit = async (rule: RecurringRule) => {
    setSaving(true);
    const error = await onSave(rule, edit);
    setSaving(false);
    if (error) {
      setEditError(error);
      return;
    }
    setEditingRuleId(null);
  };

  const inputClass = 'w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100';
  const labelClass = 'block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1';
  const byName = (a: RecurringRule, b: RecurringRule) => (a.description || '').localeCompare(b.description || '');
  const active = rules.filter(isRuleActive).sort(byName);
  const ended = rules.filter((rule) => !isRuleActive(rule)).sort(byName);
  const ruleGroups = (
    [
      { key: 'income', label: 'Ingresos' },
      { key: 'expense', label: 'Gastos' },
      { key: 'saving', label: 'Ahorros' },
    ] as const
  )
    .map((group) => {
      const groupRules = active.filter((rule) => ruleGroupKey(rule.type) === group.key);
      return { ...group, rules: groupRules, total: groupRules.reduce((sum, rule) => sum + (Number(rule.amount) || 0), 0) };
    })
    .filter((group) => group.rules.length > 0);

  const amountText = (rule: RecurringRule) => {
    const sign = rule.type === 'income' || rule.type === 'refund' ? '+' : '-';
    const color = rule.type === 'income' || rule.type === 'refund' ? 'text-emerald-600 dark:text-emerald-400' : rule.type === 'saving' ? 'text-violet-600 dark:text-violet-400' : 'text-rose-600 dark:text-rose-400';
    return <span className={`text-sm font-semibold whitespace-nowrap ${color}`}>{sign}{formatCurrency(Number(rule.amount) || 0)}</span>;
  };

  const scheduleText = (rule: RecurringRule) => {
    if (hasInstallments(rule)) {
      const lastMonth = lastInstallmentMonth(rule);
      return `Cuota ${rule.generatedCount ?? 1} de ${rule.totalCount}${lastMonth ? ` · última en ${formatMonthShort(lastMonth)}` : ''}`;
    }
    return `El ${rule.dayOfMonth} de cada mes`;
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-6">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <RefreshCcw size={18} className="text-zinc-500 dark:text-zinc-400" />
          Automáticos mensuales
        </h2>
        {active.length > 0 && (
          <span className="shrink-0 whitespace-nowrap text-xs font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded-full">
            {active.length} {active.length === 1 ? 'activo' : 'activos'}
          </span>
        )}
      </div>

      {active.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          No tenés movimientos automáticos activos. Para crear uno, marcá «Hacer recurrente» al cargar un movimiento.
        </p>
      ) : (
        <div className="space-y-5">
          {ruleGroups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{group.label}</h3>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">{formatCurrency(group.total)} por mes</span>
              </div>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {group.rules.map((rule) => {
                  const next = nextChargeDate(rule, now);
                  if (editingRuleId === rule.id) {
                    const options = categoryOptions(rule.type);
                    const categories = options.includes(rule.category) ? options : [rule.category, ...options];
                    const generated = rule.generatedCount ?? 1;
                    return (
                      <li key={rule.id} className="py-3 first:pt-0 last:pb-0">
                        <form
                          aria-label={`Editar ${rule.description}`}
                          onSubmit={(event) => {
                            event.preventDefault();
                            saveEdit(rule);
                          }}
                          className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 p-3"
                        >
                          <div>
                            <label className={labelClass} htmlFor={`edit-desc-${rule.id}`}>Descripción</label>
                            <input
                              id={`edit-desc-${rule.id}`}
                              type="text"
                              value={edit.description}
                              onChange={(event) => setEdit({ ...edit, description: event.target.value })}
                              className={inputClass}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className={labelClass} htmlFor={`edit-amount-${rule.id}`}>Monto (ARS)</label>
                              <input
                                id={`edit-amount-${rule.id}`}
                                type="number"
                                step="0.01"
                                min="0"
                                inputMode="decimal"
                                value={edit.amount}
                                onChange={(event) => setEdit({ ...edit, amount: event.target.value })}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className={labelClass} htmlFor={`edit-day-${rule.id}`}>Día del mes</label>
                              <input
                                id={`edit-day-${rule.id}`}
                                type="number"
                                min="1"
                                max="31"
                                inputMode="numeric"
                                value={edit.dayOfMonth}
                                onChange={(event) => setEdit({ ...edit, dayOfMonth: event.target.value })}
                                className={inputClass}
                              />
                            </div>
                          </div>
                          <div>
                            <label className={labelClass} htmlFor={`edit-cat-${rule.id}`}>Categoría</label>
                            <select
                              id={`edit-cat-${rule.id}`}
                              value={edit.category}
                              onChange={(event) => setEdit({ ...edit, category: event.target.value })}
                              className={inputClass}
                            >
                              {categories.map((option) => (
                                <option key={option} value={option}>{option}</option>
                              ))}
                            </select>
                          </div>
                          {hasInstallments(rule) && (
                            <div>
                              <label className={labelClass} htmlFor={`edit-total-${rule.id}`}>Cantidad de cuotas</label>
                              <input
                                id={`edit-total-${rule.id}`}
                                type="number"
                                min={Math.max(2, generated)}
                                max={MAX_INSTALLMENTS}
                                inputMode="numeric"
                                value={edit.totalCount}
                                onChange={(event) => setEdit({ ...edit, totalCount: event.target.value })}
                                className={inputClass}
                              />
                              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Ya se cargaron {generated}.</p>
                            </div>
                          )}
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Se aplica desde la próxima carga{next ? ` (${formatDayShort(next)})` : ''}. Lo que ya se cargó no cambia.
                          </p>
                          {editError && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{editError}</p>}
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingRuleId(null)}
                              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              disabled={saving}
                              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-50"
                            >
                              {saving ? 'Guardando…' : 'Guardar'}
                            </button>
                          </div>
                        </form>
                      </li>
                    );
                  }
                  return (
                    <li key={rule.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{rule.description}</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">{rule.category} · {scheduleText(rule)}</p>
                          {next && <p className="text-xs text-zinc-500 dark:text-zinc-400">Próximo: {formatDayShort(next)}</p>}
                        </div>
                        {amountText(rule)}
                      </div>
                      <div className="mt-2 flex items-center justify-end gap-2">
                        {confirmEndRuleId === rule.id ? (
                          <>
                            <span className="text-xs text-zinc-600 dark:text-zinc-300 mr-auto">¿Dejar de cargarlo? Lo ya cargado queda.</span>
                            <button
                              type="button"
                              onClick={() => onAskEnd(null)}
                              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200"
                            >
                              No
                            </button>
                            <button
                              type="button"
                              onClick={() => onEnd(rule)}
                              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
                            >
                              Sí, finalizar
                            </button>
                          </>
                        ) : (
                          <>
                          <button
                            type="button"
                            onClick={() => startEdit(rule)}
                            aria-label={`Editar ${rule.description}`}
                            className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200"
                          >
                            <Edit2 size={12} />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRuleId(null);
                              onAskEnd(rule.id);
                            }}
                            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200"
                          >
                            Finalizar
                          </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {ended.length > 0 && (
        <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={onToggleEnded}
            aria-expanded={showEnded}
            className="flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <ChevronDown size={14} className={`transition-transform ${showEnded ? 'rotate-180' : ''}`} />
            {showEnded ? 'Ocultar finalizados' : `Ver finalizados (${ended.length})`}
          </button>
          {showEnded && (
            <ul className="mt-2 space-y-2">
              {ended.map((rule) => (
                <li key={rule.id} className="flex items-start justify-between gap-3 opacity-70">
                  <div className="min-w-0">
                    <p className="text-sm text-zinc-700 dark:text-zinc-300 truncate">{rule.description}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {hasInstallments(rule) && (rule.generatedCount ?? 1) >= (rule.totalCount as number)
                        ? `Terminó · ${rule.totalCount} cuotas`
                        : 'Finalizado'}
                    </p>
                  </div>
                  {amountText(rule)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
