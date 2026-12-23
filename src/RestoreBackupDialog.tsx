import { useRef, useState } from 'react';
import { ArchiveRestore, X } from 'lucide-react';
import { MAX_BACKUP_BYTES, parseBackupText, planRestore, type Kind, type RestoreCurrent, type RestorePlan } from './restore';

const LABELS: Record<Kind, string> = {
  transactions: 'Movimientos',
  recurring: 'Fijos',
  groups: 'Grupos',
  groupExpenses: 'Gastos de grupos',
};

// Ventana para restaurar una copia de seguridad. Primero muestra qué se agregaría; no escribe hasta confirmar.
export function RestoreBackupDialog({
  loadCurrent,
  uid,
  onApply,
  onClose,
}: {
  loadCurrent: () => Promise<RestoreCurrent>;
  uid: string;
  onApply: (plan: RestorePlan, current: RestoreCurrent) => Promise<boolean>;
  onClose: () => void;
}) {
  const [step, setStep] = useState<'pick' | 'preview'>('pick');
  const [fileName, setFileName] = useState('');
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [current, setCurrent] = useState<RestoreCurrent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setError('El archivo es demasiado grande para ser una copia de esta app.');
      return;
    }
    setBusy(true);
    try {
      const parsed = parseBackupText(await file.text());
      if ('error' in parsed) {
        setError(parsed.error);
        return;
      }
      const now = await loadCurrent();
      const result = planRestore(parsed.data, now, uid);
      if ('error' in result) {
        setError(result.error);
        return;
      }
      setFileName(file.name);
      setCurrent(now);
      setPlan(result.plan);
      setStep('preview');
    } catch (problem) {
      console.error('Restore: could not read the file', problem);
      setError('No se pudo leer el archivo. Revisá tu conexión e intentá de nuevo.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const confirm = async () => {
    if (!plan || !current) return;
    setBusy(true);
    const ok = await onApply(plan, current);
    setBusy(false);
    if (ok) onClose();
    else setError('No se pudo completar. Lo que ya se agregó queda; podés volver a elegir el archivo y completa lo que falta.');
  };

  const kinds = (Object.keys(LABELS) as Kind[]).filter((kind) => plan && plan.counts[kind].inBackup > 0);
  const total = plan ? plan.writes.length : 0;
  const settingsLines = plan
    ? [
        plan.categories && `${plan.categories.added} ${plan.categories.added === 1 ? 'categoría propia' : 'categorías propias'}`,
        plan.budgets && 'Tus presupuestos (todavía no tenías ninguno)',
        plan.goals && 'Tus metas de ahorro (todavía no tenías ninguna)',
        plan.hidden && 'Las categorías que tenías ocultas',
        plan.cutoff && 'Tu corte de mes (todavía no tenías uno)',
        plan.dismissed && `${plan.dismissed.added} ${plan.dismissed.added === 1 ? 'aviso descartado' : 'avisos descartados'}`,
      ].filter((line): line is string => !!line)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Restaurar copia de seguridad" className="bg-white dark:bg-zinc-900 rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto overflow-x-hidden shadow-xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-4">
          <div className="flex items-center gap-2">
            <ArchiveRestore className="text-emerald-600 dark:text-emerald-400" size={22} />
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Restaurar copia de seguridad</h3>
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Cerrar ventana" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 disabled:opacity-40">
            <X size={20} />
          </button>
        </div>

        {step === 'pick' && (
          <div className="space-y-3">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Elegí el archivo <strong>.json</strong> que descargaste con «Copia de seguridad (todo)». Solo se agrega lo que falte: lo que ya tenés no se modifica ni se borra, y antes de agregar nada te muestro el resumen.
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".json,application/json"
              aria-label="Archivo de la copia"
              disabled={busy}
              onChange={(event) => void pick(event.target.files?.[0])}
              className="block w-full text-sm text-zinc-600 dark:text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 dark:file:bg-zinc-800 file:px-3 file:py-2 file:text-sm file:font-medium file:text-zinc-700 dark:file:text-zinc-200"
            />
            {busy && <p className="text-xs text-zinc-500">Leyendo el archivo…</p>}
          </div>
        )}

        {step === 'preview' && plan && (
          <div className="space-y-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">Archivo: {fileName}</p>
            {kinds.length > 0 ? (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
                {kinds.map((kind) => {
                  const c = plan.counts[kind];
                  return (
                    <li key={kind} className="px-3 py-2.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">{LABELS[kind]}</span>
                        <span className={c.toAdd > 0 ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'text-zinc-500'}>
                          {c.toAdd > 0 ? `se agregan ${c.toAdd}` : 'nada para agregar'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {c.inBackup} en la copia · {c.existing} ya estaban
                        {c.skipped > 0 && ` · ${c.skipped} no se pudieron leer y se descartan`}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">La copia no tiene movimientos, fijos ni grupos.</p>
            )}
            {settingsLines.length > 0 && (
              <div className="text-sm text-zinc-700 dark:text-zinc-200">
                <p className="font-medium">También se suma:</p>
                <ul className="mt-1 list-disc pl-5 text-zinc-600 dark:text-zinc-300">
                  {settingsLines.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </div>
            )}
            {plan.counts.recurring.toAdd > 0 && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Los fijos restaurados siguen desde este mes: no se cargan meses atrasados.</p>
            )}
            {plan.sharedGroups > 0 && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                La copia también guarda {plan.sharedGroups} {plan.sharedGroups === 1 ? 'grupo compartido' : 'grupos compartidos'}. No se restauran desde acá porque dependen de las cuentas de los demás; siguen en la app mientras el grupo exista.
              </p>
            )}
            {plan.hasChanges ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Si cargaste a mano un movimiento que también está en la copia, puede quedar repetido. Y si borraste a propósito alguno que sigue en la copia, vuelve. Después de agregar podés tocar «Deshacer».
              </p>
            ) : (
              <p className="text-sm text-emerald-700 dark:text-emerald-300">Tu cuenta ya tiene todo lo de esta copia. No hay nada para agregar.</p>
            )}
          </div>
        )}

        {error && <p role="alert" className="mt-4 text-sm text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          {step === 'preview' && (
            <button onClick={() => { setStep('pick'); setPlan(null); setError(null); }} disabled={busy} className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 disabled:opacity-40">
              Elegir otro archivo
            </button>
          )}
          <button onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 disabled:opacity-40">
            Cancelar
          </button>
          {step === 'preview' && plan?.hasChanges && (
            <button onClick={confirm} disabled={busy} className="px-4 py-2 rounded-xl text-sm font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40">
              {busy ? 'Agregando…' : total > 0 ? `Agregar ${total}` : 'Agregar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
