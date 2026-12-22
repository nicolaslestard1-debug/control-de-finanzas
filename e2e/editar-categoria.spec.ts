import { test, expect } from '@playwright/test';
import { goTo, openApp, rows, saved, seed, todayAR } from './helpers';

test('Editar no cambia la categoría, aunque el movimiento sea de otro tipo', async ({ page, request }) => {
  test.slow(); // en el celular, cada aviso tapa un rato la fila siguiente
  const date = todayAR();
  const original = [
    { type: 'income' as const, amount: 5000, category: 'Freelance', description: 'Uno', date },
    { type: 'saving' as const, amount: 7000, category: 'Dólares', description: 'Dos', date },
    { type: 'expense' as const, amount: 100, category: 'Transporte', description: 'Tres', date },
    { type: 'refund' as const, amount: 50, category: 'Otros', description: 'Cuatro', date },
  ];
  await seed(request, original);
  await openApp(page);
  await goTo(page, 'Historial');
  for (const { description } of original) {
    const row = rows(page).filter({ hasText: description });
    await row.hover();
    await row.locator('[title="Editar"]').click();
    const sheet = page.getByRole('dialog');
    await sheet.getByPlaceholder('0.00').fill('1234');
    await sheet.locator('button[type="submit"]').click();
    await expect(sheet).toBeHidden();
  }
  const pares = (list: { description: string; type: string; category: string; amount: number }[]) =>
    list.map((t) => `${t.description}|${t.type}|${t.category}|${t.amount}`).sort();
  await expect.poll(async () => pares(await saved(request))).toEqual(pares(original.map((t) => ({ ...t, amount: 1234 }))));
});

test('Elegir otro tipo a mano sí vuelve a la primera categoría de ese tipo', async ({ page, request }) => {
  await seed(request, [{ type: 'expense', amount: 100, category: 'Transporte', description: 'Tres', date: todayAR() }]);
  await openApp(page);
  await goTo(page, 'Historial');
  const row = rows(page).filter({ hasText: 'Tres' });
  await row.hover();
  await row.locator('[title="Editar"]').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Ingreso' }).click();
  await sheet.locator('button[type="submit"]').click();
  await expect.poll(async () => (await saved(request)).map((t) => `${t.type}|${t.category}`)).toEqual(['income|Sueldo']);
});
