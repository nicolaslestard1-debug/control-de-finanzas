import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { goTo, openApp, rows, seed, todayAR } from './helpers';

const categoryChart = (page: Page) =>
  page.locator('div.rounded-3xl', { has: page.getByRole('heading', { name: /por categoría/ }) });

test.beforeEach(async ({ request }) => {
  const d = todayAR();
  await seed(request, [
    { type: 'expense', amount: 6500, category: 'Uber', description: 'Viaje a la ofi', date: d },
    { type: 'expense', amount: 45000, category: 'Nafta', description: 'Nafta YPF', date: d },
    { type: 'expense', amount: 15400, category: 'Comida', description: 'Pedido Rappi', date: d },
    { type: 'income', amount: 1000000, category: 'Transferencias', description: 'Me devolvieron', date: d },
    { type: 'expense', amount: 20000, category: 'Transferencias', description: 'Le pasé a Juan', date: d },
    { type: 'saving', amount: 150000, category: 'Plazo Fijo', description: 'Plazo fijo', date: d },
  ]);
});

test('Historial: filtra por tipo y por categoría', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Historial');
  await expect(rows(page)).toHaveCount(6);

  await page.getByRole('button', { name: 'Gastos', exact: true }).click();
  await expect(rows(page)).toHaveCount(4);

  // "Uber" and "Nafta" are grouped as Transporte, like in the charts.
  await page.getByLabel('Categoría').selectOption('Transporte');
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByText(/^2 movimientos ·/)).toBeVisible();

  await page.getByRole('button', { name: 'Quitar categoría' }).click();
  await expect(rows(page)).toHaveCount(4);

  await page.getByRole('button', { name: 'Todos', exact: true }).click();
  await expect(rows(page)).toHaveCount(6);
});

test('Historial: cambiar un filtro borra la selección (nunca borra filas ocultas)', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Historial');
  await page.getByLabel('Seleccionar todos').check();
  await expect(page.getByRole('button', { name: /Eliminar \(6\)/ })).toBeVisible();

  await page.getByRole('button', { name: 'Ingresos', exact: true }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Eliminar \(/ })).toHaveCount(0);
});

test('Análisis: tocar una barra abre Historial con esa categoría', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Análisis');
  // Bars are sorted by amount: Plazo Fijo (150.000) first, then Transporte (51.500).
  const bars = categoryChart(page).locator('.recharts-bar-rectangle');
  await expect(bars.first()).toBeVisible();
  await bars.nth(1).click();

  await expect(page.getByLabel('Categoría')).toHaveValue('Transporte');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).filter({ hasText: 'Viaje a la ofi' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: 'Nafta YPF' })).toHaveCount(1);
});

test('Análisis: "Transferencias" de gastos no mezcla las de ingresos', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Análisis');
  // Tapping the category name works too, not only the bar.
  await categoryChart(page).locator('svg text').filter({ hasText: /^Transferencias$/ }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Le pasé a Juan');
});
