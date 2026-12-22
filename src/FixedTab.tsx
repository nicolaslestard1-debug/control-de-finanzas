import { LazySection, lazyRetry } from './LazySection';
import type { RecurringRule, RuleEdit } from './recurring';
import type { RecurringSuggestion } from './recurringSuggestions';
import UpcomingPaymentsCard from './UpcomingPaymentsCard';

export const loadRecurringRules = () => import('./RecurringRulesCard').then((m) => ({ default: m.RecurringRulesCard }));
export const loadSuggestedFixed = () => import('./SuggestedFixedCard');
const RecurringRulesCard = lazyRetry(loadRecurringRules);
const SuggestedFixedCard = lazyRetry(loadSuggestedFixed);

// La sección Fijos: sugerencias, próximos pagos y la lista de reglas.
export function FixedTab({ suggestions, nextMonthLabel, onAddSuggestion, onDismissSuggestion, rules, confirmEndRuleId, onAskEnd, onEnd, showEnded, onToggleEnded, onSave, categoryOptions, formatCurrency }: {
  suggestions: RecurringSuggestion[];
  nextMonthLabel: string;
  onAddSuggestion: (suggestion: RecurringSuggestion) => Promise<void>;
  onDismissSuggestion: (suggestion: RecurringSuggestion) => Promise<void>;
  rules: RecurringRule[];
  confirmEndRuleId: string | null;
  onAskEnd: (id: string | null) => void;
  onEnd: (rule: RecurringRule) => Promise<void>;
  showEnded: boolean;
  onToggleEnded: () => void;
  onSave: (rule: RecurringRule, edit: RuleEdit) => Promise<string | null>;
  categoryOptions: (ruleType: string) => string[];
  formatCurrency: (value: number) => string;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <LazySection quiet>
        <SuggestedFixedCard
          suggestions={suggestions}
          nextMonthLabel={nextMonthLabel}
          formatCurrency={formatCurrency}
          onAdd={onAddSuggestion}
          onDismiss={onDismissSuggestion}
        />
      </LazySection>
      <UpcomingPaymentsCard rules={rules} formatCurrency={formatCurrency} />

      <LazySection>
        <RecurringRulesCard
          rules={rules}
          confirmEndRuleId={confirmEndRuleId}
          onAskEnd={onAskEnd}
          onEnd={onEnd}
          showEnded={showEnded}
          onToggleEnded={onToggleEnded}
          formatCurrency={formatCurrency}
          categoryOptions={categoryOptions}
          onSave={onSave}
        />
      </LazySection>

    </div>
  );
}
