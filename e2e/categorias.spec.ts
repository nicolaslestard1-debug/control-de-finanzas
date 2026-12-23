import { test, expect } from '@playwright/test';
import { goTo, openApp, openNewMovement, rows, saved, seed, todayAR } from './helpers';

test('Categorías: las básicas primero y las propias aparte; una vieja no se pierde', async ({ page, request }) => {
  const date = todayAR();
  await seed(request, [
    { type: 'expense', amount: 500, category: 'Uber', description: 'Viaje', date },
    { type: 'expense', amount: 700, category: 'Terapia', description: 'Sesión', date },
  ]);
  await openApp(page);
  const dialog = await openNewMovement(page);
  await expect(dialog.locator('optgroup[label="Básicas"] option')).toHaveCount(15);
  await expect(dialog.locator('optgroup[label="Tus categorías"] option')).toHaveText(['Terapia', 'Uber']);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();

  // Editar un movimiento con una categoría que ya no es básica la conserva.
  await goTo(page, 'Historial');
  const row = rows(page).filter({ hasText: 'Viaje' });
  await row.hover();
  await row.locator('[title="Editar"]').click();
  const sheet = page.getByRole('dialog', { name: 'Editar movimiento' });
  await expect(sheet.locator('select').filter({ has: page.locator('optgroup') })).toHaveValue('Uber');
  await sheet.getByPlaceholder('0.00').fill('900');
  await sheet.locator('button[type="submit"]').click();
  await expect.poll(async () => (await saved(request)).map((t) => `${t.category} ${t.amount}`).sort()).toEqual(['Terapia 700', 'Uber 900']);
});

const cats = async (request: Parameters<typeof saved>[0]) => (await saved(request)).map((t) => `${t.id} ${t.type} ${t.category} ${t.amount}`).sort();

test('Mis categorías: juntar avisa cuánto cambia, cambia solo eso y se deshace', async ({ page, request }) => {
  const date = todayAR();
  await seed(request, [
    { type: 'expense', amount: 500, category: 'Kiosko', description: 'Coca', date },
    { type: 'expense', amount: 700, category: 'Kiosko', description: 'Alfajor', date },
    { type: 'expense', amount: 900, category: 'Comida', description: 'Verdu', date },
    { type: 'income', amount: 100, category: 'Kiosko', description: 'Venta', date },
  ]);
  const antes = await cats(request);
  await openApp(page);
  await goTo(page, 'Historial');
  await page.getByRole('button', { name: 'Mis categorías' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mis categorías' });
  await dialog.getByRole('button', { name: /^Kiosko/ }).click();
  await dialog.getByLabel('Juntar Kiosko con').selectOption('Comida');
  await dialog.getByRole('button', { name: 'Juntar', exact: true }).click();
  const confirmar = dialog.getByRole('alertdialog');
  await expect(confirmar).toContainText('2 movimientos');
  expect(await cats(request)).toEqual(antes); // hasta confirmar no cambia nada
  await confirmar.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect.poll(() => cats(request)).toEqual(['t0 expense Comida 500', 't1 expense Comida 700', 't2 expense Comida 900', 't3 income Kiosko 100']);
  await expect(dialog.getByRole('button', { name: /^Kiosko/ })).toHaveCount(0);

  await dialog.getByRole('button', { name: 'Deshacer' }).click();
  await expect.poll(() => cats(request)).toEqual(antes);
  await expect(dialog.getByRole('button', { name: /^Kiosko/ })).toBeVisible();
});

test('Mis categorías: agregar, renombrar, ocultar y volver a mostrar', async ({ page, request }) => {
  await seed(request, [{ type: 'expense', amount: 500, category: 'Futbol', description: 'Viernes', date: todayAR() }]);
  await openApp(page);
  const form = await openNewMovement(page);
  await form.getByRole('button', { name: 'Mis categorías' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mis categorías' });

  await dialog.getByLabel('Nueva categoría').fill('comida');
  await dialog.getByRole('button', { name: 'Agregar' }).click();
  await expect(dialog.getByText('Ya tenés «Comida».')).toBeVisible();
  await dialog.getByLabel('Nueva categoría').fill('Mascotas');
  await dialog.getByRole('button', { name: 'Agregar' }).click();
  await expect(dialog.getByRole('region', { name: 'Tus categorías' }).getByRole('button', { name: /^Mascotas/ })).toBeVisible();

  await dialog.getByRole('button', { name: /^Futbol/ }).click();
  await dialog.getByLabel('Nuevo nombre para Futbol').fill('Fútbol 5');
  await dialog.getByRole('button', { name: 'Renombrar' }).click();
  await dialog.getByRole('button', { name: 'Cambiar nombre' }).click();
  await expect.poll(async () => (await saved(request))[0].category).toBe('Fútbol 5');

  await dialog.getByRole('button', { name: /^Comida/ }).click();
  await dialog.getByRole('button', { name: 'Ocultar' }).click();
  await expect(dialog.getByRole('region', { name: 'Ocultas' }).getByRole('button', { name: /^Comida/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(form).toBeVisible(); // Esc cierra solo la ventana de arriba

  await form.getByRole('button', { name: 'Cerrar' }).click();
  const otra = await openNewMovement(page);
  const selector = otra.locator('select').filter({ has: page.locator('optgroup') });
  await expect(selector).toHaveValue('Salidas'); // la primera básica visible
  await expect(selector.locator('option', { hasText: /^Comida$/ })).toHaveCount(0);
  await expect(selector.locator('optgroup[label="Tus categorías"] option')).toHaveText(['Fútbol 5', 'Mascotas']);

  await page.reload();
  await goTo(page, 'Historial');
  await page.getByRole('button', { name: 'Mis categorías' }).click();
  await dialog.getByRole('region', { name: 'Ocultas' }).getByRole('button', { name: /^Comida/ }).click();
  await dialog.getByRole('button', { name: 'Volver a mostrar' }).click();
  await expect(dialog.getByRole('region', { name: 'Ocultas' })).toHaveCount(0);
});
