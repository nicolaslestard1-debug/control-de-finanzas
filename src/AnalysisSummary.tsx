import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { percentChange, type PeriodTotals } from './analysisStats';

type Key = keyof PeriodTotals;

// Whole pesos here: the cents don't change the picture and big amounts fit on a phone.
const wholePesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

// For Gastos going up is bad news; for the rest going up is good news.
const ITEMS: { key: Key; label: string; dot: string; upIsGood: boolean }[] = [
  { key: 'income', label: 'Ingresos', dot: 'bg-emerald-500', upIsGood: true },
  { key: 'expense', label: 'Gastos', dot: 'bg-rose-500', upIsGood: false },
  { key: 'saving', label: 'Ahorros', dot: 'bg-violet-500', upIsGood: true },
  { key: 'balance', label: 'Disponible', dot: 'bg-sky-500', upIsGood: true },
];

function Change({ current, previous, upIsGood, label }: { current: number; previous: number; upIsGood: boolean; label: string }) {
  const change = percentChange(current, previous);
  if (change === null) {
    return <p className="text-xs text-zinc-400 dark:text-zinc-500">Sin datos para comparar</p>;
  }
  const rounded = Math.round(change);
  if (rounded === 0) {
    return (
      <p className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
        <Minus size={14} className="shrink-0" />
        <span>Sin cambios {label}</span>
      </p>
    );
  }
  const up = rounded > 0;
  const good = up === upIsGood;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const shown = Math.abs(rounded) > 999 ? '+999' : `${up ? '+' : '−'}${Math.abs(rounded)}`;
  return (
    <p className="flex items-center gap-1 text-xs min-w-0">
      <span
        className={`inline-flex items-center gap-0.5 font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
          good
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
            : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
        }`}
      >
        <Icon size={13} />
        {shown}%
      </span>
      <span className="text-zinc-500 dark:text-zinc-400 truncate">{label}</span>
    </p>
  );
}

export function AnalysisSummary({
  current,
  previous,
  compareLabel,
}: {
  current: PeriodTotals;
  previous: PeriodTotals | null;
  compareLabel: string;
}) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {ITEMS.map(({ key, label, dot, upIsGood }) => (
        <div
          key={key}
          className="bg-white dark:bg-zinc-900 rounded-2xl sm:rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-4 sm:p-5 min-w-0"
        >
          <p className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
            <span className={`w-2 h-2 rounded-full ${dot}`} aria-hidden="true" />
            {label}
          </p>
          <p className="mt-2 text-lg sm:text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50 truncate">
            {wholePesos.format(current[key])}
          </p>
          <div className="mt-2 min-h-5">
            {previous ? (
              <Change current={current[key]} previous={previous[key]} upIsGood={upIsGood} label={compareLabel} />
            ) : (
              <p className="text-xs text-zinc-400 dark:text-zinc-500">{compareLabel}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
