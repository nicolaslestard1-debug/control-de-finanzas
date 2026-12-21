import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp, saved, seed } from './helpers';

const tx = (n: number, description: string) => ({ type: 'expense' as const, amount: 100 * n, category: 'Comida', description, date: '2026-12-0' + n });

async function abrirRestaurar(page: Page) {
  await page.getByRole('button', { name: 'Exportar datos' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Restaurar copia…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Restaurar copia de seguridad' });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function archivo(contenido: unknown, nombre = 'copia.json') {
  const dir = await mkdtemp(join(tmpdir(), 'copia-'));
  const ruta = join(dir, nombre);
  await writeFile(ruta, typeof contenido === 'string' ? contenido : JSON.stringify(contenido));
  return ruta;
}

const copia = (transactions: unknown[]) => ({
  app: 'control-de-finanzas', version: 1, transactions, recurring: [], groups: [], groupExpenses: [],
  customCategories: { expense: [], income: [], refund: [], saving: [] }, budgets: {}, dismissedSuggestions: [],
});
const fila = (id: string, description: string, n: number) => ({
  id, userId: 'otra-cuenta', type: 'expense', amount: 100 * n, category: 'Comida', description, date: `2026-12-0${n}`, createdAt: '2026-12-01T10:00:00.000Z',
});

test('Restaurar: muestra el resumen, agrega solo lo que falta y no toca lo que ya está', async ({ page, request }) => {
  await seed(request, [tx(1, 'Nuevo nombre'), tx(2, 'Segundo')]);
  await openApp(page);
  const dialog = await abrirRestaurar(page);

  // La copia tiene t0 con otro nombre (no debe pisar), t1 igual y t2 que falta.
  const ruta = await archivo(copia([fila('t0', 'Nombre viejo', 1), fila('t1', 'Segundo', 2), fila('t2', 'Tercero', 3)]));
  await dialog.getByLabel('Archivo de la copia').setInputFiles(ruta);
  await expect(dialog.getByText('3 en la copia · 2 ya estaban')).toBeVisible();
  await expect(dialog.getByText('se agregan 1')).toBeVisible();

  // Mientras no se confirme, no se escribe nada.
  expect(await saved(request)).toHaveLength(2);

  await dialog.getByRole('button', { name: 'Agregar 1' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await saved(request)).length).toBe(3);

  const guardados = await saved(request);
  expect(guardados.find((t) => t.id === 't0')?.description).toBe('Nuevo nombre'); // lo existente no se pisa
  const nuevo = guardados.find((t) => t.id === 't2');
  expect(nuevo?.description).toBe('Tercero');
  expect(nuevo).toMatchObject({ userId: 'local-guest' }); // queda a nombre de esta cuenta

  // Restaurar la misma copia otra vez no agrega nada.
  const otra = await abrirRestaurar(page);
  await otra.getByLabel('Archivo de la copia').setInputFiles(ruta);
  await expect(otra.getByText('Tu cuenta ya tiene todo lo de esta copia')).toBeVisible();
  await expect(otra.getByRole('button', { name: /^Agregar/ })).toHaveCount(0);
  await otra.getByRole('button', { name: 'Cancelar' }).click();
  expect(await saved(request)).toHaveLength(3);
});

test('Restaurar: Deshacer deja todo como estaba', async ({ page, request }) => {
  await seed(request, [tx(1, 'Uno')]);
  await openApp(page);
  const dialog = await abrirRestaurar(page);
  await dialog.getByLabel('Archivo de la copia').setInputFiles(await archivo(copia([fila('t0', 'Uno', 1), fila('x1', 'Otro', 2), fila('x2', 'Otro más', 3)])));
  await dialog.getByRole('button', { name: 'Agregar 2' }).click();
  await expect.poll(async () => (await saved(request)).length).toBe(3);

  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect.poll(async () => (await saved(request)).map((t) => t.id)).toEqual(['t0']);
});

test('Restaurar: una copia hecha por la misma app vuelve completa', async ({ page, request }) => {
  await seed(request, [tx(1, 'Uno'), tx(2, 'Dos'), tx(3, 'Tres')]);
  await openApp(page);
  await page.getByRole('button', { name: 'Exportar datos' }).filter({ visible: true }).first().click();
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Copia de seguridad (todo)' }).click(),
  ]);
  const ruta = join(await mkdtemp(join(tmpdir(), 'copia-')), 'copia.json');
  await descarga.saveAs(ruta);

  // Se pierde todo y se restaura.
  await seed(request, []);
  await page.reload();
  const dialog = await abrirRestaurar(page);
  await dialog.getByLabel('Archivo de la copia').setInputFiles(ruta);
  await expect(dialog.getByText('se agregan 3')).toBeVisible();
  await dialog.getByRole('button', { name: 'Agregar 3' }).click();
  await expect.poll(async () => (await saved(request)).map((t) => t.description).sort()).toEqual(['Dos', 'Tres', 'Uno']);
});

