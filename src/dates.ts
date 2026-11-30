const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// toISOString() reports the UTC day, which in Argentina is already tomorrow from 21:00.
export function localIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// new Date('YYYY-MM-DD') is UTC midnight, which shows as the previous day west of UTC.
export function parseIsoDate(iso: string): Date | null {
  const match = ISO_DATE.exec(iso);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function formatTransactionDate(iso: string): string {
  const date = parseIsoDate(iso) ?? new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
}
