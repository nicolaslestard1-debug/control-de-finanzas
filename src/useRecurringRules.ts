import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import type { AppTab } from './AppHeader';
import type { Transaction } from './categories';
import { isLocalUser, readLocal, subscribeLocal, writeLocal } from './localStore';
import type { ShowToast } from './notices';
import { automaticDescription, calendarMonth, chargeDate, dueMonths, hasInstallments, recurringChargeId, ruleEditUpdate, type RecurringRule, type RuleEdit } from './recurring';
import { cleanDismissed, recurringSuggestions, type RecurringSuggestion } from './recurringSuggestions';

const recurringInFlight = new Set<string>();

// Los Fijos: los lee, carga solos los que tocan cada mes, y permite editarlos, terminarlos o crearlos desde una sugerencia.
export function useRecurringRules({ user, isAuthReady, isOnline, activeTab, transactions, dismissedSuggestions, persistSet, persistDelete, showToast }: {
  user: User | null;
  isAuthReady: boolean;
  isOnline: boolean;
  activeTab: AppTab;
  transactions: Transaction[];
  dismissedSuggestions: string[];
  persistSet: (path: string, data: Record<string, unknown>, mode?: 'set' | 'update') => Promise<void>;
  persistDelete: (path: string) => Promise<void>;
  showToast: ShowToast;
}) {
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [confirmEndRuleId, setConfirmEndRuleId] = useState<string | null>(null);

  // Recurring Transactions Processor
  useEffect(() => {
    if (!isAuthReady || !user) {
      setRecurringRules([]);
      return;
    }

    const recurringPath = `users/${user.uid}/recurringTransactions`;

    const chargesFor = (rule: RecurringRule, months: string[]) => {
      const startNumber = (rule.generatedCount ?? 1) + 1;
      return months.map((month, index) => ({
        id: recurringChargeId(rule.id, month),
        data: {
          userId: user.uid,
          type: rule.type,
          amount: rule.amount,
          category: rule.category,
          description: automaticDescription(
            rule.description,
            hasInstallments(rule) ? { number: startNumber + index, total: rule.totalCount as number } : undefined
          ),
          date: chargeDate(month, Number(rule.dayOfMonth)),
          recurringId: rule.id,
          createdAt: serverTimestamp()
        }
      }));
    };

    const ruleUpdate = (rule: RecurringRule, months: string[]): Record<string, unknown> => {
      const update: Record<string, unknown> = { lastProcessedMonth: months[months.length - 1] };
      if (hasInstallments(rule)) {
        const generated = (rule.generatedCount ?? 1) + months.length;
        update.generatedCount = generated;
        if (generated >= (rule.totalCount as number)) {
          update.active = false;
          update.endedAt = new Date().toISOString();
        }
      }
      return update;
    };

    if (isLocalUser(user)) {
      const readRules = () =>
        Object.values(readLocal().recurring).map((row) => ({ ...row, id: String(row.id) })) as RecurringRule[];
      // writeLocal notifies subscribers synchronously, so guard against re-entering.
      let processing = false;
      const runLocal = () => {
        if (processing) return;
        processing = true;
        try {
          const now = new Date();
          for (const rule of readRules()) {
            const months = dueMonths(rule, now);
            if (months.length === 0) continue;
            writeLocal(`${recurringPath}/${rule.id}`, ruleUpdate(rule, months), 'update');
            for (const charge of chargesFor(rule, months)) {
              writeLocal(`users/${user.uid}/transactions/${charge.id}`, charge.data);
            }
          }
        } finally {
          processing = false;
        }
        setRecurringRules(readRules());
      };
      runLocal();
      return subscribeLocal(runLocal);
    }

    const q = query(collection(db, recurringPath));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const rules = snapshot.docs.map((docSnap) => ({ ...docSnap.data(), id: docSnap.id }) as RecurringRule);
      setRecurringRules(rules);

      // Transactions need the server; the effect re-runs when the connection is back.
      if (!navigator.onLine) return;
      rules.forEach((rule) => {
        if (dueMonths(rule, new Date()).length === 0) return;

        const flightKey = `${user.uid}:${rule.id}`;
        if (recurringInFlight.has(flightKey)) return;
        recurringInFlight.add(flightKey);

        const recurringRef = doc(db, recurringPath, rule.id);

        runTransaction(db, async (transaction) => {
          const fresh = await transaction.get(recurringRef);
          if (!fresh.exists()) return;
          const freshRule = { ...fresh.data(), id: rule.id } as RecurringRule;
          const months = dueMonths(freshRule, new Date());
          if (months.length === 0) return;
          for (const charge of chargesFor(freshRule, months)) {
            transaction.set(doc(db, `users/${user.uid}/transactions/${charge.id}`), charge.data);
          }
          transaction.update(recurringRef, ruleUpdate(freshRule, months));
        }).catch((error) => {
          console.error("Error processing recurring transaction", error);
        }).finally(() => {
          recurringInFlight.delete(flightKey);
        });
      });
    }, (error) => {
      console.error("Error fetching recurring transactions", error);
    });

    return () => unsubscribe();
  }, [user, isAuthReady, isOnline]);

  const endRecurringRule = async (rule: RecurringRule) => {
    if (!user) return;
    try {
      await persistSet(
        `users/${user.uid}/recurringTransactions/${rule.id}`,
        { active: false, endedAt: new Date().toISOString() },
        'update'
      );
      setConfirmEndRuleId(null);
      showToast(`«${rule.description}» ya no se va a cargar más. Lo que ya se cargó queda.`, 'info');
    } catch (error) {
      console.error('Error ending recurring rule', error);
      showToast('No se pudo finalizar. Probá de nuevo.', 'error');
    }
  };

  const updateRecurringRule = async (rule: RecurringRule, edit: RuleEdit): Promise<string | null> => {
    if (!user) return 'No hay sesión activa.';
    const result = ruleEditUpdate(rule, edit, new Date());
    if ('error' in result) return result.error;
    try {
      await persistSet(`users/${user.uid}/recurringTransactions/${rule.id}`, result.update, 'update');
      showToast(
        result.update.active === false
          ? `«${result.update.description}» se terminó: ya tiene todas sus cuotas cargadas.`
          : `«${result.update.description}» actualizado. Se aplica desde la próxima carga.`
      );
      return null;
    } catch (error) {
      console.error('Error updating recurring rule', error);
      return 'No se pudo guardar. Probá de nuevo.';
    }
  };

  const fixedSuggestions = useMemo(
    () => (activeTab === 'fixed' ? recurringSuggestions(transactions, recurringRules, dismissedSuggestions) : []),
    [activeTab, transactions, recurringRules, dismissedSuggestions],
  );
  const nextMonthLabel = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString('es-AR', { month: 'long' });
  }, []);

  // Only writes the one suggestions document (the list of "No es fijo").
  const saveDismissed = async (keys: string[]) => {
    if (!user) return;
    await persistSet(`users/${user.uid}/settings/suggestions`, { dismissedRecurring: keys, updatedAt: serverTimestamp() });
  };

  const dismissSuggestion = async (suggestion: RecurringSuggestion) => {
    const previous = dismissedSuggestions;
    try {
      await saveDismissed(cleanDismissed([...previous, suggestion.key]));
      showToast(`Listo, no vamos a sugerir «${suggestion.description}» de nuevo.`, 'info', {
        label: 'Deshacer',
        onClick: () => { void saveDismissed(previous).catch(() => showToast('No se pudo deshacer. Intentá de nuevo.', 'error')); },
      });
    } catch (error) {
      console.error('Dismiss suggestion error', error);
      showToast('No se pudo guardar. Intentá de nuevo.', 'error');
    }
  };

  // Creates a Fijo exactly like ticking "Se repite"; the first automatic charge is next month.
  const addSuggestionAsFixed = async (suggestion: RecurringSuggestion) => {
    if (!user) return;
    const ruleId = crypto.randomUUID();
    const rulePath = `users/${user.uid}/recurringTransactions/${ruleId}`;
    try {
      await persistSet(rulePath, {
        userId: user.uid,
        type: 'expense',
        amount: suggestion.amount,
        category: suggestion.category,
        description: suggestion.description,
        dayOfMonth: suggestion.dayOfMonth,
        lastProcessedMonth: calendarMonth(new Date()),
        active: true,
        createdAt: serverTimestamp(),
      });
      showToast(`«${suggestion.description}» quedó en Fijos. Se carga solo desde ${nextMonthLabel}.`, 'success', {
        label: 'Deshacer',
        onClick: () => { void persistDelete(rulePath).catch(() => showToast('No se pudo deshacer. Intentá de nuevo.', 'error')); },
      });
    } catch (error) {
      console.error('Add suggestion error', error);
      showToast('No se pudo agregar a Fijos. Intentá de nuevo.', 'error');
    }
  };

  return {
    recurringRules, confirmEndRuleId, setConfirmEndRuleId, endRecurringRule, updateRecurringRule,
    fixedSuggestions, nextMonthLabel, dismissSuggestion, addSuggestionAsFixed,
  };
}
