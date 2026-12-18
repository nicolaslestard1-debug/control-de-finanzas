import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Target, X } from 'lucide-react';
import type { Transaction } from './categories';
import { localIsoDate } from './dates';
import {
  budgetCategoryOptions,
  budgetProgress,
  cleanLimits,
  daysLeftUntil,
  rangeSpending,
  type BudgetLevel,
  type BudgetLimits,
} from './budgets';
import { NATURAL_CUTOFF, currentCycleKey, cycleRange, rangeCaption, selectionLabel, type Cutoff } from './cycles';

const pesos = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

const BAR: Record<BudgetLevel, string> = {
  ok: 'bg-emerald-500 dark:bg-emerald-400',
  warning: 'bg-amber-500 dark:bg-amber-400',
  over: 'bg-rose-500 dark:bg-rose-400',
};

const NOTE: Record<BudgetLevel, string> = {
  ok: 'text-zinc-500 dark:text-zinc-400',
  warning: 'text-amber-700 dark:text-amber-400',
  over: 'text-rose-700 dark:text-rose-400',
};

// Card on Inicio: how the current month (natural, or the one that starts on payday) is going against each limit.
export default function BudgetsCard({
  limits,
  transactions,
  expenseCategories,
  cutoff = NATURAL_CUTOFF,
  onSave,
}: {
  limits: BudgetLimits;
  transactions: Transaction[];
  expenseCategories: string[];
  cutoff?: Cutoff;
  onSave: (limits: BudgetLimits) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const now = new Date();
  const today = localIsoDate(now);
  const key = currentCycleKey(cutoff, now);
  const { start, end } = cycleRange(key, cutoff);
  const monthName = selectionLabel(key, 1, new Date(Number(key.slice(0, 4)), 0, 1)).toLowerCase();
  const daysLeft = daysLeftUntil(end, now);
  const customCut = cutoff.kind !== 'natural';

  const progress = useMemo(
    () => budgetProgress(limits, rangeSpending(transactions, start, end)),
    // `today` keeps it fresh if the app stays open across midnight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [limits, transactions, start, end, today],
  );

  return (
    <section
      aria-label="Presupuestos del mes"
      className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2 min-w-0">
          <Target size={18} className="shrink-0 text-zinc-500 dark:text-zinc-400" />
          <span className="truncate">Presupuestos de {monthName}</span>
        </h2>
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label="Editar presupuestos"
          title="Editar presupuestos"
          className="shrink-0 p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <Pencil size={16} />
        </button>
      </div>

      {progress.length === 0 ? (
        <div className="text-sm text-zinc-500 dark:text-zinc-400">
          <p>Poné un límite por mes a las categorías que quieras cuidar y te avisamos cuando te acerques.</p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-3 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Poner presupuestos
          </button>
        </div>
      ) : (
        <>
          <ul className="space-y-3.5">
            {progress.map((item) => {
              const left = item.limit - item.spent;
              const note =
                item.level === 'over'
                  ? `Te pasaste ${pesos(-left)}`
                  : item.level === 'warning'
                    ? `Cerca del límite · quedan ${pesos(left)}`
                    : `Quedan ${pesos(left)}`;
              return (
                <li key={item.name} data-level={item.level}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{item.name}</span>
                    <span className="shrink-0 tabular-nums text-zinc-700 dark:text-zinc-300">
                      {pesos(item.spent)}
                      <span className="text-zinc-400 dark:text-zinc-500"> de {pesos(item.limit)}</span>
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
                    role="progressbar"
                    aria-label={`Presupuesto de ${item.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, Math.round(item.share * 100))}
                  >
                    <div
                      className={`h-full rounded-full ${BAR[item.level]}`}
                      style={{ width: `${Math.min(100, Math.max(item.spent > 0 ? 2 : 0, item.share * 100))}%` }}
                    />
                  </div>
                  <p className={`mt-1 text-xs ${NOTE[item.level]}`}>{note}</p>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
            {daysLeft === 0 ? 'Hoy termina el mes.' : daysLeft === 1 ? 'Queda 1 día del mes.' : `Quedan ${daysLeft} días del mes.`}
            {customCut && ` (${rangeCaption(start, end)})`}
          </p>
        </>
      )}

      {editing && (
        <BudgetEditor
          limits={limits}
          options={budgetCategoryOptions(expenseCategories, limits)}
          onClose={() => setEditing(false)}
          onSave={async (next) => {
            const ok = await onSave(next);
            if (ok) setEditing(false);
          }}
        />
      )}
    </section>
  );
}

function BudgetEditor({
  limits,
  options,
  onClose,
  onSave,
}: {
  limits: BudgetLimits;
  options: string[];
  onClose: () => void;
  onSave: (limits: BudgetLimits) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(options.map((name) => [name, limits[name] ? String(limits[name]) : ''])),
  );
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await onSave(cleanLimits(values));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Editar presupuestos"
        onClick={(event) => event.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
      >
        <div className="px-5 pt-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Presupuestos por mes</h2>
            <button onClick={onClose} aria-label="Cerrar" className="p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <X size={20} />
            </button>
          </div>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Dejá vacío para no poner límite.</p>
        </div>
        <form onSubmit={submit} className="flex flex-col min-h-0">
          <div className="overflow-y-auto px-5 py-4 space-y-3">
            {options.map((name) => (
              <label key={name} className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium truncate">{name}</span>
                <div className="relative w-40 shrink-0">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">$</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="any"
                    placeholder="Sin límite"
                    aria-label={`Límite de ${name}`}
                    value={values[name] ?? ''}
                    onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-7 pr-3 py-2 text-sm tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </label>
            ))}
          </div>
          <div className="flex gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
