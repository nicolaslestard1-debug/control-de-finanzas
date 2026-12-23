import { useEffect, useState } from 'react';
import { NATURAL_CUTOFF, SPANS, cleanSpan, currentCycleKey, describeCutoff, rangeCaption, selectionLabel, selectionRange, shiftKey, type Cutoff, type Span } from './cycles';
import { CYCLE_VIEW_KEY, formatPeriodLabel, isRangeInvalid, parsePinnedPeriod, PINNED_PERIOD_KEY, type PinnedPeriod, type TimeFilter } from './periodFilter';

// El período que se está mirando: filtro, fechas, período fijado y los meses según el corte.
export function usePeriod(cutoff: Cutoff, onEditCutoff: () => void) {
  const [cycleEnd, setCycleEnd] = useState(() => currentCycleKey(NATURAL_CUTOFF));
  const [cycleSpan, setCycleSpan] = useState<Span>(() => cleanSpan(Number(localStorage.getItem(CYCLE_VIEW_KEY))));
  const [pinnedPeriod, setPinnedPeriod] = useState<PinnedPeriod | null>(() => {
    if (typeof window === 'undefined') return null;
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY));
  });
  const [timeFilter, setTimeFilter] = useState<TimeFilter>(() => {
    if (typeof window === 'undefined') return 'all';
    if (localStorage.getItem(CYCLE_VIEW_KEY)) return 'cycle'; // le gana al período fijado: se eligió después
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY)) ? 'custom' : 'all';
  });
  const [startDate, setStartDate] = useState(() => {
    if (typeof window === 'undefined') return '';
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY))?.start ?? '';
  });
  const [endDate, setEndDate] = useState(() => {
    if (typeof window === 'undefined') return '';
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY))?.end ?? '';
  });

  const rangeInvalid = timeFilter === 'custom' && isRangeInvalid(startDate, endDate);
  const activePeriodLabel = timeFilter === 'cycle' ? selectionLabel(cycleEnd, cycleSpan) : formatPeriodLabel(timeFilter, startDate, endDate);

  const isPinned = !!(
    pinnedPeriod &&
    timeFilter === 'custom' &&
    pinnedPeriod.start === startDate &&
    pinnedPeriod.end === endDate
  );

  const pinPeriod = () => {
    if (!startDate && !endDate) return;
    if (isRangeInvalid(startDate, endDate)) return;
    const next = { start: startDate, end: endDate };
    localStorage.setItem(PINNED_PERIOD_KEY, JSON.stringify(next));
    setPinnedPeriod(next);
    setTimeFilter('custom');
  };

  const unpinPeriod = () => {
    localStorage.removeItem(PINNED_PERIOD_KEY);
    setPinnedPeriod(null);
    setTimeFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const restorePinnedPeriod = () => {
    if (!pinnedPeriod) return;
    setTimeFilter('custom');
    setStartDate(pinnedPeriod.start);
    setEndDate(pinnedPeriod.end);
  };

  // Ver los meses con nombre: calcula las fechas de la selección y las deja en el filtro de siempre.
  const applyCycle = (endKey: string, span: Span, cut: Cutoff = cutoff) => {
    const range = selectionRange(endKey, span, cut);
    setCycleEnd(endKey);
    setCycleSpan(span);
    setStartDate(range.start);
    setEndDate(range.end);
    setTimeFilter('cycle');
  };

  useEffect(() => {
    if (timeFilter === 'cycle') applyCycle(currentCycleKey(cutoff), cycleSpan, cutoff);
    // Solo cuando cambia el corte guardado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cutoff]);

  // Recuerda "Por meses" al recargar. Al elegir otra cosa se olvida, y vuelve a mandar el período fijado.
  useEffect(() => {
    if (timeFilter === 'cycle') localStorage.setItem(CYCLE_VIEW_KEY, String(cycleSpan));
    else localStorage.removeItem(CYCLE_VIEW_KEY);
  }, [timeFilter, cycleSpan]);

  const handleTimeFilter = (value: TimeFilter) => {
    if (value === 'cycle') {
      applyCycle(currentCycleKey(cutoff), cycleSpan);
      return;
    }
    setTimeFilter(value);
  };

  const currentKey = currentCycleKey(cutoff);
  const cycleControls = {
    label: selectionLabel(cycleEnd, cycleSpan),
    caption: rangeCaption(startDate, endDate),
    cutoffText: describeCutoff(cutoff),
    span: cycleSpan,
    spans: SPANS,
    onSpan: (n: number) => applyCycle(cycleEnd, cleanSpan(n)),
    onPrev: () => applyCycle(shiftKey(cycleEnd, -1), cycleSpan),
    onNext: () => applyCycle(shiftKey(cycleEnd, 1), cycleSpan),
    canNext: cycleEnd < currentKey,
    onEditCutoff,
  };

  return {
    timeFilter, handleTimeFilter, startDate, setStartDate, endDate, setEndDate,
    pinnedPeriod, isPinned, pinPeriod, unpinPeriod, restorePinnedPeriod,
    rangeInvalid, activePeriodLabel, cycleEnd, cycleSpan, cycleControls,
  };
}
