import { test, expect } from '@playwright/test';
import { goTo, openApp, rows, seed, todayAR, saved } from './helpers';

test.beforeEach(async ({ request }) => {
  const d = todayAR();
  await seed(request, [
    { type: 'expense', amount: 1000, category: 'Comida', description: 'Uno', date: d },
    { type: 'expense', amount: 2000, category: 'Comida', description: 'Dos', date: d },
    { type: 'expense', amount: 3000, category: 'Comida', description: 'Tres', date: d },
  ]);
});

test('Eliminar seleccionados: cancelar no borra y confirmar borra solo lo elegido', async ({ page, request }) => {
  await openApp(page);
  await goTo(page, 'Historial');
  await expect(rows(page)).toHaveCount(3);

  await page.getByLabel('Seleccionar Comida').first().check();
  await page.getByRole('button', { name: /Eliminar \(1\)/ }).click();
  await expect(page.getByText('¿Estás seguro de que deseas eliminar las 1 transacciones seleccionadas?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(rows(page)).toHaveCount(3);
  expect(await saved(request)).toHaveLength(3);

  await page.getByRole('button', { name: /Eliminar \(1\)/ }).click();
  await page.getByRole('button', { name: 'Sí, eliminar' }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect.poll(async () => (await saved(request)).length).toBe(2);
  // The undo button of the toast brings it back.
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(rows(page)).toHaveCount(3);
  await expect.poll(async () => (await saved(request)).length).toBe(3);
});

test('Google Sheets: la ventana abre, muestra el estado y cierra sin tocar nada', async ({ page, request }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Exportar datos' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Ajustes de Sheets' }).click();
  const dialogTitle = page.getByRole('heading', { name: 'Configurar Google Sheets' });
  await expect(dialogTitle).toBeVisible();
  await expect(page.getByText('No hay ninguna planilla vinculada')).toBeVisible();
  await page.getByPlaceholder('https://docs.google.com/spreadsheets/d/.../edit').fill('abc');
  await expect(page.getByRole('button', { name: /Importar \/ Recuperar/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(dialogTitle).toBeHidden();
  expect(await saved(request)).toHaveLength(3);
});
