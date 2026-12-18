// Draws the month summary as a 1080×1350 picture (the size WhatsApp and Instagram show whole).
import { budgetLine, formatChange, formatPesos, type MonthSummary } from './monthlySummary';

export const IMAGE_WIDTH = 1080;
export const IMAGE_HEIGHT = 1350;

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

const COLORS = {
  page: '#f4f4f5',
  card: '#ffffff',
  text: '#18181b',
  muted: '#71717a',
  line: '#e4e4e7',
  income: '#059669',
  expense: '#e11d48',
  saving: '#7c3aed',
  balance: '#0284c7',
  good: { bg: '#d1fae5', fg: '#047857' },
  bad: { bg: '#ffe4e6', fg: '#be123c' },
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Shrinks the text until it fits the width.
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number) {
  let current = size;
  ctx.font = font(weight, current);
  while (current > 18 && ctx.measureText(text).width > maxWidth) {
    current -= 2;
    ctx.font = font(weight, current);
  }
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function drawSummary(canvas: HTMLCanvasElement, s: MonthSummary): void {
  canvas.width = IMAGE_WIDTH;
  canvas.height = IMAGE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.textBaseline = 'alphabetic';

  // Page and green header.
  ctx.fillStyle = COLORS.page;
  ctx.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT);
  const header = ctx.createLinearGradient(0, 0, IMAGE_WIDTH, 420);
  header.addColorStop(0, '#059669');
  header.addColorStop(0.55, '#047857');
  header.addColorStop(1, '#115e59');
  ctx.fillStyle = header;
  ctx.fillRect(0, 0, IMAGE_WIDTH, 420);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(IMAGE_WIDTH - 60, 40, 200, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(236,253,245,0.9)';
  ctx.font = font(600, 34);
  ctx.fillText('Mis finanzas', 72, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = font(700, 84);
  ctx.fillText(capitalize(s.title), 72, 210);
  ctx.fillStyle = 'rgba(236,253,245,0.85)';
  ctx.font = font(500, 32);
  ctx.fillText(
    [s.rangeNote, s.partialNote ? `Resumen ${s.partialNote}` : s.rangeNote ? null : 'Resumen del mes'].filter(Boolean).join(' · '),
    72,
    266,
  );

  // Main card.
  const cardX = 48;
  const cardY = 320;
  const cardW = IMAGE_WIDTH - 96;
  roundRect(ctx, cardX, cardY, cardW, 940, 48);
  ctx.fillStyle = COLORS.card;
  ctx.shadowColor = 'rgba(16,24,40,0.10)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 8;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // 2×2 totals.
  const cellW = (cardW - 72 * 2 - 40) / 2;
  const cells: { label: string; value: number; color: string; note?: { text: string; good: boolean | null } }[] = [
    { label: 'Ingresos', value: s.totals.income, color: COLORS.income },
    {
      label: 'Gastos',
      value: s.totals.expense,
      color: COLORS.expense,
      note: s.expenseChange !== null ? { text: `${formatChange(s.expenseChange)} ${s.compareLabel}`, good: Math.round(s.expenseChange) === 0 ? null : s.expenseChange < 0 } : undefined,
    },
    {
      label: 'Ahorros',
      value: s.totals.saving,
      color: COLORS.saving,
      note: s.savingRate !== null ? { text: `${Math.round(s.savingRate)}% de lo que entró`, good: null } : undefined,
    },
    { label: 'Disponible', value: s.totals.balance, color: COLORS.balance },
  ];
  cells.forEach((cell, i) => {
    const x = cardX + 72 + (i % 2) * (cellW + 40);
    const y = cardY + 110 + Math.floor(i / 2) * 190;
    ctx.fillStyle = cell.color;
    ctx.beginPath();
    ctx.arc(x + 10, y - 11, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.muted;
    ctx.font = font(500, 32);
    ctx.fillText(cell.label, x + 34, y);
    ctx.fillStyle = cell.value < 0 ? COLORS.expense : COLORS.text;
    fitText(ctx, formatPesos(cell.value), 700, 58, cellW);
    ctx.fillText(formatPesos(cell.value), x, y + 72);
    if (cell.note) {
      ctx.font = font(600, 24);
      const width = Math.min(ctx.measureText(cell.note.text).width + 28, cellW);
      const tone = cell.note.good === null ? { bg: '#f4f4f5', fg: COLORS.muted } : cell.note.good ? COLORS.good : COLORS.bad;
      roundRect(ctx, x, y + 96, width, 42, 12);
      ctx.fillStyle = tone.bg;
      ctx.fill();
      ctx.fillStyle = tone.fg;
      fitText(ctx, cell.note.text, 600, 24, cellW - 28);
      ctx.fillText(cell.note.text, x + 14, y + 126);
    }
  });

  // Divider.
  const listTop = cardY + 520;
  ctx.fillStyle = COLORS.line;
  ctx.fillRect(cardX + 72, listTop - 50, cardW - 144, 2);

  // Where the money went.
  ctx.fillStyle = COLORS.text;
  ctx.font = font(700, 38);
  ctx.fillText('En qué se fue la plata', cardX + 72, listTop + 10);
  const innerW = cardW - 144;
  if (s.topExpenses.length === 0) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = font(500, 30);
    ctx.fillText('No hubo gastos este mes.', cardX + 72, listTop + 80);
  } else {
    const max = s.topExpenses[0].value;
    s.topExpenses.forEach((item, i) => {
      const y = listTop + 82 + i * 96;
      const value = formatPesos(item.value);
      ctx.font = font(600, 32);
      const valueWidth = ctx.measureText(value).width;
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = 'right';
      ctx.fillText(value, cardX + 72 + innerW, y);
      ctx.textAlign = 'left';
      fitText(ctx, item.name, 500, 32, innerW - valueWidth - 24);
      ctx.fillText(item.name, cardX + 72, y);
      roundRect(ctx, cardX + 72, y + 18, innerW, 14, 7);
      ctx.fillStyle = '#f4f4f5';
      ctx.fill();
      roundRect(ctx, cardX + 72, y + 18, Math.max(14, (item.value / max) * innerW), 14, 7);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
    });
  }

  if (s.budgets) {
    const text = budgetLine(s.budgets);
    ctx.fillStyle = s.budgets.over.length > 0 ? COLORS.bad.fg : COLORS.good.fg;
    fitText(ctx, text, 600, 28, innerW);
    ctx.fillText(text, cardX + 72, cardY + 890);
  }

  ctx.fillStyle = COLORS.muted;
  ctx.font = font(500, 26);
  ctx.textAlign = 'center';
  ctx.fillText('Hecho con Control de Finanzas', IMAGE_WIDTH / 2, IMAGE_HEIGHT - 36);
  ctx.textAlign = 'left';
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