test('Restaurar: un archivo que no es una copia se rechaza sin tocar nada', async ({ page, request }) => {
  await seed(request, [tx(1, 'Uno')]);
  await openApp(page);
  const dialog = await abrirRestaurar(page);

  await dialog.getByLabel('Archivo de la copia').setInputFiles(await archivo('esto no es json'));
  await expect(dialog.getByRole('alert')).toContainText('no es una copia de seguridad válida');

  await dialog.getByLabel('Archivo de la copia').setInputFiles(await archivo({ app: 'otra-app', transactions: [] }));
  await expect(dialog.getByRole('alert')).toContainText('no es una copia de seguridad de Control de Finanzas');
  await expect(dialog.getByRole('button', { name: /^Agregar/ })).toHaveCount(0);
  expect(await saved(request)).toHaveLength(1);
});

test('Restaurar: lo dañado dentro de la copia se descarta y se avisa', async ({ page, request }) => {
  await seed(request, []);
  await openApp(page);
  const dialog = await abrirRestaurar(page);
  const rota = { ...fila('t9', 'Mala', 1), date: '2026-02-30' };
  await dialog.getByLabel('Archivo de la copia').setInputFiles(await archivo(copia([fila('t8', 'Buena', 1), rota, { id: 'sin-datos' }])));
  await expect(dialog.getByText('2 no se pudieron leer y se descartan')).toBeVisible();
  await dialog.getByRole('button', { name: 'Agregar 1' }).click();
  await expect.poll(async () => (await saved(request)).map((t) => t.id)).toEqual(['t8']);
});

test('La copia incluye los grupos compartidos y al restaurar avisa que no se tocan', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    localStorage.setItem('finanzas_local_shared', JSON.stringify({
      groups: {
        g: { id: 'g', name: 'Casa', ownerUid: 'local-guest', memberUids: ['local-guest', 'u-beto'], members: { 'local-guest': { name: 'Yo' }, 'u-beto': { name: 'Beto' } }, inviteOpen: true },
        ajeno: { id: 'ajeno', name: 'Ajeno', ownerUid: 'otro', memberUids: ['otro'], members: { otro: { name: 'Otro' } }, inviteOpen: true },
      },
      expenses: { g: { e: { id: 'e', groupId: 'g', kind: 'expense', description: 'Super', amount: 1000, paidBy: 'local-guest', splitAmong: ['local-guest', 'u-beto'], date: '2026-12-21', createdBy: 'local-guest' } } },
    }));
  });
  await page.getByRole('button', { name: 'Exportar datos' }).filter({ visible: true }).first().click();
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Copia de seguridad (todo)' }).click(),
  ]);
  const ruta = await descarga.path();
  const copiaGuardada = JSON.parse(await readFile(ruta, 'utf8'));
  expect(copiaGuardada.sharedGroups).toHaveLength(1);
  expect(copiaGuardada.sharedGroups[0]).toMatchObject({ name: 'Casa', expenses: [{ description: 'Super', amount: 1000 }] });

  const dialog = await abrirRestaurar(page);
  await dialog.getByLabel('Archivo de la copia').setInputFiles({ name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(copiaGuardada)) });
  await expect(dialog.getByText('1 grupo compartido')).toBeVisible();
});

test('Restaurar: las metas de ahorro vuelven si no había ninguna, y Deshacer las saca', async ({ page, request }) => {
  await seed(request, [tx(1, 'Uno')]);
  await openApp(page);
  const dialog = await abrirRestaurar(page);
  const goals = { enabled: true, items: [{ id: 'g1', name: 'Viaje', target: 1000, currency: 'USD', category: '' }] };
  await dialog.getByLabel('Archivo de la copia').setInputFiles(await archivo({ ...copia([fila('t0', 'Uno', 1)]), goals }));
  await expect(dialog.getByText(/Tus metas de ahorro/)).toBeVisible();
  await dialog.getByRole('button', { name: /^Agregar|^Restaurar/ }).click();
  const tarjeta = page.getByRole('region', { name: 'Metas de ahorro' });
  await expect(tarjeta.getByText('Viaje')).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(tarjeta).toHaveCount(0);
});
