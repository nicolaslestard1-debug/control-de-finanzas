// Picks the picture shown next to a movement: a brand logo when the description
// (or category) names a known brand, otherwise an emoji for its category.
// Pure and derived on the fly: nothing is stored, so old movements get it too.
import { BRAND_GLYPHS } from './brandGlyphs';
import type { TransactionType } from './categories';

export type MovementIcon =
  | { kind: 'logo'; title: string; hex: string; path: string }
  | { kind: 'monogram'; title: string; hex: string; label: string }
  | { kind: 'emoji'; emoji: string };

// Lowercase, no accents, punctuation turned into spaces: "McDonald's — Palermo" → "mcdonald s palermo".
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

// Matches whole words (or whole phrases), also in plural: "venta" matches "ventas",
// but "gas" does not match "gastos".
function wordsRegex(words: string[]): RegExp {
  const escaped = words.map((w) => normalizeText(w).replace(/[+]/g, '\\+'));
  return new RegExp(`(?:^| )(?:${escaped.join('|')})(?:s|es)?(?= |$)`);
}

type BrandRule =
  | { words: string[]; glyph: keyof typeof BRAND_GLYPHS }
  | { words: string[]; title: string; hex: string; label: string };

// Order matters: more specific names first ("youtube music" before "youtube").
// Brands with an official logo use it; local brands without one get their
// initials on the brand color.
const BRAND_RULES: BrandRule[] = [
  { words: ['youtube music'], glyph: 'youtubemusic' },
  { words: ['youtube', 'youtube premium'], glyph: 'youtube' },
  { words: ['google play'], glyph: 'googleplay' },
  { words: ['google', 'google one'], glyph: 'google' },
  { words: ['icloud'], glyph: 'icloud' },
  { words: ['apple', 'itunes', 'app store', 'apple music', 'apple tv'], glyph: 'apple' },
  { words: ['netflix'], glyph: 'netflix' },
  { words: ['spotify'], glyph: 'spotify' },
  { words: ['uber', 'uber eats', 'ubereats'], glyph: 'uber' },
  { words: ['mercado pago', 'mercadopago', 'mp'], glyph: 'mercadopago' },
  { words: ['mercado libre', 'mercadolibre', 'meli'], title: 'Mercado Libre', hex: 'FFE600', label: 'ML' },
  { words: ['shell'], glyph: 'shell' },
  { words: ['movistar'], glyph: 'movistar' },
  { words: ['hbo', 'hbo max'], glyph: 'hbo' },
  { words: ['steam'], glyph: 'steam' },
  { words: ['playstation', 'psn', 'ps plus'], glyph: 'playstation' },
  { words: ['airbnb'], glyph: 'airbnb' },
  { words: ['booking'], glyph: 'bookingdotcom' },
  { words: ['mcdonald', 'mc donald', 'mcdonald s'], glyph: 'mcdonalds' },
  { words: ['carrefour'], glyph: 'carrefour' },
  { words: ['nike'], glyph: 'nike' },
  { words: ['adidas'], glyph: 'adidas' },
  { words: ['claude', 'anthropic'], glyph: 'claude' },
  { words: ['notion'], glyph: 'notion' },
  { words: ['twitch'], glyph: 'twitch' },
  { words: ['duolingo'], glyph: 'duolingo' },
  { words: ['paypal'], glyph: 'paypal' },
  { words: ['visa'], glyph: 'visa' },
  { words: ['mastercard', 'master card'], glyph: 'mastercard' },
  { words: ['tiktok'], glyph: 'tiktok' },
  { words: ['instagram'], glyph: 'instagram' },
  { words: ['dropbox'], glyph: 'dropbox' },
  { words: ['rappi'], title: 'Rappi', hex: 'FF441F', label: 'R' },
  { words: ['pedidos ya', 'pedidosya'], title: 'PedidosYa', hex: 'FA0050', label: 'PY' },
  { words: ['ypf'], title: 'YPF', hex: '0052A5', label: 'YPF' },
  { words: ['disney', 'disney+', 'disney plus'], title: 'Disney+', hex: '113CCF', label: 'D+' },
  { words: ['prime video', 'amazon prime'], title: 'Prime Video', hex: '00A8E1', label: 'PV' },
  { words: ['amazon'], title: 'Amazon', hex: 'FF9900', label: 'a' },
  { words: ['cabify'], title: 'Cabify', hex: '7145D6', label: 'C' },
  { words: ['didi'], title: 'DiDi', hex: 'FC4C02', label: 'D' },
  { words: ['chatgpt', 'openai'], title: 'ChatGPT', hex: '10A37F', label: 'AI' },
  { words: ['xbox', 'game pass'], title: 'Xbox', hex: '107C10', label: 'X' },
  { words: ['claro'], title: 'Claro', hex: 'DA291C', label: 'C' },
  { words: ['santander'], title: 'Santander', hex: 'EC0000', label: 'S' },
  { words: ['galicia'], title: 'Galicia', hex: 'E8722B', label: 'G' },
  { words: ['bbva'], title: 'BBVA', hex: '004481', label: 'B' },
  { words: ['uala', 'ualla'], title: 'Ualá', hex: '3564FD', label: 'U' },
  { words: ['naranja x', 'naranjax'], title: 'Naranja X', hex: 'FE5000', label: 'NX' },
  { words: ['temu'], title: 'Temu', hex: 'FB7701', label: 'T' },
  { words: ['shein'], title: 'Shein', hex: '000000', label: 'S' },
];

