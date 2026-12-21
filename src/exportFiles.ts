// Descargas de movimientos en CSV y Excel. Solo leen.
import type { Transaction } from './categories';

const TYPE_LABEL: Record<Transaction['type'], string> = { expense: 'Gasto', income: 'Ingreso', refund: 'Reembolso', saving: 'Ahorro' };

// Por fecha, después por categoría y, al final, del monto más alto al más bajo.
export function sortForExport(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    return b.amount - a.amount;
  });
}

export function toCsv(transactions: Transaction[]): string {
  const headers = ['ID', 'Tipo', 'Monto', 'Categoría', 'Descripción', 'Fecha'];
  const rows = sortForExport(transactions).map((t) => [
    t.id,
    TYPE_LABEL[t.type],
    t.amount,
    t.category,
    `"${t.description.replace(/"/g, '""')}"`,
    t.date,
  ]);
  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

export function downloadCsv(transactions: Transaction[]): void {
  const blob = new Blob([toCsv(transactions)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'finanzas.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadExcel(XLSX: typeof import('xlsx'), transactions: Transaction[]): void {
  const data = sortForExport(transactions).map((t) => ({
    'Fecha': t.date,
    'Tipo': TYPE_LABEL[t.type],
    'Categoría': t.category,
    'Monto': t.amount,
    'Descripción': t.description,
    'ID': t.id,
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(data), 'Finanzas');
  XLSX.writeFile(workbook, 'finanzas.xlsx');
}
