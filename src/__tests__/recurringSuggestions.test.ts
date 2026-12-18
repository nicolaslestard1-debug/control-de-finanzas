import { describe, expect, it } from 'vitest';
import { cleanDismissed, recurringSuggestions, suggestionKey, type SuggestionRow } from '../recurringSuggestions';

let n = 0;
const tx = (description: string, amount: number, date: string, extra: Partial<SuggestionRow> = {}): SuggestionRow => ({
  id: `t${n++}`,
  type: 'expense',
  amount,
  category: 'Otros',
  description,
  date,
  ...extra,
});

const NOW = new Date(2026, 11, 18); // 18 dic 2026

describe('recurringSuggestions', () => {
  it('normalizes descriptions', () => {
    expect(suggestionKey('  Netflíx  ')).toBe('netflix');
    expect(suggestionKey('Netflix (Automático)')).toBe('netflix');
    expect(suggestionKey('Celu · cuota 2/6')).toBe('celu');
    expect(suggestionKey('Alquiler 2026')).toBe('alquiler');
  });

  it('suggests a bill paid in 3 recent months, with the latest amount and usual day', () => {
    const result = recurringSuggestions(
      [
        tx('Netflix', 9000, '2026-09-05', { category: 'Recreativo' }),
        tx('netflix', 9500, '2026-10-06', { category: 'Recreativo' }),
        tx('Netflix', 11000, '2026-11-05', { category: 'Recreativo' }),
      ],
      [],
      [],
      NOW,
    );
    expect(result).toEqual([
      { key: 'netflix', description: 'Netflix', category: 'Recreativo', amount: 11000, dayOfMonth: 5, months: 3, lastDate: '2026-11-05' },
    ]);
  });

  it('needs 3 different months that are still recent', () => {
    expect(recurringSuggestions([tx('Gym', 1, '2026-11-01'), tx('Gym', 1, '2026-12-01')], [], [], NOW)).toEqual([]);
    // Stopped paying two months ago.
    expect(recurringSuggestions([tx('Gym', 1, '2026-08-01'), tx('Gym', 1, '2026-09-01'), tx('Gym', 1, '2026-10-01')], [], [], NOW)).toEqual([]);
    // Too old to count.
    expect(recurringSuggestions([tx('Gym', 1, '2026-06-01'), tx('Gym', 1, '2026-07-01'), tx('Gym', 1, '2026-12-01')], [], [], NOW)).toEqual([]);
  });

  it('ignores habits, wildly different amounts and empty descriptions', () => {
    const months = ['2026-10', '2026-11', '2026-12'];
    const super_ = months.flatMap((m) => [tx('Coto', 30000, `${m}-02`), tx('Coto', 25000, `${m}-09`), tx('Coto', 28000, `${m}-16`)]);
    const varied = months.map((m, i) => tx('Mercado Libre', [5000, 60000, 12000][i], `${m}-10`));
    const blank = months.map((m) => tx('Sin descripción', 1000, `${m}-01`));
    expect(recurringSuggestions([...super_, ...varied, ...blank], [], [], NOW)).toEqual([]);
  });

  it('skips what is already a Fijo, automatic charges and dismissed ones', () => {
    const months = ['2026-10', '2026-11', '2026-12'];
    const rows = [
      ...months.map((m) => tx('Alquiler depto', 500000, `${m}-01`)),
      ...months.map((m) => tx('Spotify', 3000, `${m}-03`)),
      ...months.map((m) => tx('Expensas (Automático)', 80000, `${m}-10`, { recurringId: 'r1' })),
      ...months.map((m) => tx('Seguro auto', 40000, `${m}-15`, { id: `recur_x_${m}` })),
      ...months.map((m) => tx('Internet', 25000, `${m}-20`)),
    ];
    const result = recurringSuggestions(rows, [{ description: 'Alquiler' }], ['spotify'], NOW);
    expect(result.map((s) => s.description)).toEqual(['Internet']);
  });

  it('only counts expenses', () => {
    const months = ['2026-10', '2026-11', '2026-12'];
    expect(recurringSuggestions(months.map((m) => tx('Sueldo', 1, `${m}-01`, { type: 'income' })), [], [], NOW)).toEqual([]);
  });

  it('cleans the dismissed list', () => {
    expect(cleanDismissed(['a', 'a', '', 3, 'b'])).toEqual(['a', 'b']);
    expect(cleanDismissed(null)).toEqual([]);
  });
});
