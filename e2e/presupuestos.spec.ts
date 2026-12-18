import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import type { Page, APIRequestContext } from '@playwright/test';
import { openApp, seed, todayAR } from './helpers';

const card = (page: Page) => page.getByRole('region', { name: 'Presupuestos del mes' });
const budgetRow = (page: Page, name: string) =>
  card(page).locator('li', { has: page.getByText(name, { exact: true }) });

async function savedBudgets(request: APIRequestContext) {
  const store = await (await request.get('/api/data')).json();
  return store.budgets?.limits ?? null;
}

test.beforeEach(async ({ request }) => {
  const d = todayAR();
  await seed(request, [
    { type: 'expense', amount: 6500, category: 'Uber', description: 'Viaje a la ofi', date: d },
    { type: 'expense', amount: 45000, category: 'Nafta', description: 'Nafta YPF', date: d },
    { type: 'expense', amount: 15400, category: 'Comida', description: 'Pedido Rappi', date: d },
    { type: 'income', amount: 1000000, category: 'Sueldo', description: 'Sueldo', date: d },
  ]);
});

test('Presupuestos: se cargan, avisan con colores y quedan guardados', async ({ page, request }) => {
  await openApp(page);
  await expect(card(page)).toBeVisible();
  await card(page).getByRole('button', { name: 'Poner presupuestos' }).click();

  const dialog = page.getByRole('dialog', { name: 'Editar presupuestos' });
  await dialog.getByLabel('Límite de Transporte').fill('60000');
  await dialog.getByLabel('Límite de Comida').fill('10000');
  await dialog.getByLabel('Límite de Ropa').fill('50000');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();

  // Uber + Nafta = 51.500 of 60.000 (86%): yellow. Comida 15.400 of 10.000: red. Ropa: nothing spent.
  await expect(budgetRow(page, 'Transporte')).toHaveAttribute('data-level', 'warning');
  await expect(budgetRow(page, 'Comida')).toHaveAttribute('data-level', 'over');
  await expect(budgetRow(page, 'Comida')).toContainText('Te pasaste $ 5.400');
  await expect(budgetRow(page, 'Ropa')).toHaveAttribute('data-level', 'ok');

  await expect.poll(() => savedBudgets(request)).toEqual({ Transporte: 60000, Comida: 10000, Ropa: 50000 });

  await page.reload();
  await expect(budgetRow(page, 'Comida')).toHaveAttribute('data-level', 'over');

  // Clearing a field removes only that limit.
  await card(page).getByRole('button', { name: 'Editar presupuestos' }).click();
  await dialog.getByLabel('Límite de Comida').fill('');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(budgetRow(page, 'Comida')).toHaveCount(0);
  await expect.poll(() => savedBudgets(request)).toEqual({ Transporte: 60000, Ropa: 50000 });
});

test('Presupuestos: la copia de seguridad los incluye', async ({ page }) => {
  await openApp(page);
  await card(page).getByRole('button', { name: 'Poner presupuestos' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar presupuestos' });
  await dialog.getByLabel('Límite de Comida').fill('20000');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(budgetRow(page, 'Comida')).toHaveAttribute('data-level', 'ok');

  await page.getByRole('button', { name: 'Exportar datos' }).filter({ visible: true }).first().click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Copia de seguridad (todo)' }).click(),
  ]);
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(backup.budgets).toEqual({ Comida: 20000 });
  expect(backup.transactions).toHaveLength(4);
});

test('Presupuestos: con corte de mes cuentan desde el día de cobro, no desde el 1', async ({ page, request }) => {
  const hoy = todayAR();
  const ayer = new Date(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 1, Number(hoy.slice(8, 10)) - 1);
  const ayerIso = `${ayer.getFullYear()}-${String(ayer.getMonth() + 1).padStart(2, '0')}-${String(ayer.getDate()).padStart(2, '0')}`;
  await seed(request, [
    { type: 'expense', amount: 7000, category: 'Comida', description: 'Del ciclo anterior', date: ayerIso },
    { type: 'expense', amount: 2000, category: 'Comida', description: 'Del ciclo actual', date: hoy },
  ]);
  const store = await (await request.get('/api/data')).json();
  store.budgets = { limits: { Comida: 10000 } };
  // Hoy es día de cobro: el ciclo actual arranca hoy.
  store.period = { cutoff: { kind: 'day', day: Number(hoy.slice(8, 10)) } };
  expect((await request.put('/api/data', { data: store })).ok()).toBeTruthy();

  await openApp(page);
  await expect(budgetRow(page, 'Comida')).toContainText('$ 2.000');
  await expect(budgetRow(page, 'Comida')).not.toContainText('$ 9.000');
  await expect(card(page)).toContainText(/\(\d+ \w+ – \d+ \w+\)/);
});
