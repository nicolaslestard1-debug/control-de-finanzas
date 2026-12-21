import { test, expect } from '@playwright/test';
import { expectSaved, openApp, saved, seed, todayAR } from './helpers';

test('Ajustar un total anota una sola diferencia, con su tipo y descripción', async ({ page, request }) => {
  const d = todayAR();
  await seed(request, [
    { type: 'saving', amount: 1000, category: 'FCI', description: 'Ahorro', date: d },
    { type: 'income', amount: 5000, category: 'Sueldo', description: 'Sueldo', date: d },
    { type: 'expense', amount: 2000, category: 'Comida', description: 'Super', date: d },
  ]);
  await openApp(page);
  for (const [nombre, total, tipo, diferencia] of [['ahorros', '700', 'saving', -300], ['ingresos', '5500', 'income', 500], ['gastos', '2100', 'expense', 100]] as const) {
    await page.getByRole('button', { name: `Ajustar ${nombre}` }).click();
    await page.getByLabel(`Nuevo total de ${nombre}`).fill(total);
    await page.getByLabel(`Nuevo total de ${nombre}`).press('Enter');
    await expectSaved(request, (txs) => txs.some((t) => t.type === tipo && t.amount === diferencia && t.category === 'Ajuste' && t.description === `Ajuste manual de ${nombre}`));
    await expect(page.getByLabel(`Nuevo total de ${nombre}`)).toHaveCount(0);
  }
  expect(await saved(request)).toHaveLength(6);
});
