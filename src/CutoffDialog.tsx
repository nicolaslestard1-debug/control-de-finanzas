import { useState } from 'react';
import { CalendarRange, X } from 'lucide-react';
import { cleanCutoff, currentCycleKey, cycleRange, rangeCaption, selectionLabel, type Cutoff } from './cycles';

type Mode = Cutoff['kind'];

// Ventana para elegir cómo se cuenta "tu mes": natural o desde el día de cobro.
export function CutoffDialog({
  cutoff,
  onSave,
  onClose,
}: {
  cutoff: Cutoff;
  onSave: (cutoff: Cutoff) => Promise<boolean>;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>(cutoff.kind);
  const [day, setDay] = useState(cutoff.kind === 'day' ? cutoff.day : 5);
  const [nth, setNth] = useState(cutoff.kind === 'nthBusiness' ? cutoff.n : 5);
  const [saving, setSaving] = useState(false);

  const draft: Cutoff = cleanCutoff(
    mode === 'day' ? { kind: 'day', day } : mode === 'nthBusiness' ? { kind: 'nthBusiness', n: nth } : { kind: mode },
  );
  const valid = draft.kind === mode;
  const key = currentCycleKey(draft);
  const range = cycleRange(key, draft);

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const ok = await onSave(draft);
    setSaving(false);
    if (ok) onClose();
  };

  const options: { value: Mode; title: string; hint: string }[] = [
    { value: 'natural', title: 'Mes natural', hint: 'Del 1 al último día del mes. Ideal si no cobrás un sueldo fijo.' },
    { value: 'day', title: 'Desde un día fijo', hint: 'Tu mes arranca el día que cobrás, por ejemplo el 5.' },
    { value: 'lastBusiness', title: 'Desde el último día hábil', hint: 'Cobrás el último día hábil (lunes a viernes) del mes.' },
    { value: 'nthBusiness', title: 'Desde un día hábil', hint: 'Cobrás el 1.º, 2.º, 5.º… día hábil del mes.' },
  ];

  const inputClass = 'w-20 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-200 outline-none';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div role="dialog" aria-label="Corte de mes" className="bg-white dark:bg-zinc-900 rounded-2xl p-6 max-w-md w-full shadow-xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-4">
          <div className="flex items-center gap-2">
            <CalendarRange className="text-emerald-600 dark:text-emerald-400" size={22} />
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Mi corte de mes</h3>
          </div>
          <button onClick={onClose} aria-label="Cerrar ventana" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-2">
          {options.map((o) => (
            <label
              key={o.value}
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${
                mode === o.value
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/20'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <input type="radio" name="cutoff" checked={mode === o.value} onChange={() => setMode(o.value)} className="mt-1" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">{o.title}</span>
                <span className="block text-xs text-zinc-500 dark:text-zinc-400">{o.hint}</span>
                {o.value === 'day' && mode === 'day' && (
                  <span className="mt-2 flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                    Día
                    <input type="number" min={1} max={31} value={day} aria-label="Día de cobro" onChange={(e) => setDay(Number(e.target.value))} className={inputClass} />
                  </span>
                )}
                {o.value === 'nthBusiness' && mode === 'nthBusiness' && (
                  <span className="mt-2 flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                    Día hábil n.º
                    <input type="number" min={1} max={20} value={nth} aria-label="Número de día hábil" onChange={(e) => setNth(Number(e.target.value))} className={inputClass} />
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>

        <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
          {valid ? (
            <>
              Tu mes actual sería <span className="font-semibold text-zinc-700 dark:text-zinc-200">{selectionLabel(key, 1)}</span>:{' '}
              {rangeCaption(range.start, range.end)}. Cada mes se llama por el mes en que termina.
            </>
          ) : (
            'Revisá el número: tiene que estar dentro del rango permitido.'
          )}
        </p>
        {mode !== 'natural' && (
          <p className="mt-1 text-[11px] text-zinc-400">Los días hábiles cuentan de lunes a viernes; los feriados no se descuentan.</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
            Cancelar
          </button>
          <button
            onClick={save}
            disabled={!valid || saving}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40"
          >
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}
