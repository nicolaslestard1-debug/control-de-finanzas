export type QuickType = 'expense' | 'income' | 'refund' | 'saving';

export type QuickItem = {
  description: string;
  amount: number;
  type: QuickType;
  category: string;
};

export type KnownTransaction = { description: string; category: string; type: string };

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\(automatico\)\s*$/, '')
    .replace(/\s*·\s*cuota \d+\/\d+$/, '')
    .trim();
}

// words: alcanza con que una palabra empiece así ("super" → "supermercado"). exact: la palabra entera ("bar", no "barbería").
const KEYWORDS: Array<{ category: string; words: string[]; exact?: string[] }> = [
  { category: 'Uber', words: ['uber'] }, // solo a quien ya usa esa categoría
  { category: 'Transporte', words: ['uber', 'cabify', 'didi', 'taxi', 'remis', 'nafta', 'combustible', 'sube', 'colectivo', 'bondi', 'subte', 'tren', 'peaje', 'estacionamiento', 'cochera'] },
  { category: 'Comida', words: ['cafe', 'cortado', 'medialuna', 'almuerzo', 'cena', 'desayuno', 'merienda', 'super', 'supermercado', 'chino', 'verduleria', 'carniceria', 'panaderia', 'empanada', 'pizza', 'sushi', 'hamburguesa', 'rappi', 'pedidosya', 'delivery', 'kiosco', 'kiosko', 'helado', 'comida', 'mercado'] },
  { category: 'Ropa', words: ['ropa', 'remera', 'zapatilla', 'pantalon', 'campera', 'buzo', 'jean', 'zapato', 'camisa', 'vestido'] },
  { category: 'Impuestos', words: ['impuesto', 'abl', 'monotributo', 'afip', 'arca', 'arba', 'agip', 'patente', 'iibb'] },
  { category: 'Suscripciones', words: ['netflix', 'spotify', 'disney', 'hbo', 'icloud', 'suscripcion', 'streaming'] },
  { category: 'Salidas', words: ['show', 'recital', 'entrada', 'teatro', 'cine', 'concierto', 'birra', 'cerveza', 'boliche', 'salida', 'restaurant'], exact: ['bar', 'bares'] },
  { category: 'Hogar', words: ['alquiler', 'expensa', 'mueble', 'electrodomestico', 'ferreteria'] },
  { category: 'Servicios', words: ['internet', 'wifi', 'celular', 'edenor', 'edesur', 'metrogas', 'aysa'], exact: ['luz', 'gas'] },
  { category: 'Salud', words: ['farmacia', 'medico', 'medicamento', 'remedio', 'dentista', 'terapia', 'psicolog', 'prepaga'] },
  { category: 'Deporte', words: ['gimnasio', 'futbol', 'padel', 'tenis', 'natacion'], exact: ['gym'] },
  { category: 'Cuidado personal', words: ['peluqueria', 'barberia', 'manicura', 'perfume', 'maquillaje'] },
  { category: 'Regalos', words: ['regalo'] },
  { category: 'Viajes', words: ['vuelo', 'hotel', 'hostel', 'pasaje', 'vacaciones', 'airbnb'] },
  { category: 'Educación', words: ['curso', 'libro', 'facultad', 'universidad', 'colegio', 'apunte'] },
  { category: 'Devolución/Promoción', words: ['reintegro', 'devolucion', 'promocion', 'reembolso', 'cashback'] },
  { category: 'Transferencias', words: ['transferencia', 'transferi'] },
  { category: 'Sueldo', words: ['sueldo', 'salario', 'aguinaldo'] },
  { category: 'Trabajos extra', words: ['freelance', 'changa', 'honorario'] },
  { category: 'Intereses', words: ['interes', 'rendimiento'] },
  { category: 'Ventas', words: ['venta', 'vendi'] },
  { category: 'Plazo Fijo', words: ['plazo fijo'] },
  { category: 'FCI', words: ['fci', 'fondo comun'] },
  { category: 'Dólares', words: ['dolar', 'dolares', 'usd'] },
  { category: 'Acciones', words: ['accion', 'cedear'] },
];

const INCOME_HINTS = ['cobre', 'me pagaron', 'me transfirieron', 'ingreso', 'sueldo', 'salario', 'aguinaldo', 'vendi', 'venta'];
const SAVING_HINTS = ['ahorre', 'ahorro', 'plazo fijo', 'fci', 'compre dolares', 'compre usd'];
const REFUND_HINTS = ['reintegro', 'devolucion', 'me devolvieron', 'reembolso'];

