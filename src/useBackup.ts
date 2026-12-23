import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { serverTimestamp } from 'firebase/firestore';
import { backupFileName, buildBackup, downloadBackup } from './backup';
import { loadGroupsForBackup, loadSharedForBackup } from './backupLoad';
import { backupReminder, readBackupState, writeBackupState, type BackupState } from './backupReminder';
import type { BudgetLimits } from './budgets';
import type { Transaction, TransactionType } from './categories';
import type { CategoryLists } from './categoryChange';
import type { Cutoff } from './cycles';
import type { Goals } from './goals';
import type { ShowToast } from './notices';
import type { RecurringRule } from './recurring';
import type { RestoreCurrent, RestorePlan } from './restore';
import { applyRestore } from './restoreWrite';

// Copia de seguridad: descargarla, recordarla cada tanto y restaurarla.
export function useBackup({ user, transactions, recurringRules, customCategories, hiddenCategories, budgetLimits, goals, cutoff, dismissedSuggestions, persistSet, persistDelete, showToast }: {
  user: User | null;
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  customCategories: Record<TransactionType, string[]>;
  hiddenCategories: CategoryLists;
  budgetLimits: BudgetLimits;
  goals: Goals;
  cutoff: Cutoff;
  dismissedSuggestions: string[];
  persistSet: (path: string, data: Record<string, unknown>, mode?: 'set' | 'update') => Promise<void>;
  persistDelete: (path: string) => Promise<void>;
  showToast: ShowToast;
}) {
  const [backupState, setBackupState] = useState<BackupState>({});
  useEffect(() => setBackupState(user ? readBackupState(user.uid) : {}), [user?.uid]);
  const saveBackupState = (next: BackupState) => {
    if (!user) return;
    writeBackupState(user.uid, next);
    setBackupState(next);
  };
  const reminder = backupReminder(backupState, transactions.length);
  const snoozeReminder = () => saveBackupState({ ...backupState, snoozedAt: Date.now() });

  // Full copy of everything (movements, fixed, groups, categories) as a file. Read-only.
  const exportBackup = async () => {
    if (!user) return;
    try {
      // Si no se pueden leer los compartidos, la copia de tus datos se hace igual y se avisa.
      const [{ groups, groupExpenses }, sharedGroups] = await Promise.all([
        loadGroupsForBackup(user),
        loadSharedForBackup(user).catch((error) => {
          console.error('Backup: could not read shared groups', error);
          return null;
        }),
      ]);
      const now = new Date();
      const backup = buildBackup(
        { transactions, recurring: recurringRules, customCategories, hiddenCategories, budgets: budgetLimits, goals, periodCutoff: cutoff, dismissedSuggestions, groups, groupExpenses, ...(sharedGroups ? { sharedGroups } : {}) },
        now
      );
      downloadBackup(backup, backupFileName(now));
      saveBackupState({ lastAt: now.getTime() });
      showToast(`Copia descargada: ${backup.counts.transactions} movimientos, ${backup.counts.recurring} fijos y ${backup.counts.groups + (sharedGroups?.length ?? 0)} grupos.`, 'success');
      if (!sharedGroups) showToast('Los grupos compartidos no se pudieron leer y no están en esta copia.', 'info');
    } catch (error) {
      console.error('Backup error', error);
      showToast('No se pudo armar la copia de seguridad. Revisá tu conexión e intentá de nuevo.', 'error');
    }
  };

  // Lo que la cuenta tiene hoy, para que restaurar sepa qué ya existe y no lo toque.
  const loadRestoreCurrent = async (): Promise<RestoreCurrent> => {
    const { groups, groupExpenses } = user ? await loadGroupsForBackup(user) : { groups: [], groupExpenses: [] };
    const ids = (rows: unknown[]) => new Set(rows.map((row) => String((row as { id?: unknown }).id)));
    return {
      transactionIds: new Set(transactions.map((t) => t.id)),
      recurringIds: new Set(recurringRules.map((rule) => rule.id)),
      groupIds: ids(groups),
      groupExpenseIds: ids(groupExpenses),
      customCategories,
      budgets: budgetLimits,
      goals,
      hiddenCategories,
      cutoff,
      dismissed: dismissedSuggestions,
    };
  };

  const restoreBackup = async (plan: RestorePlan, current: RestoreCurrent): Promise<boolean> => {
    if (!user) return false;
    try {
      const applied = await applyRestore(user, plan, current, { persistSet, persistDelete, stamp: () => serverTimestamp() });
      const added = plan.writes.length;
      showToast(
        added > 0 ? `Listo: se agregaron ${added} ${added === 1 ? 'dato' : 'datos'} de la copia.` : 'Listo: se sumaron los ajustes de la copia.',
        'success',
        {
          label: 'Deshacer',
          onClick: () => {
            applied.undo().then(
              () => showToast('Listo, quedó como estaba antes de restaurar.', 'info'),
              (error) => {
                console.error('Restore undo error', error);
                showToast('No se pudo deshacer del todo. Probá de nuevo.', 'error');
              }
            );
          },
        }
      );
      return true;
    } catch (error) {
      console.error('Restore error', error);
      return false;
    }
  };

  return { reminder, snoozeReminder, exportBackup, loadRestoreCurrent, restoreBackup };
}
