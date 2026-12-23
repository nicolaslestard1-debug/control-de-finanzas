import { test, expect } from '@playwright/test';
import type { Page, APIRequestContext } from '@playwright/test';
import { openApp, seed, todayAR } from './helpers';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const nombreDeHoy = () => MESES[Number(todayAR().slice(5, 7)) - 1];

const periodo = (page: Page) => page.getByLabel('Período').filter({ visible: true }).first();
const boton = (page: Page, name: string) => page.getByRole('button', { name }).filter({ visible: true }).first();

async function savedCutoff(request: APIRequestContext) {
  const store = await (await request.get('/api/data')).json();
  return store.period?.cutoff ?? null;
}

test.beforeEach(async ({ request }) => {
  const d = todayAR();
  await seed(request, [
    { type: 'expense', amount: 1000, category: 'Comida', description: 'Almuerzo', date: d },
    { type: 'income', amount: 500000, category: 'Sueldo', description: 'Sueldo', date: d },
  ]);
});

test('Por meses: muestra el nombre del mes, deja ir al anterior y ver varios meses', async ({ page }) => {
  await openApp(page);
  await periodo(page).selectOption('cycle');
  await expect(periodo(page).locator('option:checked')).toHaveText(nombreDeHoy());

  // Mes anterior: el movimiento de hoy no aparece en Historial; con el mes actual, sí.
  await expect(boton(page, 'Mes siguiente')).toBeDisabled();
  await boton(page, 'Mes anterior').click();
  await expect(periodo(page).locator('option:checked')).not.toHaveText(nombreDeHoy());
  await boton(page, 'Historial').click();
  await expect(page.getByText('Almuerzo')).toHaveCount(0);
  await boton(page, 'Inicio').click();
  await boton(page, 'Mes siguiente').click();
  await expect(periodo(page).locator('option:checked')).toHaveText(nombreDeHoy());
  await expect(boton(page, 'Mes siguiente')).toBeDisabled();
  await boton(page, 'Historial').click();
  await expect(page.getByText('Almuerzo').filter({ visible: true }).first()).toBeVisible();
  await boton(page, 'Inicio').click();

  // Varios meses.
  await boton(page, 'Editar período').click();
  await page.getByRole('button', { name: '3 meses' }).filter({ visible: true }).first().click();
  await expect(periodo(page).locator('option:checked')).toContainText('–');
});

test('Mi corte de mes: se elige, queda guardado en la cuenta y sobrevive al recargar', async ({ page, request }) => {
  await openApp(page);
  await periodo(page).selectOption('cycle');
  await boton(page, 'Editar período').click();
  await page.getByRole('button', { name: 'Cambiar mi corte de mes' }).filter({ visible: true }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Corte de mes' });
  await expect(dialog).toBeVisible();
  await dialog.getByText('Desde el último día hábil').click();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();

  await expect.poll(() => savedCutoff(request)).toEqual({ kind: 'lastBusiness' });

  await page.reload();
  await periodo(page).selectOption('cycle');
  await boton(page, 'Editar período').click();
  await expect(page.getByText('Desde el último día hábil de cada mes').filter({ visible: true }).first()).toBeVisible();
});

test('Mi corte de mes: un día inválido no se puede guardar', async ({ page, request }) => {
  await openApp(page);
  await periodo(page).selectOption('cycle');
  await boton(page, 'Editar período').click();
  await page.getByRole('button', { name: 'Cambiar mi corte de mes' }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Corte de mes' });
  await dialog.getByText('Desde un día fijo').click();
  await dialog.getByLabel('Día de cobro').fill('45');
  await expect(dialog.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  expect(await savedCutoff(request)).toBeNull();
});

test('Por meses: se recuerda al recargar aunque haya un período fijado, y al elegir otra cosa se olvida', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('finanzas.pinnedPeriod', JSON.stringify({ start: '2026-11-30', end: '' })));
  await openApp(page);
  await expect(periodo(page)).toHaveValue('custom');

  await periodo(page).selectOption('cycle');
  await boton(page, 'Editar período').click();
  await boton(page, '3 meses').click();
  const elegido = await periodo(page).locator('option:checked').innerText();
  await page.reload();
  await expect(periodo(page)).toHaveValue('cycle');
  await expect(periodo(page).locator('option:checked')).toHaveText(elegido);

  await periodo(page).selectOption('month');
  await page.reload();
  await expect(periodo(page)).toHaveValue('custom'); // el fijado sigue guardado
});
