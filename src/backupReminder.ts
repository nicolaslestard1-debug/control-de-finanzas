// Recordatorio de copia de seguridad. Se guarda solo en este dispositivo: no toca tus datos en la cuenta.
export const REMIND_AFTER_DAYS = 30;
export const SNOOZE_DAYS = 7;
const MIN_MOVEMENTS = 10; // con pocos movimientos todavía no vale la pena avisar
const DAY = 24 * 60 * 60 * 1000;

export type BackupState = { lastAt?: number; snoozedAt?: number };

const keyFor = (uid: string) => `finanzas_backup_${uid}`;
const stamp = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined);

export function readBackupState(uid: string): BackupState {
  try {
    const raw = JSON.parse(localStorage.getItem(keyFor(uid)) || '{}');
    return { lastAt: stamp(raw?.lastAt), snoozedAt: stamp(raw?.snoozedAt) };
  } catch {
    return {};
  }
}

export function writeBackupState(uid: string, state: BackupState): void {
  try {
    localStorage.setItem(keyFor(uid), JSON.stringify(state));
  } catch {
    // Sin espacio o sin permiso: se vuelve a avisar la próxima vez.
  }
}

// null = no hay que avisar. `days` es null si en este dispositivo nunca se hizo una copia.
export function backupReminder(state: BackupState, movements: number, now: number = Date.now()): { days: number | null } | null {
  if (movements < MIN_MOVEMENTS) return null;
  if (state.snoozedAt && now - state.snoozedAt < SNOOZE_DAYS * DAY) return null;
  if (!state.lastAt) return { days: null };
  const days = Math.floor((now - state.lastAt) / DAY);
  return days >= REMIND_AFTER_DAYS ? { days } : null;
}
