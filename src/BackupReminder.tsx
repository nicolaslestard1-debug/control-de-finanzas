import { ShieldCheck } from 'lucide-react';

export function BackupReminder({ days, onBackup, onSnooze }: { days: number | null; onBackup: () => void; onSnooze: () => void }) {
  return (
    <section aria-label="Recordatorio de copia" className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex items-start gap-3 mr-auto">
        <ShieldCheck size={20} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <p className="text-sm text-amber-900 dark:text-amber-100">
          {days === null ? 'Todavía no hiciste una copia de seguridad desde este dispositivo.' : `Hace ${days} días que no hacés una copia de seguridad desde este dispositivo.`}{' '}
          Baja un archivo con tus datos, para guardarlo donde quieras.
        </p>
      </div>
      <div className="flex gap-2 justify-end shrink-0">
        <button type="button" onClick={onSnooze} className="text-sm font-medium px-3 py-2 rounded-xl text-amber-900 hover:bg-amber-100 dark:text-amber-100 dark:hover:bg-amber-900/30">Más tarde</button>
        <button type="button" onClick={onBackup} className="text-sm font-medium px-3 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">Hacer copia</button>
      </div>
    </section>
  );
}