const COMPILED_BRANDS = BRAND_RULES.map((rule) => ({ rule, re: wordsRegex(rule.words) }));

const EMOJI_RULES: [string[], string][] = [
  [['regalo'], '🎁'],
  [['delivery'], '🛵'],
  [['super', 'supermercado', 'mercado', 'almacen', 'chino', 'verduleria', 'carniceria', 'dietetica'], '🛒'],
  [['cafe', 'cafeteria'], '☕'],
  [['kiosco', 'kiosko', 'golosina'], '🍬'],
  [['bar', 'cerveza', 'birra', 'trago', 'boliche'], '🍻'],
  [['comida', 'restaurant', 'restaurante', 'resto', 'almuerzo', 'cena', 'desayuno', 'pizza', 'hamburguesa', 'helado', 'panaderia'], '🍔'],
  [['nafta', 'combustible'], '⛽'],
  [['estacionamiento', 'peaje'], '🅿️'],
  [['uber', 'taxi', 'remis'], '🚕'],
  [['transporte', 'colectivo', 'subte', 'sube', 'tren'], '🚌'],
  [['auto', 'mecanico', 'patente', 'vtv'], '🚗'],
  [['ropa', 'zapatilla', 'indumentaria', 'calzado'], '👕'],
  [['impuesto', 'afip', 'arca', 'arba', 'abl', 'monotributo', 'ganancias'], '🧾'],
  [['cine', 'pelicula'], '🎬'],
  [['show', 'recital', 'teatro', 'entrada', 'concierto'], '🎟️'],
  [['recreativo', 'juego', 'salida', 'social', 'cumple', 'fiesta'], '🎉'],
  [['transferencia'], '💸'],
  [['sueldo', 'salario', 'honorario', 'aguinaldo', 'freelance', 'trabajo'], '💼'],
  [['venta'], '🏷️'],
  [['devolucion', 'promocion', 'reintegro', 'cashback', 'reembolso'], '↩️'],
  [['plazo fijo', 'banco'], '🏦'],
  [['fci', 'inversion', 'interes', 'accion', 'cedear', 'bono', 'cripto', 'bitcoin'], '📈'],
  [['dolar', 'usd', 'efectivo'], '💵'],
  [['alquiler', 'expensa', 'hogar', 'casa', 'depto', 'mueble'], '🏠'],
  [['luz', 'gas', 'agua', 'servicio', 'edenor', 'edesur', 'metrogas', 'aysa'], '💡'],
  [['internet', 'wifi', 'celular', 'telefono', 'fibertel', 'telecentro'], '📱'],
  [['salud', 'farmacia', 'medico', 'prepaga', 'obra social', 'dentista', 'osde', 'swiss medical', 'psicologo', 'terapia'], '💊'],
  [['gimnasio', 'gym', 'deporte', 'futbol', 'padel', 'club'], '🏋️'],
  [['educacion', 'curso', 'facultad', 'universidad', 'colegio', 'libro', 'clase'], '📚'],
  [['mascota', 'veterinaria', 'perro', 'gato'], '🐾'],
  [['viaje', 'vuelo', 'hotel', 'vacaciones', 'pasaje', 'hostel'], '✈️'],
  [['suscripcion', 'streaming', 'plataforma'], '📺'],
  [['belleza', 'cuidado personal', 'peluqueria', 'barberia', 'manicura'], '💇'],
  [['tarjeta', 'cuota'], '💳'],
];

const COMPILED_EMOJI = EMOJI_RULES.map(([words, emoji]) => ({ re: wordsRegex(words), emoji }));

const TYPE_EMOJI: Record<TransactionType, string> = {
  expense: '🛍️',
  income: '💰',
  refund: '↩️',
  saving: '🐷',
};

function brandIcon(rule: BrandRule): MovementIcon {
  if ('glyph' in rule) {
    const g = BRAND_GLYPHS[rule.glyph];
    return { kind: 'logo', title: g.title, hex: g.hex, path: g.path };
  }
  return { kind: 'monogram', title: rule.title, hex: rule.hex, label: rule.label };
}

export function getMovementIcon(t: { description?: string; category?: string; type: TransactionType }): MovementIcon {
  const description = normalizeText(t.description ?? '');
  const category = normalizeText(t.category ?? '');

  // A brand in the description wins over the category ("Comida" + "Rappi" → Rappi).
  for (const text of [description, category]) {
    if (!text) continue;
    const hit = COMPILED_BRANDS.find(({ re }) => re.test(text));
    if (hit) return brandIcon(hit.rule);
  }

  // For emoji the category is the more reliable signal, then the description.
  for (const text of [category, description]) {
    if (!text) continue;
    const hit = COMPILED_EMOJI.find(({ re }) => re.test(text));
    if (hit) return { kind: 'emoji', emoji: hit.emoji };
  }

  return { kind: 'emoji', emoji: TYPE_EMOJI[t.type] ?? '💳' };
}

// White glyph on dark brand colors, dark glyph on light ones (Shell, Mercado Libre...).
export function prefersDarkGlyph(hex: string): boolean {
  const n = parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4;
}
