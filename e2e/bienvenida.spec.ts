import { test, expect } from '@playwright/test';
import { seed, todayAR } from './helpers';

const bienvenida = (page: import('@playwright/test').Page) => page.getByRole('dialog', { name: 'Bienvenida' });

test('Bienvenida: aparece con la cuenta vacía, se recorre y no vuelve a salir', async ({ page, request }) => {
  await seed(request, []);
  await page.goto('/?bienvenida');
  await expect(bienvenida(page)).toBeVisible();
  await expect(bienvenida(page).getByText('Bienvenido a Finanzas')).toBeVisible();

  await bienvenida(page).getByRole('button', { name: 'Siguiente' }).click();
  await expect(bienvenida(page).getByText('Cargá en segundos')).toBeVisible();
  await bienvenida(page).getByRole('button', { name: 'Atrás' }).click();
  await expect(bienvenida(page).getByText('Bienvenido a Finanzas')).toBeVisible();
  for (let i = 0; i < 3; i++) await bienvenida(page).getByRole('button', { name: 'Siguiente' }).click();
  await expect(bienvenida(page).getByText('Fijos y grupos')).toBeVisible();
  await bienvenida(page).getByRole('button', { name: 'Empezar' }).click();
  await expect(bienvenida(page)).toBeHidden();

  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).first()).toBeVisible();
  await expect(bienvenida(page)).toHaveCount(0);
});

test('Bienvenida: se puede saltar y tampoco vuelve', async ({ page, request }) => {
  await seed(request, []);
  await page.goto('/?bienvenida');
  await bienvenida(page).getByRole('button', { name: 'Saltar' }).click();
  await expect(bienvenida(page)).toBeHidden();
  await page.reload();
  await expect(bienvenida(page)).toHaveCount(0);
});

test('Bienvenida: no sale si ya hay movimientos', async ({ page, request }) => {
  await seed(request, [{ type: 'expense', amount: 1000, category: 'Comida', description: 'Almuerzo', date: todayAR() }]);
  await page.goto('/?bienvenida');
  await expect(page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(600);
  await expect(bienvenida(page)).toHaveCount(0);
});

test('Sin el aviso especial, el modo local no muestra la bienvenida', async ({ page, request }) => {
  await seed(request, []);
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(600);
  await expect(bienvenida(page)).toHaveCount(0);
});

test('Bienvenida: el botón «Ver bienvenida» la abre cuando quieras, aunque ya tengas movimientos', async ({ page, request }) => {
  await seed(request, [{ type: 'expense', amount: 1000, category: 'Comida', description: 'Almuerzo', date: todayAR() }]);
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).first()).toBeVisible();
  await expect(bienvenida(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Ver bienvenida' }).click();
  await expect(bienvenida(page)).toBeVisible();
  await expect(bienvenida(page).getByText('Bienvenido a Finanzas')).toBeVisible();
  await bienvenida(page).getByRole('button', { name: 'Siguiente' }).click();
  await expect(bienvenida(page).getByText('Cargá en segundos')).toBeVisible();
  await bienvenida(page).getByRole('button', { name: 'Cerrar bienvenida' }).click();
  await expect(bienvenida(page)).toBeHidden();
});
