import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, Share2, X } from 'lucide-react';
import type { Transaction } from './categories';
import type { BudgetLimits } from './budgets';
import { buildMonthSummary, monthTitle, summaryText } from './monthlySummary';
import { NATURAL_CUTOFF, currentCycleKey, shiftKey, type Cutoff } from './cycles';
import { canvasToBlob, drawSummary } from './summaryImage';

type Toast = (message: string, type?: 'success' | 'error' | 'info') => void;

// Builds the month summary on this device. Nothing leaves it until you choose where to share it.
export default function ShareSummaryDialog({
  transactions,
  limits,
  cutoff = NATURAL_CUTOFF,
  onClose,
  showToast,
}: {
  transactions: Transaction[];
  limits: BudgetLimits;
  cutoff?: Cutoff;
  onClose: () => void;
  showToast: Toast;
}) {
  const thisMonth = currentCycleKey(cutoff, new Date());
  const lastMonth = shiftKey(thisMonth, -1);
  const [month, setMonth] = useState(thisMonth);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const summary = useMemo(() => buildMonthSummary(transactions, month, limits, new Date(), cutoff), [transactions, month, limits, cutoff]);
  const text = useMemo(() => summaryText(summary), [summary]);
  const fileName = `resumen-${summary.title.replace(' ', '-')}.png`;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (canvasRef.current) drawSummary(canvasRef.current, summary);
  }, [summary]);

  const imageFile = async () => {
    if (!canvasRef.current) return null;
    const blob = await canvasToBlob(canvasRef.current);
    return blob ? new File([blob], fileName, { type: 'image/png' }) : null;
  };

  const share = async () => {
    try {
      const file = await imageFile();
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
      } else {
        await navigator.share({ text });
      }
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') showToast('No se pudo compartir. Probá copiando el texto.', 'error');
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Resumen copiado. Pegalo donde quieras.', 'success');
    } catch {
      showToast('No se pudo copiar el texto.', 'error');
    }
  };

  const download = async () => {
    const file = await imageFile();
    if (!file) {
      showToast('No se pudo armar la imagen.', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const chip = (value: string, label: string, name: string) => (
    <button
      type="button"
      onClick={() => setMonth(value)}
      aria-pressed={month === value}
      aria-label={`${label} (${name})`}
      className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
        month === value
          ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100'
          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
      }`}
    >
      {name.charAt(0).toUpperCase() + name.slice(1)}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Resumen del mes"
        onClick={(event) => event.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
      >
        <div className="px-5 pt-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Resumen del mes</h2>
            <button onClick={onClose} aria-label="Cerrar" className="p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <X size={20} />
            </button>
          </div>
          <div className="mt-3 flex gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl">
            {chip(thisMonth, 'Este mes', monthTitle(thisMonth).split(' ')[0])}
            {chip(lastMonth, 'Mes pasado', monthTitle(lastMonth).split(' ')[0])}
          </div>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Imagen del resumen de ${summary.title}`}
            className="w-full h-auto rounded-2xl border border-zinc-200 dark:border-zinc-800"
          />
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
            Se arma en tu celular o compu y no se manda a ningún lado hasta que elijas con quién compartirlo.
          </p>
          <pre data-testid="summary-text" className="sr-only">{text}</pre>
        </div>

        <div className="flex gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={copy}
            aria-label="Copiar texto"
            className="flex-1 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          >
            <Copy size={16} /> Copiar
          </button>
          <button
            type="button"
            onClick={download}
            className={`flex-1 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium ${
              canShare ? 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700' : 'text-white bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <Download size={16} /> Imagen
          </button>
          {canShare && (
            <button
              type="button"
              onClick={share}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700"
            >
              <Share2 size={16} /> Compartir
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
