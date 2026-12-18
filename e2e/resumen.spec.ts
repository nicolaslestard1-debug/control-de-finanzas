import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { goTo, openApp, seed, todayAR } from './helpers';

function lastMonthDay(day: number) {
  const [y, m] = todayAR().split('-').map(Number);
  const d = new Date(y, m - 2, day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

test.beforeEach(async ({ request }) => {
  const d = todayAR();
  await seed(request, [
    { type: 'income', amount: 1000000, category: 'Sueldo', description: 'Sueldo', date: d },
    { type: 'expense', amount: 120000, category: 'Ropa', description: 'Zara', date: d },
    { type: 'expense', amount: 45000, category: 'Nafta', description: 'YPF', date: d },
    { type: 'saving', amount: 150000, category: 'Plazo Fijo', description: 'Plazo fijo', date: d },
    { type: 'expense', amount: 7777, category: 'Comida', description: 'Cena', date: lastMonthDay(1) },
  ]);
});

test('Resumen del mes: muestra los números, cambia de mes, copia el texto y baja la imagen', async ({ page, context, browserName }) => {
  await openApp(page);
  await goTo(page, 'Análisis');
  await page.getByRole('button', { name: 'Compartir', exact: true }).filter({ visible: true }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Resumen del mes' });
  await expect(dialog).toBeVisible();
  const text = dialog.getByTestId('summary-text');
  await expect(text).toContainText('💰 Ingresos: $ 1.000.000');
  await expect(text).toContainText('💸 Gastos: $ 165.000');
  await expect(text).toContainText('🐷 Ahorros: $ 150.000 (15% de lo que entró)');
  await expect(text).toContainText('✅ Disponible: $ 685.000');
  await expect(text).toContainText('1. Ropa: $ 120.000');
  await expect(text).toContainText('2. Transporte: $ 45.000');

  // The picture is drawn.
  const size = await dialog.getByRole('img').evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  expect(size).toEqual([1080, 1350]);

  await dialog.getByRole('button', { name: /Mes pasado/ }).click();
  await expect(text).toContainText('💸 Gastos: $ 7.777');
  await expect(text).toContainText('💰 Ingresos: $ 0');

  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await dialog.getByRole('button', { name: 'Copiar texto' }).click();
    await expect(page.getByText('Resumen copiado. Pegalo donde quieras.')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('💸 Gastos: $ 7.777');
  }

  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Imagen' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^resumen-[a-z]+-\d{4}\.png$/);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');

  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(dialog).toBeHidden();
});

test('Resumen del mes: con corte de mes cuenta desde el día de cobro', async ({ page, request }) => {
  const hoy = todayAR();
  const [y, m, d] = hoy.split('-').map(Number);
  const ayer = new Date(y, m - 1, d - 1);
  const ayerIso = `${ayer.getFullYear()}-${String(ayer.getMonth() + 1).padStart(2, '0')}-${String(ayer.getDate()).padStart(2, '0')}`;
  await seed(request, [
    { type: 'income', amount: 1000000, category: 'Sueldo', description: 'Sueldo', date: hoy },
    { type: 'expense', amount: 3000, category: 'Comida', description: 'Hoy', date: hoy },
    { type: 'expense', amount: 7777, category: 'Comida', description: 'Ayer', date: ayerIso },
  ]);
  const store = await (await request.get('/api/data')).json();
  store.period = { cutoff: { kind: 'day', day: d } }; // hoy es día de cobro
  expect((await request.put('/api/data', { data: store })).ok()).toBeTruthy();

  await openApp(page);
  await goTo(page, 'Análisis');
  await page.getByRole('button', { name: 'Compartir', exact: true }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Resumen del mes' });
  const text = dialog.getByTestId('summary-text');

  // El ciclo actual arranca hoy: el gasto de ayer es del ciclo anterior.
  await expect(text).toContainText('💸 Gastos: $ 3.000');
  await expect(text).toContainText(/\(\d+ \S+ – \d+ \S+\)/);
  await dialog.getByRole('button', { name: /Mes pasado/ }).click();
  await expect(text).toContainText('💸 Gastos: $ 7.777');
});
