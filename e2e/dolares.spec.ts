import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { expectSaved, goTo, openApp, openNewMovement, rows, seed, todayAR } from './helpers';

const d = todayAR();
const tarjeta = (page: Page) => page.getByRole('button', { name: 'Ahorros: ver detalle por categoría' });

// La cotización no depende de internet: Blue 1500, MEP 1400.
test.beforeEach(async ({ page }) => {
  await page.route('https://dolarapi.com/**', (route) => route.fulfill({ json: { venta: route.request().url().includes('blue') ? 1500 : 1400 }, headers: { 'access-control-allow-origin': '*' } }));
});

test('Dólares: se cargan, se ven aparte de los pesos y el retiro los descuenta', async ({ page, request }) => {
  await seed(request, [{ type: 'saving', amount: 30000, category: 'FCI', description: 'En pesos', date: d }]);
  await openApp(page);
  const nuevo = await openNewMovement(page);
  await nuevo.getByRole('button', { name: 'Ahorro', exact: true }).click();
  await nuevo.locator('input[type="number"]').first().fill('500');
  await nuevo.locator('select').first().selectOption('USD');
  await nuevo.getByRole('button', { name: 'Propio' }).click();
  await nuevo.getByPlaceholder('Tipo de cambio acordado').fill('1000');
  await nuevo.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expectSaved(request, (txs) => txs.some((t) => t.amount === 500000 && t.usd === 500));
  await expect(tarjeta(page)).toContainText('En pesos $ 30.000,00');
  await expect(tarjeta(page)).toContainText('US$ 500 (hoy $ 750.000,00)');

  await page.getByRole('button', { name: 'Retirar de ahorros' }).click();
  const retiro = page.getByRole('dialog', { name: 'Retirar de ahorros' });
  await retiro.getByRole('button', { name: 'Dólares' }).click();
  await retiro.getByLabel(/Cuánto sacaste/).fill('200');
  await expect(retiro.getByText('Tus dólares: US$ 500 → US$ 300')).toBeVisible();
  await retiro.getByRole('button', { name: 'Retirar', exact: true }).click();
  await expectSaved(request, (txs) => txs.some((t) => t.amount === -300000 && t.usd === -200));
  await expect(tarjeta(page)).toContainText('US$ 300 (hoy $ 450.000,00)');
  await expect(tarjeta(page)).toContainText('En pesos $ 30.000,00');
});

test('Dólares: a un ahorro viejo se le anotan los dólares sin cambiar los pesos, y se pueden quitar', async ({ page, request }) => {
  await seed(request, [{ type: 'saving', amount: 123456.78, category: 'Dólares', description: 'Viejo', date: d }]);
  await openApp(page);
  await goTo(page, 'Historial');
  const editar = async (dolares: string) => {
    await rows(page).first().hover();
    await rows(page).first().locator('[title="Editar"]').click();
    const dialog = page.getByRole('dialog', { name: 'Editar movimiento' });
    await dialog.getByLabel(/Eran dólares/).fill(dolares);
    await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(dialog).toBeHidden();
  };
  await editar('100');
  await expectSaved(request, (txs) => txs.length === 1 && txs[0].amount === 123456.78 && txs[0].usd === 100);
  await expect(rows(page).first()).toContainText('US$ 100');
  await editar('');
  await expectSaved(request, (txs) => txs[0].amount === 123456.78 && !txs[0].usd);
});

test('Dólares: si no figuran en la app, el retiro sale de los pesos y lo avisa', async ({ page, request }) => {
  await seed(request, [{ type: 'saving', amount: 900000, category: 'Dólares', description: 'Viejo', date: d }]);
  await openApp(page);
  await page.getByRole('button', { name: 'Retirar de ahorros' }).click();
  const retiro = page.getByRole('dialog', { name: 'Retirar de ahorros' });
  await retiro.getByRole('button', { name: 'Dólares' }).click();
  await retiro.getByLabel(/Cuánto sacaste/).fill('100');
  await expect(retiro.getByText('no figuran ahorros en dólares')).toBeVisible();
  await retiro.getByRole('button', { name: 'Retirar', exact: true }).click();
  await expectSaved(request, (txs) => txs.some((t) => t.amount === -150000 && t.usd === undefined));
});

test('Dólares: sin cotización no se guarda como si fueran pesos', async ({ page, request }) => {
  await page.route('https://dolarapi.com/**', (route) => route.abort());
  await seed(request, []);
  await openApp(page);
  const nuevo = await openNewMovement(page);
  await nuevo.locator('input[type="number"]').first().fill('100');
  await nuevo.locator('select').first().selectOption('USD');
  await nuevo.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Falta la cotización del dólar')).toBeVisible();
  await expect(nuevo).toBeVisible();
  await expectSaved(request, (txs) => txs.length === 0);
});
