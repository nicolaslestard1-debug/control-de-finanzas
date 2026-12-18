import { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { MovementAvatar } from './MovementAvatar';
import type { RecurringSuggestion } from './recurringSuggestions';

// Card on Fijos: expenses paid every month that are not Fijos yet.
export default function SuggestedFixedCard({
  suggestions,
  nextMonthLabel,
  formatCurrency,
  onAdd,
  onDismiss,
}: {
  suggestions: RecurringSuggestion[];
  nextMonthLabel: string;
  formatCurrency: (value: number) => string;
  onAdd: (suggestion: RecurringSuggestion) => Promise<void>;
  onDismiss: (suggestion: RecurringSuggestion) => Promise<void>;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  if (suggestions.length === 0) return null;

  const run = async (key: string, action: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await action();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section
      aria-label="Posibles fijos"
      className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6"
    >
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <Lightbulb size={18} className="text-amber-500" />
        Posibles fijos
      </h2>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        Los pagaste varios meses seguidos. Si los agregás, se cargan solos desde {nextMonthLabel}; este mes no se toca.
      </p>

      <ul className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
        {suggestions.map((s) => {
          const busy = busyKey === s.key;
          return (
            <li key={s.key} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <MovementAvatar type="expense" description={s.description} category={s.category} />
                <div className="min-w-0">
                  <p className="font-medium truncate">{s.description}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 sm:truncate">
                    {s.category} · {s.months} meses · cerca del día {s.dayOfMonth}
                  </p>
                </div>
                <span className="ml-auto shrink-0 font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatCurrency(s.amount)}
                </span>
              </div>
              <div className="flex gap-2 sm:shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(s.key, () => onDismiss(s))}
                  aria-label={`No es fijo: ${s.description}`}
                  className="flex-1 sm:flex-none rounded-xl px-3 py-2 text-sm font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-60"
                >
                  No es fijo
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(s.key, () => onAdd(s))}
                  aria-label={`Agregar a Fijos: ${s.description}`}
                  className="flex-1 sm:flex-none rounded-xl px-3 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
                >
                  Agregar a Fijos
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
