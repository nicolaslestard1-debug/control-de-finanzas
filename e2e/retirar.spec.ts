import { test, expect } from '@playwright/test';
import { expectSaved, goTo, openApp, rows, saved, seed, todayAR } from './helpers';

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

test('Un retiro se puede editar y sigue restando', async ({ page, request }) => {
  await seed(request, [
    { type: 'saving', amount: 500000, category: 'FCI', description: 'Ahorro', date: todayAR() },
    { type: 'saving', amount: -100000, category: 'Ajuste', description: 'Retiro de ahorros', date: todayAR() },
  ]);
  await openApp(page);
  await goTo(page, 'Historial');
  const row = rows(page).filter({ hasText: 'Retiro de ahorros' });
  await row.hover();
  await row.locator('[title="Editar"]').click();
  const d = page.getByRole('dialog', { name: 'Editar movimiento' });
  await expect(d.getByText('Es un retiro o un ajuste hacia abajo')).toBeVisible();
  const monto = d.locator('input[type="number"]').first();
  await expect(monto).toHaveValue('100000');
  await monto.fill('80000');
  await d.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(d).toBeHidden();
  await expectSaved(request, (txs) => txs.some((t) => t.amount === -80000) && txs.some((t) => t.amount === 500000) && txs.length === 2);
  const store = await (await request.get('/api/data')).json();
  expect(JSON.stringify(store.customCategories ?? {})).not.toContain('Ajuste');
});

test('Ahorros: muestra lo del período y también el acumulado', async ({ page, request }) => {
  await seed(request, [
    { type: 'saving', amount: 300000, category: 'FCI', description: 'Viejo', date: '2024-01-10' },
    { type: 'saving', amount: 50000, category: 'FCI', description: 'De hoy', date: todayAR() },
  ]);
  await openApp(page);
  const tarjeta = page.getByRole('button', { name: 'Ahorros: ver detalle por categoría' });
  await expect(tarjeta).toContainText('350.000');
  await expect(tarjeta).not.toContainText('Acumulado');

  await page.getByLabel('Período').filter({ visible: true }).first().selectOption('cycle');
  await expect(tarjeta).toContainText('$ 50.000,00');
  await expect(tarjeta).toContainText('Acumulado $ 350.000,00');

  // El retiro se compara contra el acumulado, no contra el mes.
  await page.getByRole('button', { name: 'Retirar de ahorros' }).click();
  const d = page.getByRole('dialog', { name: 'Retirar de ahorros' });
  await d.getByLabel(/Cuánto sacaste/).fill('100000');
  await expect(d.getByText('$ 250.000,00')).toBeVisible();
  await expect(d.getByText('va a quedar en negativo')).toHaveCount(0);
});
