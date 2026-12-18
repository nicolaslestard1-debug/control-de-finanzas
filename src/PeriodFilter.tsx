import { useState } from 'react';
import { Filter, ChevronDown, ChevronLeft, ChevronRight, Pin } from 'lucide-react';
import { type TimeFilter } from './periodFilter';

export type CycleControls = {
  label: string; // "Diciembre", "Oct – Dic"
  caption: string; // "30 nov – 30 dic"
  cutoffText: string; // "Desde el último día hábil de cada mes"
  span: number;
  spans: readonly number[];
  onSpan: (span: number) => void;
  onPrev: () => void;
  onNext: () => void;
  canNext: boolean;
  onEditCutoff: () => void;
};

export function PeriodFilter({
  cycle,
  className = '',
  stacked = false,
  timeFilter,
  onTimeFilter,
  startDate,
  endDate,
  onStartDate,
  onEndDate,
  rangeInvalid,
  isPinned,
  hasSavedPin,
  savedPinLabel,
  onPin,
  onUnpin,
  onRestore,
}: {
  cycle?: CycleControls;
  className?: string;
  stacked?: boolean;
  timeFilter: TimeFilter;
  onTimeFilter: (value: TimeFilter) => void;
  startDate: string;
  endDate: string;
  onStartDate: (value: string) => void;
  onEndDate: (value: string) => void;
  rangeInvalid: boolean;
  isPinned: boolean;
  hasSavedPin: boolean;
  savedPinLabel: string;
  onPin: () => void;
  onUnpin: () => void;
  onRestore: () => void;
}) {
  const [open, setOpen] = useState(false);
  const canPin = Boolean(startDate || endDate) && !rangeInvalid;
  const dateInputClass = 'mt-1 block w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none dark:[color-scheme:dark]';

  const chooseFilter = (value: TimeFilter) => {
    onTimeFilter(value);
    setOpen(value === 'custom');
  };

  const pinAndClose = () => {
    if (!canPin) return;
    onPin();
    setOpen(false);
  };

  return (
    <div className={stacked ? 'flex flex-col gap-2 w-full' : `relative items-center gap-2 ${className}`}>
      <div className={`flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 px-3 py-2 rounded-xl ${stacked ? 'w-full' : ''}`}>
        <Filter size={16} className="text-zinc-500 dark:text-zinc-400 shrink-0" />
        <select
          aria-label="Período"
          value={timeFilter}
          onChange={(e) => chooseFilter(e.target.value as TimeFilter)}
          className="bg-transparent text-sm font-medium text-zinc-700 dark:text-zinc-300 outline-none cursor-pointer w-full"
        >
          <option value="all">Todo el tiempo</option>
          <option value="year">Este año</option>
          <option value="month">Este mes</option>
          <option value="week">Últimos 7 días</option>
          {cycle && <option value="cycle">{timeFilter === 'cycle' ? cycle.label : 'Por meses'}</option>}
          <option value="custom">Personalizado</option>
        </select>
        {isPinned && <Pin size={14} className="text-zinc-900 dark:text-zinc-100 shrink-0" aria-label="Período fijado" />}
        {cycle && timeFilter === 'cycle' && (
          <>
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={cycle.onPrev}
              className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={cycle.onNext}
              disabled={!cycle.canNext}
              className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}
        {(timeFilter === 'custom' || (cycle && timeFilter === 'cycle')) && (
          <button
            type="button"
            aria-label={open ? 'Minimizar período' : 'Editar período'}
            aria-expanded={open}
            onClick={() => setOpen((current) => !current)}
            className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {hasSavedPin && timeFilter !== 'custom' && timeFilter !== 'cycle' && (
        <button
          type="button"
          onClick={onRestore}
          title={savedPinLabel}
          className={`flex items-center justify-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 px-3 py-2 rounded-xl ${stacked ? 'w-full flex-wrap' : ''}`}
        >
          <Pin size={14} />
          Volver al período fijado
          {savedPinLabel ? <span className="text-zinc-500 dark:text-zinc-400">({savedPinLabel})</span> : null}
        </button>
      )}

      {cycle && timeFilter === 'cycle' && open && (
        <div
          className={
            stacked
              ? 'space-y-2 bg-zinc-100 dark:bg-zinc-800 px-3 py-3 rounded-xl'
              : 'absolute right-0 top-full mt-2 z-30 w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg rounded-xl p-3 space-y-3'
          }
        >
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {cycle.label} · {cycle.caption}
          </p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cuántos meses ver">
            {cycle.spans.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={cycle.span === n}
                onClick={() => cycle.onSpan(n)}
                className={`text-xs font-medium px-3 py-1.5 rounded-lg ${
                  cycle.span === n
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-zinc-200/70 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-700/60 dark:text-zinc-200'
                }`}
              >
                {n === 1 ? '1 mes' : `${n} meses`}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">{cycle.cutoffText}</p>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              cycle.onEditCutoff();
            }}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-zinc-800 dark:bg-zinc-700 dark:hover:bg-zinc-600 dark:text-zinc-100"
          >
            Cambiar mi corte de mes
          </button>
        </div>
      )}

      {timeFilter === 'custom' && open && (
        <div
          className={
            stacked
              ? 'space-y-2 bg-zinc-100 dark:bg-zinc-800 px-3 py-3 rounded-xl'
              : 'absolute right-0 top-full mt-2 z-30 w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg rounded-xl p-3 space-y-2'
          }
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Período</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-medium px-2 py-1 rounded-lg text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Minimizar
            </button>
          </div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Desde
            <input
              type="date"
              value={startDate}
              onChange={(e) => onStartDate(e.target.value)}
              className={dateInputClass}
            />
          </label>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Hasta
            <input
              type="date"
              value={endDate}
              onChange={(e) => onEndDate(e.target.value)}
              className={dateInputClass}
            />
          </label>
          <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
            Si dejás Hasta vacío, el período sigue abierto.
          </p>
          {rangeInvalid && (
            <p className="text-[11px] leading-snug text-rose-500">
              La fecha de inicio es posterior a la de fin.
            </p>
          )}
          <div className="flex items-center gap-2 pt-1">
            {isPinned ? (
              <>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-800 dark:text-zinc-100">
                  <Pin size={12} />
                  Fijado
                </span>
                <button
                  type="button"
                  onClick={onUnpin}
                  className="ml-auto text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-100"
                >
                  Quitar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={pinAndClose}
                disabled={!canPin}
                className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Pin size={12} />
                Fijar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
