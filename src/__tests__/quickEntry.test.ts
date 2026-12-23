import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../categories';
import { guessCategory, parseQuickEntry, type QuickType } from '../quickEntry';

const categories = (_type: QuickType) => ['Comida', 'Transporte', 'Otros'];

describe('quick entry', () => {
  it('reads several entries separated by commas', () => {
    const { items, skipped } = parseQuickEntry('café 2800, uber 3200', categories);
    expect(skipped).toEqual([]);
    expect(items.map((item) => item.amount)).toEqual([2800, 3200]);
    expect(items.every((item) => item.type === 'expense')).toBe(true);
  });

  it('skips text without an amount instead of guessing', () => {
    const { items, skipped } = parseQuickEntry('hola', categories);
    expect(items).toEqual([]);
    expect(skipped).toEqual(['hola']);
  });

  it('always returns a category from the available ones', () => {
    const { items } = parseQuickEntry('almuerzo 5000', categories);
    expect(categories('expense')).toContain(items[0].category);
  });

  it('reads the iPhone dictation "40,000" as forty thousand', () => {
    const { items, skipped } = parseQuickEntry('40,000 regalo', categories);
    expect(skipped).toEqual([]);
    expect(items).toHaveLength(1);
    expect(items[0].amount).toBe(40000);
    expect(items[0].description).toBe('Regalo');
  });

  it('handles several entries where each amount has a thousands comma', () => {
    const { items, skipped } = parseQuickEntry('café 2,800, uber 3,200', categories);
    expect(skipped).toEqual([]);
    expect(items.map((item) => item.amount)).toEqual([2800, 3200]);
  });

  it('handles millions written with commas', () => {
    expect(parseQuickEntry('auto 1,250,000', categories).items[0].amount).toBe(1250000);
  });

  it('still reads a decimal comma and the "mil" word', () => {
    expect(parseQuickEntry('café 2,5 mil', categories).items[0].amount).toBe(2500);
    expect(parseQuickEntry('regalo 40 mil', categories).items[0].amount).toBe(40000);
    expect(parseQuickEntry('regalo 40.000', categories).items[0].amount).toBe(40000);
  });

  it('keeps entries separated by a comma apart', () => {
    const { items } = parseQuickEntry('café 2800, uber 3200', categories);
    expect(items.map((item) => item.amount)).toEqual([2800, 3200]);
  });
});

describe('adivina la categoría con la lista básica', () => {
  const guess = (text: string, options = DEFAULT_CATEGORIES.expense) => guessCategory(text, 'expense', options, []);
  it.each([
    ['Uber a la ofi', 'Transporte'], ['Netflix', 'Suscripciones'], ['Alquiler', 'Hogar'], ['Luz', 'Servicios'], ['Gas', 'Servicios'],
    ['Gaseosas', 'Otros'], ['Farmacia', 'Salud'], ['Gimnasio', 'Deporte'], ['Peluquería', 'Cuidado personal'], ['Barbería', 'Cuidado personal'],
    ['Bar con amigos', 'Salidas'], ['Regalo mamá', 'Regalos'], ['Kiosko', 'Comida'], ['Vuelo', 'Viajes'], ['Libro', 'Educación'],
  ])('%s → %s', (text, category) => expect(guess(text)).toBe(category));

  it('respeta la categoría propia de quien todavía la usa', () => {
    expect(guess('Uber a la ofi', [...DEFAULT_CATEGORIES.expense, 'Uber'])).toBe('Uber');
  });
});
