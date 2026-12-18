import { useState } from 'react';
import { Users, X } from 'lucide-react';
import { joinSharedGroup, type ApiUser, type JoinResult } from './sharedGroupsApi';

const MESSAGES: Record<Exclude<JoinResult, 'joined' | 'already'>, string> = {
  unavailable: 'Este link ya no sirve: el grupo no existe o quien lo creó cerró las invitaciones. Pedile uno nuevo.',
  offline: 'Para sumarte necesitás conexión a internet. Probá de nuevo cuando vuelva.',
  error: 'No se pudo completar. Probá de nuevo en un rato.',
};

// Aparece cuando alguien abre un link de invitación. Solo se suma si confirma.
export function JoinGroupDialog({
  user,
  groupId,
  onDone,
  onDismiss,
}: {
  user: ApiUser;
  groupId: string;
  onDone: (result: 'joined' | 'already') => void;
  onDismiss: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const join = async () => {
    setBusy(true);
    setProblem(null);
    const result = await joinSharedGroup(user, groupId);
    setBusy(false);
    if (result === 'joined' || result === 'already') onDone(result);
    else setProblem(MESSAGES[result]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Invitación a un grupo" className="bg-white dark:bg-zinc-900 rounded-2xl p-6 max-w-sm w-full shadow-xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-start justify-between gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
            <Users size={22} />
          </div>
          <button onClick={onDismiss} aria-label="Cerrar invitación" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
            <X size={20} />
          </button>
        </div>
        <h3 className="mt-3 text-lg font-bold text-zinc-900 dark:text-zinc-100">Te invitaron a un grupo</h3>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
          Si te sumás, vas a ver los gastos y los nombres de quienes están en el grupo, y ellos van a ver tu nombre. Podés cargar gastos y salir cuando quieras. Tus gastos personales siguen siendo solo tuyos.
        </p>
        {problem && <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onDismiss} className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
            Ahora no
          </button>
          <button onClick={join} disabled={busy} className="px-4 py-2 rounded-xl text-sm font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40">
            {busy ? 'Sumándome…' : 'Unirme al grupo'}
          </button>
        </div>
      </div>
    </div>
  );
}