const MULTIPLIERS: Record<string, number> = { k: 1000, mil: 1000, luca: 1000, lucas: 1000, palo: 1000000, palos: 1000000, millon: 1000000, millones: 1000000 };

// "2.800" is thousands in Argentina; "2.5" or "2,5" (only next to k/mil) is a decimal.
const AMOUNT = /\$?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?(?:\s*(k|mil|lucas?|palos?|millon(?:es)?)\b)?/i;

function parseAmount(match: RegExpExecArray): number {
  const whole = Number(match[1].replace(/\./g, ''));
  const decimals = match[2] ? Number(`0.${match[2]}`) : 0;
  const multiplier = match[3] ? MULTIPLIERS[normalize(match[3])] ?? 1 : 1;
  return Math.round((whole + decimals) * multiplier * 100) / 100;
}

// The iPhone keyboard writes "40 mil" as "40,000" (comma as thousands separator).
// Turn those into the dotted form the rest of the parser already understands, so the
// comma is not taken for a separator between two entries. "2,5" (decimal) stays as is.
export function fixThousandsCommas(text: string): string {
  return text.replace(/(?<![\d.,])(\d{1,3})((?:,\d{3})+)(?!\d)/g, (_match, head: string, rest: string) => head + rest.replace(/,/g, '.'));
}

function splitEntries(text: string): string[] {
  return text
    .split(/[\n;]+|,(?!\d{1,2}(?:\s*(?:k|mil|lucas?)\b|\s*$|\s*[,;\n]))/i)
    .flatMap((part) => part.split(/\s+(?:y|e|mas|más)\s+(?=[^\d]*[a-záéíóúñ][^\d]*\d|\d)/i))
    .map((part) => part.trim())
    .filter(Boolean);
}

function cleanDescription(text: string): string {
  let cleaned = text.replace(/\b(pesos|mangos|ars)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  let previous = '';
  while (cleaned !== previous) {
    previous = cleaned;
    cleaned = cleaned
      .replace(/^(gaste|gasté|pague|pagué|compre|compré|cobre|cobré|un|una|unos|unas|de|del|en|por|el|la|los|las|al)\s+/i, '')
      .replace(/\s+(de|del|en|por|el|la)$/i, '')
      .trim();
  }
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : '';
}

function guessType(text: string): QuickType {
  const normalized = normalize(text);
  if (REFUND_HINTS.some((hint) => normalized.includes(hint))) return 'refund';
  if (SAVING_HINTS.some((hint) => normalized.includes(hint))) return 'saving';
  if (INCOME_HINTS.some((hint) => normalized.includes(hint))) return 'income';
  return 'expense';
}

export function guessCategory(
  description: string,
  type: QuickType,
  options: string[],
  history: KnownTransaction[]
): string {
  const normalized = normalize(description);
  const fallback = options.includes('Otros') ? 'Otros' : options[0] ?? 'Otros';
  if (!normalized) return fallback;

  const previous = history.find((row) => row.type === type && normalize(row.description) === normalized && options.includes(row.category));
  if (previous) return previous.category;

  const words = normalized.split(/\s+/);
  const byName = options.find((option) => {
    const name = normalize(option);
    return name !== 'otros' && (words.includes(name) || normalized.includes(name));
  });
  if (byName) return byName;

  for (const { category, words: keywords, exact = [] } of KEYWORDS) {
    if (!options.includes(category)) continue;
    if (exact.some((keyword) => words.includes(keyword)) || keywords.some((keyword) => (keyword.includes(' ') ? normalized.includes(keyword) : words.some((word) => word.startsWith(keyword))))) {
      return category;
    }
  }

  const partial = history.find((row) => row.type === type && options.includes(row.category) && normalize(row.description).split(/\s+/)[0] === words[0]);
  if (partial) return partial.category;

  return fallback;
}

export function parseQuickEntry(
  text: string,
  categoriesFor: (type: QuickType) => string[],
  history: KnownTransaction[] = []
): { items: QuickItem[]; skipped: string[] } {
  const items: QuickItem[] = [];
  const skipped: string[] = [];
  for (const entry of splitEntries(fixThousandsCommas(text))) {
    const match = AMOUNT.exec(entry);
    if (!match) {
      skipped.push(entry);
      continue;
    }
    const amount = parseAmount(match);
    if (!(amount > 0)) {
      skipped.push(entry);
      continue;
    }
    const rest = `${entry.slice(0, match.index)} ${entry.slice(match.index + match[0].length)}`;
    const type = guessType(entry);
    const description = cleanDescription(rest);
    const options = categoriesFor(type);
    const category = guessCategory(description, type, options, history);
    items.push({ description: description || category, amount, type, category });
  }
  return { items, skipped };
}
