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
