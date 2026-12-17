import { useState } from 'react';
import { CalendarClock, ChevronDown } from 'lucide-react';
import { formatUpcomingDay, isRuleActive, ruleGroupKey, upcomingCharges, type RecurringRule } from './recurring';

const VISIBLE = 5;

export default function UpcomingPaymentsCard({
  rules,
  formatCurrency,
}: {
  rules: RecurringRule[];
  formatCurrency: (value: number) => string;
}) {
  const [showAll, setShowAll] = useState(false);
  const now = new Date();
  const payments = upcomingCharges(rules, now).filter((charge) => ruleGroupKey(charge.rule.type) !== 'income');
  const hasPaymentRules = rules.some((rule) => isRuleActive(rule) && ruleGroupKey(rule.type) !== 'income');
  if (!hasPaymentRules) return null;

  const total = payments.reduce((sum, charge) => sum + (Number(charge.rule.amount) || 0), 0);
  const visible = showAll ? payments : payments.slice(0, VISIBLE);

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <CalendarClock size={18} className="text-zinc-500 dark:text-zinc-400" />
          Próximos pagos
        </h2>
        {payments.length > 0 && (
          <span className="shrink-0 whitespace-nowrap text-xs font-medium text-zinc-500 dark:text-zinc-400">
            30 días · {formatCurrency(total)}
          </span>
        )}
      </div>

      {payments.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No hay pagos automáticos en los próximos 30 días.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {visible.map(({ rule, date, installment }) => {
            const day = formatUpcomingDay(date, now);
            const soon = day === 'Hoy' || day === 'Mañana';
            return (
              <li key={`${rule.id}-${date}`} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{rule.description}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {installment ? `Cuota ${installment.number} de ${installment.total}` : rule.category}
                    {' · '}
                    <span className={soon ? 'font-semibold text-amber-600 dark:text-amber-400' : ''}>{day}</span>
                  </p>
                </div>
                <span
                  className={`text-sm font-semibold whitespace-nowrap ${
                    rule.type === 'saving' ? 'text-violet-600 dark:text-violet-400' : 'text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {formatCurrency(Number(rule.amount) || 0)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {payments.length > VISIBLE && (
        <button
          type="button"
          onClick={() => setShowAll((current) => !current)}
          aria-expanded={showAll}
          className="mt-3 flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
        >
          <ChevronDown size={14} className={`transition-transform ${showAll ? 'rotate-180' : ''}`} />
          {showAll ? 'Ver menos' : `Ver ${payments.length - VISIBLE} más`}
        </button>
      )}
    </div>
  );
}
