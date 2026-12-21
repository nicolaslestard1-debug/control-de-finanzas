import { test, expect } from '@playwright/test';
import { openApp, seed, todayAR } from './helpers';

const muchos = () => Array.from({ length: 12 }, (_, i) => ({ type: 'expense' as const, amount: 100 + i, category: 'Comida', description: `Gasto ${i}`, date: todayAR() }));

test('Recordatorio de copia: «Más tarde» lo oculta y no vuelve al recargar', async ({ page, request }) => {
  await seed(request, muchos());
  await openApp(page);
  const aviso = page.getByRole('region', { name: 'Recordatorio de copia' });
  await expect(aviso).toContainText('Todavía no hiciste');
  await aviso.getByRole('button', { name: 'Más tarde' }).click();
  await expect(aviso).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Últimos movimientos')).toBeVisible();
  await expect(aviso).toHaveCount(0);
});

test('Recordatorio de copia: vuelve a los 30 días y se va al hacer la copia', async ({ page, request }) => {
  await seed(request, muchos());
  await page.addInitScript(() => {
    if (!localStorage.getItem('finanzas_backup_local-guest')) {
      localStorage.setItem('finanzas_backup_local-guest', JSON.stringify({ lastAt: Date.now() - 40 * 24 * 60 * 60 * 1000 }));
    }
  });
  await openApp(page);
  const aviso = page.getByRole('region', { name: 'Recordatorio de copia' });
  await expect(aviso).toContainText('Hace 40 días');
  await Promise.all([page.waitForEvent('download'), aviso.getByRole('button', { name: 'Hacer copia' }).click()]);
  await expect(aviso).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Últimos movimientos')).toBeVisible();
  await expect(aviso).toHaveCount(0);
});
