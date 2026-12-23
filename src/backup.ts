// A backup only READS data. It never writes anything back to Firestore.

export const BACKUP_VERSION = 1;

export type BackupInput = {
  transactions: unknown[];
  recurring: unknown[];
  customCategories: unknown;
  budgets: unknown;
  goals?: unknown;
  hiddenCategories?: unknown;
  periodCutoff?: unknown;
  dismissedSuggestions: unknown;
  groups: unknown[];
  groupExpenses: unknown[];
  sharedGroups?: unknown[]; // cada uno con sus gastos adentro; quedan guardados, no se restauran solos
};

export type Backup = BackupInput & {
  app: 'control-de-finanzas';
  version: number;
  exportedAt: string;
  counts: { transactions: number; recurring: number; groups: number; groupExpenses: number };
};

// Firestore timestamps become ISO strings; everything else is copied as it is.
export function toPlain(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'object') {
    const maybe = value as { toDate?: () => Date };
    if (typeof maybe.toDate === 'function') {
      const date = maybe.toDate();
      return Number.isNaN(date.getTime()) ? null : date.toISOString();
    }
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
    if (Array.isArray(value)) return value.map(toPlain);
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, toPlain(v)]));
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  return value;
}

export function buildBackup(input: BackupInput, now: Date = new Date()): Backup {
  const plain = toPlain(input) as BackupInput;
  return {
    app: 'control-de-finanzas',
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    counts: {
      transactions: plain.transactions.length,
      recurring: plain.recurring.length,
      groups: plain.groups.length,
      groupExpenses: plain.groupExpenses.length,
    },
    ...plain,
  };
}

export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `finanzas-copia-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export function downloadBackup(backup: Backup, fileName: string): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
