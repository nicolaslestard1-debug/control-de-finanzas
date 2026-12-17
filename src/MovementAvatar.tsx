import { useMemo } from 'react';
import type { TransactionType } from './categories';
import { getMovementIcon, prefersDarkGlyph } from './movementIcon';

// Soft tint behind the emoji, so the movement type still reads at a glance.
const TYPE_TINT: Record<TransactionType, string> = {
  expense: 'bg-rose-100 dark:bg-rose-500/15',
  income: 'bg-emerald-100 dark:bg-emerald-500/15',
  saving: 'bg-violet-100 dark:bg-violet-500/15',
  refund: 'bg-sky-100 dark:bg-sky-500/15',
};

const BASE = 'w-9 h-9 sm:w-11 sm:h-11 rounded-full flex-shrink-0 flex items-center justify-center select-none';

export function MovementAvatar({ type, description, category }: { type: TransactionType; description: string; category: string }) {
  const icon = useMemo(() => getMovementIcon({ type, description, category }), [type, description, category]);

  if (icon.kind === 'emoji') {
    return (
      <div aria-hidden="true" className={`${BASE} ${TYPE_TINT[type] ?? TYPE_TINT.expense} text-lg sm:text-xl leading-none`}>
        {icon.emoji}
      </div>
    );
  }

  const dark = prefersDarkGlyph(icon.hex);
  return (
    <div
      aria-hidden="true"
      title={icon.title}
      style={{ backgroundColor: `#${icon.hex}` }}
      className={`${BASE} ring-1 ring-black/5 dark:ring-white/15 ${dark ? 'text-zinc-900' : 'text-white'}`}
    >
      {icon.kind === 'logo' ? (
        <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] sm:w-5 sm:h-5" fill="currentColor">
          <path d={icon.path} />
        </svg>
      ) : (
        <span className={`font-bold tracking-tight leading-none ${icon.label.length > 2 ? 'text-[10px] sm:text-xs' : 'text-xs sm:text-sm'}`}>
          {icon.label}
        </span>
      )}
    </div>
  );
}
