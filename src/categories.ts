// Shared movement types and the default category lists.

export type TransactionType = 'expense' | 'income' | 'refund' | 'saving';

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  usd?: number | null; // solo en ahorros: cuántos dólares fueron (negativo si es un retiro). `amount` sigue en pesos
  createdAt?: any;
}

// Lista básica, pensada para cualquiera. Las de versiones anteriores (Uber, Shows, Recreativo...) ya no se
// ofrecen de entrada, pero siguen apareciendo a quien las usó: ver categoryChoices.
export const DEFAULT_CATEGORIES: Record<TransactionType, string[]> = {
  expense: [
    'Comida', 'Salidas', 'Transporte', 'Hogar', 'Servicios', 'Suscripciones', 'Salud', 'Deporte',
    'Cuidado personal', 'Ropa', 'Regalos', 'Viajes', 'Educación', 'Impuestos', 'Otros',
  ],
  income: ['Sueldo', 'Trabajos extra', 'Ventas', 'Intereses', 'Transferencias', 'Otros'],
  refund: ['Devolución/Promoción', 'Transferencias', 'Otros'],
  saving: ['Plazo Fijo', 'FCI', 'Dólares', 'Acciones', 'Efectivo', 'Otros'],
};

// "Otros" is the catch-all, so it stays at the bottom instead of mid-list.
export const sortCategories = (categories: string[]) =>
  [...new Set(categories)].sort((a, b) => {
    if (a === 'Otros' || b === 'Otros') return a === 'Otros' ? (b === 'Otros' ? 0 : 1) : -1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  });

// Para comparar nombres: sin mayúsculas, tildes ni signos.
const plain = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export const sameName = (a: string, b: string) => plain(a) !== '' && plain(a) === plain(b);

// Palabras enteras, también en plural: "Bar" es una salida, "Barbería" no.
const anyWord = (words: string[]) => new RegExp(`\\b(?:${words.join('|')})(?:s|es)?\\b`);
const GOING_OUT = anyWord(['social', 'show', 'recreativo', 'salida', 'cine', 'teatro', 'restaurante', 'bar']);
const TRANSPORT = anyWord(['transporte', 'uber', 'nafta', 'combustible', 'taxi', 'cabify', 'estacionamiento']);

export type CategoryChoices = { basic: string[]; own: string[] };

// Lo que se ofrece al elegir: las básicas, y aparte las propias (las que agregó la persona y cualquiera
// que ya tenga en uso, así ninguna categoría vieja desaparece). Los ajustes no se eligen a mano.
export function categoryChoices(type: TransactionType, custom: string[], used: { type: string; category: string }[], hidden: string[] = []): CategoryChoices {
  const basic = DEFAULT_CATEGORIES[type] ?? [];
  const shown = (name: string) => name === 'Otros' || !hidden.includes(name); // "Otros" siempre está
  const names = [...(custom ?? []), ...used.filter((row) => row.type === type).map((row) => row.category)];
  return {
    basic: sortCategories(basic.filter(shown)),
    own: sortCategories(names.filter((name) => name && name !== 'Ajuste' && !basic.includes(name) && shown(name))),
  };
}

// Con cuál arranca el formulario: la primera básica que no esté oculta.
export const firstCategory = (type: TransactionType, choices: CategoryChoices) =>
  DEFAULT_CATEGORIES[type].find((name) => choices.basic.includes(name)) ?? 'Otros';

export const getGroupedCategory = (category: string, type: TransactionType, description?: string) => {
  if (type === 'saving') {
    const desc = description?.toLowerCase() || '';
    if (category === 'FCI' || category === 'Ahorros' || category === 'Otros') {
      if (desc.includes('mercado pago') || desc.includes('mp')) return 'FCI Mercado Pago';
      if (desc.includes('cocos')) return 'FCI Cocos';
      if (desc.includes('personal pay')) return 'FCI Personal Pay';
      if (desc.includes('naranja x')) return 'FCI Naranja X';
      if (desc.includes('ualla') || desc.includes('uala')) return 'FCI Ualá';
      if (desc.includes('santander')) return 'FCI Santander';
      if (desc.includes('galicia')) return 'FCI Galicia';
      if (desc.includes('bbva')) return 'FCI BBVA';
    }
    return category;
  }
  
  if (GOING_OUT.test(plain(category))) return 'Salidas';
  if (TRANSPORT.test(plain(category))) return 'Transporte';

  return category;
};

// Biggest categories of one movement type, grouped the same way as the charts.
export function topCategories(
  transactions: Pick<Transaction, 'type' | 'category' | 'description' | 'amount'>[],
  type: TransactionType,
  limit = 5,
): { items: { name: string; value: number }[]; total: number } {
  const grouped = new Map<string, number>();
  let total = 0;
  for (const t of transactions) {
    if (t.type !== type) continue;
    const amount = Number(t.amount) || 0;
    if (amount <= 0) continue;
    const name = getGroupedCategory(t.category, t.type, t.description);
    grouped.set(name, (grouped.get(name) ?? 0) + amount);
    total += amount;
  }
  const items = [...grouped.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
  return { items, total };
}
