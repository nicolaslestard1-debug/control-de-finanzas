import React from 'react';
import { Edit2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TransactionType } from './categories';

const STAT_ACCENTS: Record<TransactionType, { chip: string; ring: string }> = {
    saving: { chip: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300', ring: 'ring-violet-500/70' },
    income: { chip: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', ring: 'ring-emerald-500/70' },
    expense: { chip: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', ring: 'ring-rose-500/70' },
    refund: { chip: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300', ring: 'ring-sky-500/70' },
  };

export interface StatCardProps {
  kind: TransactionType;
  label: string;
  icon: LucideIcon;
  value: number;
  hint: string;
  extra?: string[]; // más líneas, por ejemplo el total acumulado
  adjust?: { editing: boolean; title: string; start: () => void; input: React.ReactNode };
  action?: { label: string; title: string; run: () => void };
  expandedBox: TransactionType | 'balance' | null;
  setExpandedBox: (k: TransactionType | 'balance' | null) => void;
  formatCurrency: (value: number) => string;
}

export function StatCard({ kind, label, icon: Icon, value, hint, extra, adjust, action, expandedBox, setExpandedBox, formatCurrency }: StatCardProps) {
    const selected = expandedBox === kind;
    const accent = STAT_ACCENTS[kind];
    const toggle = () => {
      if (adjust?.editing) return;
      setExpandedBox(selected ? null : kind);
    };
    return (
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`${label}: ver detalle por categoría`}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        }}
        className={`group relative min-w-0 rounded-3xl p-4 sm:p-5 bg-white dark:bg-zinc-900 border shadow-[0_1px_3px_rgba(16,24,40,0.06)] transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
          selected
            ? `border-transparent ring-2 ${accent.ring}`
            : 'border-zinc-200/70 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${accent.chip}`}>
              <Icon size={16} />
            </span>
            <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 truncate">{label}</p>
          </div>
          {adjust && !adjust.editing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                adjust.start();
              }}
              title={adjust.title}
              aria-label={adjust.title}
              className="shrink-0 flex items-center gap-1 rounded-lg px-1.5 sm:px-2 py-1 text-xs font-medium text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Edit2 size={13} />
              <span className="hidden sm:inline">Ajustar</span>
            </button>
          )}
        </div>
        {adjust?.editing ? (
          <div onClick={(e) => e.stopPropagation()}>{adjust.input}</div>
        ) : (
          <p className="mt-3 text-lg sm:text-2xl font-semibold tracking-tight tabular-nums truncate text-zinc-900 dark:text-zinc-50">
            {formatCurrency(value)}
          </p>
        )}
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{hint}</p>
          {action && !adjust?.editing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                action.run();
              }}
              aria-label={action.title}
              className="shrink-0 -my-1 rounded-lg px-2 py-1 text-xs font-medium text-violet-700 bg-violet-50 hover:bg-violet-100 dark:text-violet-300 dark:bg-violet-500/15 dark:hover:bg-violet-500/25"
            >
              {action.label}
            </button>
          )}
        </div>
        {extra?.map((line) => <p key={line} className="mt-1 text-xs font-medium text-violet-700 dark:text-violet-300 tabular-nums">{line}</p>)}
      </div>
    );
}
