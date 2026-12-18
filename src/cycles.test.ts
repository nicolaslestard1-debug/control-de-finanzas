import { describe, expect, it } from 'vitest';
import {
  cleanCutoff, cycleRange, currentCycleKey, paydayInMonth, previousSelection, selectionLabel, selectionRange, shiftKey,
} from './cycles';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('cleanCutoff', () => {
  it('cae en mes natural si el dato no sirve', () => {
    expect(cleanCutoff(null)).toEqual({ kind: 'natural' });
    expect(cleanCutoff({ kind: 'day', day: 40 })).toEqual({ kind: 'natural' });
    expect(cleanCutoff({ kind: 'nthBusiness', n: 0 })).toEqual({ kind: 'natural' });
    expect(cleanCutoff({ kind: 'raro' })).toEqual({ kind: 'natural' });
  });
  it('acepta las reglas válidas', () => {
    expect(cleanCutoff({ kind: 'day', day: 5 })).toEqual({ kind: 'day', day: 5 });
    expect(cleanCutoff({ kind: 'lastBusiness' })).toEqual({ kind: 'lastBusiness' });
    expect(cleanCutoff({ kind: 'nthBusiness', n: 5 })).toEqual({ kind: 'nthBusiness', n: 5 });
  });
});

describe('paydayInMonth', () => {
  it('último día hábil: 30 de noviembre de 2025 es domingo, así que sería el viernes 28', () => {
    expect(iso(paydayInMonth(2025, 10, { kind: 'lastBusiness' }))).toBe('2025-11-28');
  });
  it('último día hábil: 31 de diciembre de 2026 es jueves', () => {
    expect(iso(paydayInMonth(2026, 11, { kind: 'lastBusiness' }))).toBe('2026-12-31');
  });
  it('quinto día hábil de diciembre de 2026 (1 martes) es el lunes 7', () => {
    expect(iso(paydayInMonth(2026, 11, { kind: 'nthBusiness', n: 5 }))).toBe('2026-12-07');
  });
  it('día 31 en un mes corto cae en el último día', () => {
    expect(iso(paydayInMonth(2026, 1, { kind: 'day', day: 31 }))).toBe('2026-02-28');
  });
});

describe('cycleRange', () => {
  it('mes natural', () => {
    expect(cycleRange('2026-02', { kind: 'natural' })).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
  it('cobro el 5: el ciclo de diciembre va del 5 de noviembre al 4 de diciembre', () => {
    expect(cycleRange('2026-12', { kind: 'day', day: 5 })).toEqual({ start: '2026-11-05', end: '2026-12-04' });
  });
  it('último día hábil: diciembre va del 30 de noviembre al 30 de diciembre (2026)', () => {
    expect(cycleRange('2026-12', { kind: 'lastBusiness' })).toEqual({ start: '2026-11-30', end: '2026-12-30' });
  });
  it('los ciclos seguidos no se pisan ni dejan días sueltos', () => {
    const c = { kind: 'lastBusiness' } as const;
    for (let i = 0; i < 24; i++) {
      const k = shiftKey('2025-01', i);
      const next = cycleRange(shiftKey(k, 1), c);
      const d = new Date(cycleRange(k, c).end + 'T00:00:00');
      d.setDate(d.getDate() + 1);
      expect(iso(d)).toBe(next.start);
    }
  });
});

describe('currentCycleKey', () => {
  it('antes del cobro es el ciclo del mes; desde el cobro pasa al siguiente', () => {
    const c = { kind: 'lastBusiness' } as const;
    expect(currentCycleKey(c, new Date(2026, 11, 18))).toBe('2026-12');
    expect(currentCycleKey(c, new Date(2026, 11, 31))).toBe('2027-01');
  });
  it('mes natural es siempre el mes de hoy', () => {
    expect(currentCycleKey({ kind: 'natural' }, new Date(2026, 11, 31))).toBe('2026-12');
  });
});

describe('selecciones largas', () => {
  it('3 ciclos naturales que terminan en diciembre', () => {
    expect(selectionRange('2026-12', 3, { kind: 'natural' })).toEqual({ start: '2026-10-01', end: '2026-12-31' });
  });
  it('compara contra los 3 ciclos anteriores', () => {
    const p = previousSelection('2026-12', 3, { kind: 'natural' });
    expect(p.start).toBe('2026-07-01');
    expect(p.end).toBe('2026-09-30');
  });
  it('nombres', () => {
    const now = new Date(2026, 11, 18);
    expect(selectionLabel('2026-12', 1, now)).toBe('Diciembre');
    expect(selectionLabel('2026-12', 3, now)).toBe('Oct – Dic');
    expect(selectionLabel('2025-11', 1, now)).toBe('Noviembre 2025');
    expect(selectionLabel('2026-03', 6, now)).toBe('Oct 2025 – Mar 2026');
  });
});
