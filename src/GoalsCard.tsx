import { useState, type FormEvent } from 'react';
import { Flag, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Transaction } from './categories';
import { MAX_GOALS, cleanGoals, goalProgress, savingCategories, type Goal, type Goals } from './goals';
import { formatUsd } from './savings';

const pesos = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);
const money = (value: number, currency: Goal['currency']) => (currency === 'USD' ? formatUsd(value) : pesos(value));

// Tarjeta opcional de Inicio: cuánto falta para cada meta de ahorro.
export default function GoalsCard({ goals, transactions, onSave }: {
  goals: Goals;
  transactions: Transaction[];
  onSave: (goals: Goals) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const progress = goalProgress(goals.items, transactions);

  return (
    <section aria-label="Metas de ahorro" className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Flag size={18} className="shrink-0 text-zinc-500 dark:text-zinc-400" />
          Metas de ahorro
        </h2>
        <button type="button" onClick={() => setEditing(true)} aria-label="Editar metas" title="Editar metas" className="shrink-0 p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          <Pencil size={16} />
        </button>
      </div>

      {progress.length === 0 ? (
        <div className="text-sm text-zinc-500 dark:text-zinc-400">
          <p>Poné un nombre y un monto, y mirá cuánto te falta.</p>
          <button type="button" onClick={() => setEditing(true)} className="mt-3 rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-violet-700">
            Agregar una meta
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {progress.map((goal) => (
            <li key={goal.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{goal.name}</span>
                <span className="shrink-0 tabular-nums text-zinc-700 dark:text-zinc-300">
                  {money(goal.saved, goal.currency)}
                  <span className="text-zinc-400 dark:text-zinc-500"> de {money(goal.target, goal.currency)}</span>
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`Meta ${goal.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.floor(goal.share * 100)}
                className="mt-1.5 h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
              >
                <div className={`h-full rounded-full ${goal.left === 0 ? 'bg-emerald-500' : 'bg-violet-500'}`} style={{ width: `${goal.share * 100}%` }} />
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {goal.left === 0 ? '¡Llegaste a la meta!' : `${Math.floor(goal.share * 100)}% · faltan ${money(goal.left, goal.currency)}`}
                {goal.category && ` · ${goal.category}`}
              </p>
            </li>
          ))}
        </ul>
      )}

      {editing && <GoalsEditor goals={goals} categories={savingCategories(transactions)} onClose={() => setEditing(false)} onSave={onSave} />}
    </section>
  );
}

type Draft = Omit<Goal, 'target'> & { target: string };
const field = 'w-full min-w-0 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100';
const emptyDraft = (): Draft => ({ id: crypto.randomUUID(), name: '', target: '', currency: 'ARS', category: '' });

function GoalsEditor({ goals, categories, onClose, onSave }: {
  goals: Goals;
  categories: string[];
  onClose: () => void;
  onSave: (goals: Goals) => Promise<boolean>;
}) {
  const [drafts, setDrafts] = useState<Draft[]>(() => (goals.items.length ? goals.items.map((goal) => ({ ...goal, target: String(goal.target) })) : [emptyDraft()]));
  const [busy, setBusy] = useState(false);
  const change = (id: string, patch: Partial<Draft>) => setDrafts((list) => list.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));

  const save = async (next: Goals) => {
    setBusy(true);
    const ok = await onSave(next);
    setBusy(false);
    if (ok) onClose();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(cleanGoals({ enabled: true, items: drafts }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Editar metas de ahorro"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto overflow-x-hidden overscroll-x-none bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Metas de ahorro</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"><X size={20} /></button>
        </div>

        {drafts.map((draft, index) => {
          const n = index + 1;
          const options = draft.category && !categories.includes(draft.category) ? [...categories, draft.category] : categories;
          return (
            <fieldset key={draft.id} className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
              <div className="flex gap-2">
                <input required maxLength={60} value={draft.name} onChange={(event) => change(draft.id, { name: event.target.value })} placeholder="Vacaciones" aria-label={`Nombre de la meta ${n}`} className={field} />
                <button type="button" onClick={() => setDrafts((list) => list.filter((item) => item.id !== draft.id))} aria-label={`Quitar la meta ${n}`} className="shrink-0 p-2 rounded-xl text-zinc-400 hover:text-rose-600">
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="flex gap-2">
                <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={draft.target} onChange={(event) => change(draft.id, { target: event.target.value })} placeholder="Monto" aria-label={`Monto de la meta ${n}`} className={field} />
                <select value={draft.currency} onChange={(event) => change(draft.id, { currency: event.target.value as Goal['currency'] })} aria-label={`Moneda de la meta ${n}`} className={`${field} max-w-28`}>
                  <option value="ARS">Pesos</option>
                  <option value="USD">Dólares</option>
                </select>
              </div>
              <select value={draft.category} onChange={(event) => change(draft.id, { category: event.target.value })} aria-label={`Qué cuenta para la meta ${n}`} className={field}>
                <option value="">Cuenta todo lo ahorrado en esa moneda</option>
                {options.map((name) => <option key={name} value={name}>Solo la categoría {name}</option>)}
              </select>
            </fieldset>
          );
        })}

        {drafts.length < MAX_GOALS && (
          <button type="button" onClick={() => setDrafts((list) => [...list, emptyDraft()])} className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 dark:text-violet-300">
            <Plus size={16} />
            Agregar otra meta
          </button>
        )}

        <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <button type="button" disabled={busy} onClick={() => void save({ enabled: false, items: goals.items })} className="mr-auto text-xs font-medium text-zinc-500 underline hover:text-zinc-800 dark:hover:text-zinc-200">
            Desactivar metas
          </button>
          <button type="submit" disabled={busy} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40">Guardar</button>
        </div>
      </form>
    </div>
  );
}
