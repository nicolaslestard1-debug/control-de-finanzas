import { test, expect } from '@playwright/test';
import { expectSaved, openApp, seed, todayAR } from './helpers';

test('Metas: vienen apagadas, se activan, avanzan, bajan con un retiro y se desactivan', async ({ page, request }) => {
  const d = todayAR();
  await seed(request, [
    { type: 'saving', amount: 500000, category: 'Efectivo', description: 'A', date: d },
    { type: 'saving', amount: 300000, category: 'FCI', description: 'B', date: d },
  ]);
  await openApp(page);
  const tarjeta = page.getByRole('region', { name: 'Metas de ahorro' });
  await expect(tarjeta).toHaveCount(0);

  await page.getByRole('button', { name: 'Ahorros: ver detalle por categoría' }).click();
  await page.getByRole('button', { name: 'Activar metas de ahorro' }).click();
  await tarjeta.getByRole('button', { name: 'Agregar una meta' }).click();
  const editor = page.getByRole('dialog', { name: 'Editar metas de ahorro' });
  await editor.getByLabel('Nombre de la meta 1').fill('Vacaciones');
  await editor.getByLabel('Monto de la meta 1').fill('2000000');
  await editor.getByRole('button', { name: 'Agregar otra meta' }).click();
  await editor.getByLabel('Nombre de la meta 2').fill('Notebook');
  await editor.getByLabel('Monto de la meta 2').fill('1000000');
  await editor.getByLabel('Qué cuenta para la meta 2').selectOption('Efectivo');
  await editor.getByRole('button', { name: 'Guardar' }).click();
  await expect(editor).toBeHidden();
  await expect(tarjeta.getByRole('progressbar', { name: 'Meta Vacaciones' })).toHaveAttribute('aria-valuenow', '40');
  await expect(tarjeta.getByRole('progressbar', { name: 'Meta Notebook' })).toHaveAttribute('aria-valuenow', '50');

  await page.getByRole('button', { name: 'Retirar de ahorros' }).click();
  const retiro = page.getByRole('dialog', { name: 'Retirar de ahorros' });
  await retiro.getByLabel(/Cuánto sacaste/).fill('100000');
  await retiro.getByLabel('¿De qué ahorro sale?').selectOption('Efectivo');
  await retiro.getByRole('button', { name: 'Retirar', exact: true }).click();
  await expectSaved(request, (txs) => txs.some((t) => t.amount === -100000 && t.category === 'Efectivo'));
  await expect(tarjeta.getByRole('progressbar', { name: 'Meta Notebook' })).toHaveAttribute('aria-valuenow', '40');

  // Quedan guardadas al recargar y al desactivarlas no se pierden.
  await page.reload();
  await tarjeta.getByRole('button', { name: 'Editar metas' }).click();
  await editor.getByRole('button', { name: 'Desactivar metas' }).click();
  await expect(tarjeta).toHaveCount(0);
  await page.getByRole('button', { name: 'Ahorros: ver detalle por categoría' }).click();
  await page.getByRole('button', { name: 'Activar metas de ahorro' }).click();
  await expect(tarjeta.getByRole('progressbar', { name: 'Meta Vacaciones' })).toBeVisible();
});
