import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Tags, X } from 'lucide-react';
import { getGroupedCategory, type TransactionType } from './categories';
import { categoryRows, checkName, describeChange, planCategoryChange, type CategoryChange, type CategoryRow, type CategoryState } from './categoryChange';
import { MovementAvatar } from './MovementAvatar';

const TABS: { type: TransactionType; label: string }[] = [
  { type: 'expense', label: 'Gastos' },
  { type: 'income', label: 'Ingresos' },
  { type: 'saving', label: 'Ahorros' },
  { type: 'refund', label: 'Reembolsos' },
];

const field = 'w-full min-w-0 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500';
const primary = 'shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40';
const plainButton = 'shrink-0 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-40';

type Editor = {
  lastChange: CategoryChange | null;
  addCategory: (type: TransactionType, name: string) => Promise<boolean>;
  removeCategory: (type: TransactionType, name: string) => Promise<boolean>;
  setHidden: (type: TransactionType, name: string, hide: boolean) => Promise<boolean>;
  changeCategory: (type: TransactionType, from: string, to: string) => Promise<boolean>;
  undoLast: () => Promise<boolean>;
};

// "Mis categorías": las básicas y las propias, con todo lo que se puede hacer con cada una.
export function CategoriesDialog({ initialType, state, blocked, editor, onClose }: {
  initialType: TransactionType;
  state: CategoryState;
  blocked: string | null; // por qué no se puede cambiar nada ahora (sin conexión, cargando)
  editor: Editor;
  onClose: () => void;
}) {
  const [type, setType] = useState(initialType);
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string; merge: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = busy || !!blocked;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || busy) return;
      if (pending) setPending(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const rows = categoryRows(state, type);
  const visible = rows.filter((row) => !row.hidden);
  const sections = [
    { title: 'Tus categorías', rows: visible.filter((row) => !row.basic) },
    { title: 'Básicas', rows: visible.filter((row) => row.basic) },
    { title: 'Ocultas', rows: rows.filter((row) => row.hidden) },
  ];

  const run = async (work: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await work();
    setBusy(false);
    return ok;
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const checked = checkName(rows, newName);
    if ('error' in checked) return setMessage(checked.error);
    if (checked.existing) return setMessage(`Ya tenés «${checked.existing}».`);
    if (await run(() => editor.addCategory(type, checked.name))) {
      setNewName('');
      setMessage(`Agregaste «${checked.name}».`);
    }
  };

  const confirm = async () => {
    if (!pending) return;
    if (await run(() => editor.changeCategory(type, pending.from, pending.to))) {
      setPending(null);
      setOpen(null);
      setMessage(null);
    }
  };

  const preview = pending && planCategoryChange(state, type, pending.from, pending.to);
  const last = editor.lastChange;

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mis categorías"
        onClick={(event) => event.stopPropagation()}
        className="w-full sm:max-w-lg h-[92vh] sm:h-[85vh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 pt-4 pb-3 border-b border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold flex items-center gap-2"><Tags size={20} className="text-emerald-600 dark:text-emerald-400" />Mis categorías</h2>
            <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar" className="p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"><X size={20} /></button>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800" role="group" aria-label="Tipo de categoría">
            {TABS.map((tab) => (
              <button
                key={tab.type}
                type="button"
                disabled={busy}
                aria-pressed={type === tab.type}
                onClick={() => { setType(tab.type); setOpen(null); setPending(null); setMessage(null); }}
                className={`rounded-lg py-1.5 text-xs sm:text-sm font-medium ${type === tab.type ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-sm' : 'text-zinc-500 dark:text-zinc-400'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-5">
          {blocked && <p role="status" className="rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">{blocked}</p>}
          {last && (
            <div role="status" className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200">
              <span>«{last.from}» ahora es «{last.to}»: {describeChange(last)}.</span>
              <button type="button" disabled={locked} onClick={() => void run(editor.undoLast)} className="shrink-0 font-semibold underline underline-offset-2">Deshacer</button>
            </div>
          )}

          <form onSubmit={add} className="space-y-1.5">
            <div className="flex gap-2">
              <input value={newName} onChange={(event) => { setNewName(event.target.value); setMessage(null); }} placeholder="Nueva categoría" aria-label="Nueva categoría" className={field} />
              <button type="submit" disabled={locked || !newName.trim()} className={primary}>Agregar</button>
            </div>
            {message && <p role="status" className="text-xs text-zinc-500 dark:text-zinc-400">{message}</p>}
          </form>

          {sections.map(({ title, rows: list }) => (list.length > 0 || title === 'Tus categorías') && (
            <section key={title} aria-label={title}>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{title}</h3>
              {list.length === 0 && <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">Todavía no agregaste ninguna.</p>}
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {list.map((row) => (
                  <li key={row.name}>
                    <button
                      type="button"
                      aria-expanded={open === row.name}
                      disabled={busy}
                      onClick={() => { setOpen(open === row.name ? null : row.name); setPending(null); }}
                      className="w-full flex items-center gap-3 py-2.5 text-left"
                    >
                      <MovementAvatar type={type} description="" category={row.name} />
                      <span className="flex-1 min-w-0">
                        <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{row.name}</span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400">{usage(row, type)}</span>
                      </span>
                      <ChevronDown size={16} className={`shrink-0 text-zinc-400 transition-transform ${open === row.name ? 'rotate-180' : ''}`} />
                    </button>
                    {open === row.name && (
                      <RowActions
                        row={row}
                        rows={rows}
                        locked={locked}
                        onChange={(to, merge) => setPending({ from: row.name, to, merge })}
                        onHide={(hide) => void run(() => editor.setHidden(type, row.name, hide))}
                        onRemove={() => void run(() => editor.removeCategory(type, row.name))}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {pending && preview && (
          <div role="alertdialog" aria-label="Confirmar cambio" className="border-t border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3">
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              {pending.merge ? <>Vas a juntar <strong>{pending.from}</strong> con <strong>{pending.to}</strong>.</> : <><strong>{pending.from}</strong> pasa a llamarse <strong>{pending.to}</strong>.</>}{' '}
              Cambia: {describeChange(preview)}.
              {preview.budget && ` El límite de «${preview.budget.to}» queda en $ ${(preview.budget.fromLimit + (preview.budget.toLimit ?? 0)).toLocaleString('es-AR')}.`}
              {' '}Los montos y las fechas no se tocan.
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Lo podés deshacer desde esta pantalla mientras no recargues la app ni hagas otro cambio.</p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setPending(null)} className={plainButton}>Cancelar</button>
              <button type="button" disabled={locked} onClick={() => void confirm()} className={primary}>{busy ? 'Guardando…' : pending.merge ? 'Juntar' : 'Cambiar nombre'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function usage(row: CategoryRow, type: TransactionType): string {
  const parts = [`${row.count} ${row.count === 1 ? 'movimiento' : 'movimientos'}`];
  if (row.rules > 0) parts.push(`${row.rules} ${row.rules === 1 ? 'Fijo' : 'Fijos'}`);
  const group = getGroupedCategory(row.name, type);
  if (group !== row.name) parts.push(`en los gráficos suma en ${group}`);
  return parts.join(' · ');
}

function RowActions({ row, rows, locked, onChange, onHide, onRemove }: {
  row: CategoryRow;
  rows: CategoryRow[];
  locked: boolean;
  onChange: (to: string, merge: boolean) => void;
  onHide: (hide: boolean) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(row.name);
  const [target, setTarget] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inUse = row.count + row.rules + row.goals > 0;

  const rename = (event: FormEvent) => {
    event.preventDefault();
    const checked = checkName(rows.filter((other) => other.name !== row.name), name);
    if ('error' in checked) return setError(checked.error);
    // Si el nombre ya es de otra categoría, no quedan dos iguales: se juntan.
    onChange(checked.existing ?? checked.name, !!checked.existing);
  };

  return (
    <div className="pb-4 pl-12 sm:pl-14 space-y-2">
      {!row.basic && (
        <form onSubmit={rename} className="flex gap-2">
          <input value={name} onChange={(event) => { setName(event.target.value); setError(null); }} aria-label={`Nuevo nombre para ${row.name}`} className={field} />
          <button type="submit" disabled={locked || !name.trim() || name.trim() === row.name} className={plainButton}>Renombrar</button>
        </form>
      )}
      {error && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      {inUse && (
        <div className="flex gap-2">
          <select value={target} onChange={(event) => setTarget(event.target.value)} aria-label={`Juntar ${row.name} con`} className={field}>
            <option value="">Juntar con…</option>
            {rows.filter((other) => other.name !== row.name && !other.hidden).map((other) => <option key={other.name} value={other.name}>{other.name}</option>)}
          </select>
          <button type="button" disabled={locked || !target} onClick={() => onChange(target, true)} className={plainButton}>Juntar</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {row.name !== 'Otros' && (
          <button type="button" disabled={locked} onClick={() => onHide(!row.hidden)} className={plainButton}>{row.hidden ? 'Volver a mostrar' : 'Ocultar'}</button>
        )}
        {!row.basic && !inUse && <button type="button" disabled={locked} onClick={onRemove} className={plainButton}>Eliminar</button>}
      </div>
      {!row.hidden && row.name !== 'Otros' && <p className="text-xs text-zinc-500 dark:text-zinc-400">Al ocultarla no aparece para elegir, pero sus movimientos quedan igual.</p>}
    </div>
  );
}
