import { test, expect } from '@playwright/test';
import { openApp, saved, seed, todayAR } from './helpers';

test.beforeEach(async ({ request }) => {
  await seed(request, [{ type: 'saving', amount: 500000, category: 'FCI', description: 'Ahorro', date: todayAR() }]);
});

test('Retirar de ahorros en pesos y en dólares', async ({ page, request }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Retirar de ahorros' }).click();
  const d = page.getByRole('dialog', { name: 'Retirar de ahorros' });
  await expect(d.getByRole('button', { name: 'Retirar', exact: true })).toBeDisabled();
  await d.getByLabel(/Cuánto sacaste/).fill('100000');
  await expect(d.getByText('El disponible sube')).toBeVisible();
  await d.getByRole('button', { name: 'Retirar', exact: true }).click();
  await expect(d).toBeHidden();
  await expect.poll(async () => (await saved(request)).map((t) => t.amount).sort()).toEqual([-100000, 500000].sort());

  await page.getByRole('button', { name: 'Retirar de ahorros' }).click();
  await d.getByRole('button', { name: 'Dólares' }).click();
  await d.getByLabel(/Cuánto sacaste/).fill('100');
  await d.getByRole('button', { name: 'Propio' }).click();
  await d.getByLabel('Tipo de cambio').fill('1500');
  await d.getByRole('button', { name: 'Retirar', exact: true }).click();
  await expect.poll(async () => (await saved(request)).map((t) => t.amount)).toContain(-150000);
  await expect(page.getByRole('button', { name: 'Ahorros: ver detalle por categoría' })).toContainText('250.000');
});
