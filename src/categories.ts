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
  createdAt?: any;
}

export const DEFAULT_CATEGORIES: Record<TransactionType, string[]> = {
  expense: ['Comida', 'Transporte', 'Ropa', 'Impuestos', 'Uber', 'Shows', 'Recreativo', 'Transferencias', 'Otros'],
  income: ['Sueldo', 'Transferencias', 'Ventas', 'Otros'],
  refund: ['Devolución/Promoción', 'Transferencias', 'Otros'],
  saving: ['Plazo Fijo', 'FCI', 'Dólares', 'Efectivo', 'Otros'],
};

// "Otros" is the catch-all, so it stays at the bottom instead of mid-list.
export const sortCategories = (categories: string[]) =>
  [...new Set(categories)].sort((a, b) => {
    if (a === 'Otros' || b === 'Otros') return a === 'Otros' ? (b === 'Otros' ? 0 : 1) : -1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  });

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
  
  const social = ['Social', 'Shows', 'Recreativo', 'Salidas', 'Cine', 'Teatro', 'Restaurante', 'Bar'];
  const transporte = ['Transporte', 'Uber', 'Nafta', 'Combustible', 'Taxi', 'Cabify', 'Estacionamiento'];
  
  const catLower = category.toLowerCase();
  if (social.some(s => catLower.includes(s.toLowerCase()))) return 'Social';
  if (transporte.some(t => catLower.includes(t.toLowerCase()))) return 'Transporte';
  
  return category;
};
