// Cortes de mes: el mes natural (1 al 30/31) o un mes que arranca el día de cobro.
// Cada ciclo se llama por el mes en el que TERMINA. Solo cálculos de fechas: no guarda nada.
import { localIsoDate } from './dates';

export type Cutoff =
  | { kind: 'natural' }
  | { kind: 'day'; day: number } // día fijo del mes (1 a 31; si el mes es más corto, el último día)
  | { kind: 'lastBusiness' } // último día hábil (lunes a viernes)
  | { kind: 'nthBusiness'; n: number }; // N-ésimo día hábil del mes

export const NATURAL_CUTOFF: Cutoff = { kind: 'natural' };

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function cleanCutoff(raw: unknown): Cutoff {
  const r = raw as { kind?: unknown; day?: unknown; n?: unknown } | null | undefined;
  if (!r || typeof r !== 'object') return NATURAL_CUTOFF;
  if (r.kind === 'day') {
    const day = Math.trunc(Number(r.day));
    return day >= 1 && day <= 31 ? { kind: 'day', day } : NATURAL_CUTOFF;
  }
  if (r.kind === 'lastBusiness') return { kind: 'lastBusiness' };
  if (r.kind === 'nthBusiness') {
    const n = Math.trunc(Number(r.n));
    return n >= 1 && n <= 20 ? { kind: 'nthBusiness', n } : NATURAL_CUTOFF;
  }
  return NATURAL_CUTOFF;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isBusiness = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;
const iso = (d: Date) => localIsoDate(d);

// Fecha de cobro dentro del mes (month0 = 0 a 11). Con mes natural, el día 1.
export function paydayInMonth(year: number, month0: number, cutoff: Cutoff): Date {
  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  if (cutoff.kind === 'natural') return new Date(year, month0, 1);
  if (cutoff.kind === 'day') return new Date(year, month0, Math.min(cutoff.day, daysInMonth));
  if (cutoff.kind === 'lastBusiness') {
    let d = new Date(year, month0, daysInMonth);
    while (!isBusiness(d)) d = new Date(year, month0, d.getDate() - 1);
    return d;
  }
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month0, day);
    if (isBusiness(d)) {
      count += 1;
      if (count === cutoff.n) return d;
    }
  }
  return new Date(year, month0, daysInMonth);
}

export const monthKey = (year: number, month0: number) => `${year}-${pad(month0 + 1)}`;
const parseKey = (key: string): [number, number] => {
  const [y, m] = key.split('-').map(Number);
  return [y, m - 1];
};

export function shiftKey(key: string, delta: number): string {
  const [y, m] = parseKey(key);
  const d = new Date(y, m + delta, 1);
  return monthKey(d.getFullYear(), d.getMonth());
}

// Ciclo que termina en el mes `key`: natural = 1 al último día; con cobro = del cobro del mes anterior
// hasta el día antes del cobro de ese mes.
export function cycleRange(key: string, cutoff: Cutoff): { start: string; end: string } {
  const [y, m] = parseKey(key);
  if (cutoff.kind === 'natural') {
    return { start: iso(new Date(y, m, 1)), end: iso(new Date(y, m + 1, 0)) };
  }
  const prev = new Date(y, m - 1, 1);
  const start = paydayInMonth(prev.getFullYear(), prev.getMonth(), cutoff);
  const nextPay = paydayInMonth(y, m, cutoff);
  return { start: iso(start), end: iso(new Date(nextPay.getFullYear(), nextPay.getMonth(), nextPay.getDate() - 1)) };
}

// Ciclo en el que cae `today`.
export function currentCycleKey(cutoff: Cutoff, today = new Date()): string {
  const y = today.getFullYear();
  const m = today.getMonth();
  const here = monthKey(y, m);
  if (cutoff.kind === 'natural') return here;
  const todayIso = iso(today);
  return todayIso >= iso(paydayInMonth(y, m, cutoff)) ? shiftKey(here, 1) : here;
}

export const SPANS = [1, 3, 6, 12] as const;
export type Span = (typeof SPANS)[number];

export function cleanSpan(value: unknown): Span {
  return (SPANS as readonly number[]).includes(Number(value)) ? (Number(value) as Span) : 1;
}

// Desde el primer ciclo hasta el último de `span` ciclos que terminan en `endKey`.
export function selectionRange(endKey: string, span: number, cutoff: Cutoff): { start: string; end: string } {
  return {
    start: cycleRange(shiftKey(endKey, -(span - 1)), cutoff).start,
    end: cycleRange(endKey, cutoff).end,
  };
}

// Ciclos anteriores de igual largo, para comparar.
export function previousSelection(endKey: string, span: number, cutoff: Cutoff) {
  const prevEnd = shiftKey(endKey, -span);
  return { ...selectionRange(prevEnd, span, cutoff), label: `vs ${selectionLabel(prevEnd, span, new Date(9999, 0, 1))}` };
}

const nameOf = (key: string) => MONTH_NAMES[parseKey(key)[1]];

// "Diciembre", "Oct – Dic" o con año cuando no es el actual. Nombra cada ciclo por el mes en que termina.
export function selectionLabel(endKey: string, span: number, now = new Date()): string {
  const [endY] = parseKey(endKey);
  const withYear = endY !== now.getFullYear();
  if (span === 1) return withYear ? `${nameOf(endKey)} ${endY}` : nameOf(endKey);
  const startKey = shiftKey(endKey, -(span - 1));
  const [startY, startM] = parseKey(startKey);
  const a = MONTH_NAMES[startM].slice(0, 3);
  const b = MONTH_NAMES[parseKey(endKey)[1]].slice(0, 3);
  if (startY === endY) return withYear ? `${a} – ${b} ${endY}` : `${a} – ${b}`;
  return `${a} ${startY} – ${b} ${endY}`;
}

// "30 nov – 30 dic"
export function rangeCaption(start: string, end: string): string {
  const fmt = (s: string) => {
    const [, m, d] = s.split('-').map(Number);
    return `${d} ${MONTH_SHORT[m - 1]}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

export function describeCutoff(cutoff: Cutoff): string {
  if (cutoff.kind === 'natural') return 'Mes natural (del 1 al último día)';
  if (cutoff.kind === 'day') return `Desde el día ${cutoff.day} de cada mes`;
  if (cutoff.kind === 'lastBusiness') return 'Desde el último día hábil de cada mes';
  return `Desde el ${cutoff.n}.º día hábil de cada mes`;
}
