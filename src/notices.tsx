import { useCallback, useState } from 'react';
import { Trash2, X } from 'lucide-react';

export type ToastAction = { label: string; onClick: () => void };
export type ShowToast = (message: string, type?: 'success' | 'error' | 'info', action?: ToastAction) => void;
export type Toast = { id: string; type: 'success' | 'error' | 'info'; message: string; action?: ToastAction };
type ConfirmDialogState = { title: string; message: string; confirmLabel: string; resolve: (ok: boolean) => void };

// Small messages at the corner (with an optional button such as "Deshacer") and the in-app
// "are you sure?" window. Moved out of App.tsx as it was.
export function useNotices() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success', action?: ToastAction) => {
    const id = crypto.randomUUID();
    setToasts(prev => [...prev, { id, type, message, action }]);
    // Longer messages and ones with an action button stay a bit more on screen.
    const duration = Math.min(10000, 4000 + message.length * 35) + (action ? 3000 : 0);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id: string) => setToasts(prev => prev.filter(item => item.id !== id)), []);

  // In-app question window, instead of the grey one the browser draws.
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const askConfirm = useCallback(
    (opts: { title: string; message: string; confirmLabel?: string }) =>
      new Promise<boolean>((resolve) => {
        setConfirmDialog({ title: opts.title, message: opts.message, confirmLabel: opts.confirmLabel ?? 'Continuar', resolve });
      }),
    []
  );
  const closeConfirm = (ok: boolean) => {
    confirmDialog?.resolve(ok);
    setConfirmDialog(null);
  };

  return { toasts, showToast, dismissToast, confirmDialog, askConfirm, closeConfirm };
}

export function DeleteSelectedModal({ count, onCancel, onConfirm }: { count: number; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-md w-full shadow-xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3 mb-4">
          <div className="bg-red-100 dark:bg-red-900/30 p-3 rounded-full text-red-600 dark:text-red-400">
            <Trash2 size={24} />
          </div>
          <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Eliminar Transacciones</h3>
        </div>
        
        <p className="text-zinc-600 dark:text-zinc-400 mb-6 leading-relaxed">
          ¿Estás seguro de que deseas eliminar las {count} transacciones seleccionadas? Esta acción no se puede deshacer.
        </p>

        <div className="flex justify-end gap-3">
          <button 
            onClick={() => onCancel()} 
            className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors font-medium"
          >
            Cancelar
          </button>
          <button 
            onClick={onConfirm} 
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-medium transition-colors"
          >
            Sí, eliminar
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  dialog,
  closeConfirm,
}: {
  dialog: { title: string; message: string; confirmLabel: string };
  closeConfirm: (ok: boolean) => void;
}) {
  const confirmDialog = dialog;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-md w-full shadow-xl border border-zinc-200 dark:border-zinc-800">
        <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-3">{confirmDialog.title}</h3>
        <p className="text-zinc-600 dark:text-zinc-400 mb-6 leading-relaxed">{confirmDialog.message}</p>
        <div className="flex justify-end gap-3">
          <button
            onClick={() => closeConfirm(false)}
            className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors font-medium"
          >
            Cancelar
          </button>
          <button
            onClick={() => closeConfirm(true)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium transition-colors"
          >
            {confirmDialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastStack({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  // Toast notification HUD
  return (
    <div className="fixed bottom-[calc(9.5rem+env(safe-area-inset-bottom))] lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-full z-[60] flex flex-col gap-3 sm:max-w-sm pointer-events-none">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`pointer-events-auto p-4 rounded-2xl shadow-lg border text-sm font-medium flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300 ${
            t.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 border-emerald-100 dark:border-emerald-900/50'
              : t.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200 border-rose-100 dark:border-rose-900/50'
              : 'bg-zinc-800/95 dark:bg-zinc-900/95 text-zinc-100 dark:text-zinc-200 border-zinc-700/50'
          }`}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {t.type === 'success' && <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
            {t.type === 'error' && <div className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />}
            {t.type === 'info' && <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />}
            <span>{t.message}</span>
          </div>
          {t.action && (
            <button
              onClick={() => {
                t.action?.onClick();
                dismiss(t.id);
              }}
              className="font-semibold underline underline-offset-2 whitespace-nowrap"
            >
              {t.action.label}
            </button>
          )}
          <button
            onClick={() => dismiss(t.id)}
            className="text-zinc-400 hover:text-zinc-100 transition-colors"
            aria-label="Cerrar aviso"
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
