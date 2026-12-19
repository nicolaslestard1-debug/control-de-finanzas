import { test, expect } from '@playwright/test';
import { expectSaved, goTo, openApp, openNewMovement, rows, saved, seed, todayAR, todayInBrowser } from './helpers';

// These tests drive the real app in a browser, the way you use it, and then
// check what actually got saved. They run in local mode against a throwaway
// data file, so they never touch your real data.

test.beforeEach(async ({ request }) => {
  await seed(request, []);
});

test('carga un gasto con el botón + y sigue ahí después de recargar', async ({ page, request }) => {
  await openApp(page);
  const dialog = await openNewMovement(page);
  await dialog.getByPlaceholder('0.00').fill('12345');
  await dialog.locator('select').filter({ has: page.locator('option[value="Comida"]') }).selectOption('Comida');
  await dialog.getByPlaceholder('Ej. Cena con amigos').fill('Almuerzo de prueba');
  await dialog.getByRole('button', { name: 'Agregar' }).click();
  await expect(dialog).toBeHidden();

  const today = await todayInBrowser(page);
  await expectSaved(request, (txs) =>
    txs.length === 1 &&
    txs[0].type === 'expense' && txs[0].amount === 12345 && txs[0].category === 'Comida' &&
    txs[0].description === 'Almuerzo de prueba' && txs[0].date === today,
  );

  await page.reload();
  await goTo(page, 'Historial');
  await expect(rows(page).filter({ hasText: 'Almuerzo de prueba' })).toContainText('12.345,00');
});

test('a las 22:30 guarda la fecha del día en Argentina, no la de mañana', async ({ page, request }) => {
  // 22:30 in Buenos Aires is already 01:30 of the next day in UTC.
  await page.clock.setFixedTime(new Date('2026-12-17T22:30:00-03:00'));
  await openApp(page);
  const dialog = await openNewMovement(page);
  await dialog.getByPlaceholder('0.00').fill('500');
  await dialog.getByRole('button', { name: 'Agregar' }).click();
  await expectSaved(request, (txs) => txs.length === 1 && txs[0].date === '2026-12-17');
});

test('edita el monto de un movimiento sin duplicarlo', async ({ page, request }) => {
  const today = todayAR();
  await seed(request, [{ type: 'expense', amount: 8999, category: 'Otros', description: 'Netflix', date: today }]);
  await openApp(page);
  await goTo(page, 'Historial');

  const row = rows(page).filter({ hasText: 'Netflix' });
  await row.hover();
  await row.getByTitle('Editar').click();
  const dialog = page.getByRole('dialog', { name: 'Editar movimiento' });
  await dialog.getByPlaceholder('0.00').fill('9999');
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click();

  await expectSaved(request, (txs) => txs.length === 1 && txs[0].id === 't0' && txs[0].amount === 9999 && txs[0].description === 'Netflix');
  await expect(row).toContainText('9.999,00');
});

test('borra un movimiento y "Deshacer" lo devuelve igual que antes', async ({ page, request }) => {
  const today = todayAR();
  await seed(request, [
    { type: 'expense', amount: 8999, category: 'Otros', description: 'Netflix', date: today },
    { type: 'income', amount: 100000, category: 'Sueldo', description: 'Sueldo', date: today },
  ]);
  const before = (await saved(request)).find((t) => t.id === 't0');
  await openApp(page);
  await goTo(page, 'Historial');

  const row = rows(page).filter({ hasText: 'Netflix' });
  await row.hover();
  await row.getByTitle('Eliminar').click();
  await expect(row).toHaveCount(0);
  await expectSaved(request, (txs) => txs.length === 1 && txs[0].id === 't1');

  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(rows(page).filter({ hasText: 'Netflix' })).toHaveCount(1);
  await expectSaved(request, (txs) => {
    const back = txs.find((t) => t.id === 't0');
    return txs.length === 2 && !!back && back.amount === before!.amount && back.date === before!.date &&
      back.category === before!.category && back.description === before!.description && back.type === before!.type;
  });
});

test('la carga rápida guarda varios gastos de una', async ({ page, request }) => {
  await openApp(page);
  await page.getByLabel('Carga rápida').fill('café 2800, uber 3200');
  await page.getByRole('button', { name: 'Revisar' }).click();
  await page.getByRole('button', { name: /^Cargar 2/ }).click();
  await expectSaved(request, (txs) => {
    const amounts = txs.map((t) => t.amount).sort((a, b) => a - b);
    return txs.length === 2 && amounts[0] === 2800 && amounts[1] === 3200 && txs.every((t) => t.type === 'expense');
  });
});

test('Análisis muestra los totales del período', async ({ page, request }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T12:00:00-03:00'));
  await seed(request, [
    { type: 'income', amount: 100000, category: 'Sueldo', description: 'Sueldo', date: '2026-12-01' },
    { type: 'expense', amount: 25000, category: 'Comida', description: 'Súper', date: '2026-12-10' },
    { type: 'saving', amount: 10000, category: 'Plazo Fijo', description: 'Plazo fijo', date: '2026-12-12' },
  ]);
  await openApp(page);
  await page.locator('select[aria-label="Período"]:visible').first().selectOption('month');
  await goTo(page, 'Análisis');
  const summary = page.locator('main').getByText('Disponible', { exact: true }).locator('xpath=ancestor::div[2]');
  await expect(summary).toContainText('$ 100.000');
  await expect(summary).toContainText('$ 25.000');
  await expect(summary).toContainText('$ 10.000');
  await expect(summary).toContainText('$ 65.000');
});

test('Nuevo movimiento: la ventana no se corre hacia los costados', async ({ page }) => {
  await openApp(page);
  const dialog = await openNewMovement(page);
  const fecha = dialog.locator('input[type="date"]');
  await expect(fecha).toBeVisible();
  const medidas = await dialog.evaluate((el) => {
    const d = el.querySelector('input[type="date"]') as HTMLElement;
    const box = el.getBoundingClientRect();
    const campo = d.getBoundingClientRect();
    return { sobra: el.scrollWidth - el.clientWidth, campoSeSale: campo.right - box.right };
  });
  expect(medidas.sobra).toBeLessThanOrEqual(0);
  expect(medidas.campoSeSale).toBeLessThanOrEqual(0);
});
