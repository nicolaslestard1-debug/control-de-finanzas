import { describe, it, expect } from 'vitest';
import { getMovementIcon, normalizeText, prefersDarkGlyph } from '../movementIcon';

const icon = (description: string, category = 'Otros', type: 'expense' | 'income' | 'refund' | 'saving' = 'expense') =>
  getMovementIcon({ description, category, type });

describe('getMovementIcon', () => {
  it('uses the official logo for known brands, ignoring case and accents', () => {
    expect(icon('NETFLIX diciembre')).toMatchObject({ kind: 'logo', title: 'Netflix' });
    expect(icon('Spotify Premium')).toMatchObject({ kind: 'logo', title: 'Spotify' });
    expect(icon("McDonald's Palermo")).toMatchObject({ kind: 'logo', title: "McDonald's" });
    expect(icon('Suscripción iCloud')).toMatchObject({ kind: 'logo', title: 'iCloud' });
  });

  it('prefers the more specific brand', () => {
    expect(icon('YouTube Music')).toMatchObject({ title: 'YouTube Music' });
    expect(icon('YouTube Premium')).toMatchObject({ title: 'YouTube' });
  });

  it('recognises the brand from the category too (default "Uber" category)', () => {
    expect(icon('', 'Uber')).toMatchObject({ kind: 'logo', title: 'Uber' });
  });

  it('shows initials on the brand color for local brands without a bundled logo', () => {
    expect(icon('Pedido Rappi', 'Comida')).toMatchObject({ kind: 'monogram', title: 'Rappi', label: 'R' });
    expect(icon('compra mercado libre')).toMatchObject({ kind: 'monogram', title: 'Mercado Libre' });
    expect(icon('Disney+')).toMatchObject({ kind: 'monogram', title: 'Disney+' });
  });

  it('only matches whole words', () => {
    // "pineapple" is not Apple, "gastos" is not "gas", "maximo" is not anything.
    expect(icon('jugo pineapple', 'Comida')).toEqual({ kind: 'emoji', emoji: '🍔' });
    expect(icon('gastos varios', 'Otros')).toEqual({ kind: 'emoji', emoji: '🛍️' });
  });

  it('falls back to an emoji for the category, then the description, then the type', () => {
    expect(icon('almuerzo', 'Comida')).toEqual({ kind: 'emoji', emoji: '🍔' });
    expect(icon('', 'Impuestos')).toEqual({ kind: 'emoji', emoji: '🧾' });
    expect(icon('Regalo cumple mamá', 'Otros')).toEqual({ kind: 'emoji', emoji: '🎁' });
    expect(icon('', 'Sueldo', 'income')).toEqual({ kind: 'emoji', emoji: '💼' });
    expect(icon('', 'Plazo Fijo', 'saving')).toEqual({ kind: 'emoji', emoji: '🏦' });
    expect(icon('', 'Otros', 'saving')).toEqual({ kind: 'emoji', emoji: '🐷' });
    expect(icon('', 'Otros', 'income')).toEqual({ kind: 'emoji', emoji: '💰' });
  });

  it('copes with missing text', () => {
    expect(getMovementIcon({ type: 'refund' } as never)).toEqual({ kind: 'emoji', emoji: '↩️' });
  });
});

describe('helpers', () => {
  it('normalizes text', () => {
    expect(normalizeText('  Café — Ñandú! ')).toBe('cafe nandu');
  });
  it('picks a dark glyph only on light brand colors', () => {
    expect(prefersDarkGlyph('FFE600')).toBe(true);
    expect(prefersDarkGlyph('E50914')).toBe(false);
    expect(prefersDarkGlyph('000000')).toBe(false);
  });
});
