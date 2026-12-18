import { test, expect } from '@playwright/test';
import { goTo, openApp, seed, todayAR } from './helpers';

// The app's service worker would answer the requests before the test could block them.
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ request }) => {
  await seed(request, [{ type: 'expense', amount: 1500, category: 'Comida', description: 'Café', date: todayAR() }]);
});

test('Cada pestaña carga su parte sin romper el resto', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Fijos');
  await expect(page.getByRole('heading', { name: 'Automáticos mensuales' })).toBeVisible();
  await goTo(page, 'Grupos');
  await expect(page.getByRole('heading', { name: /Grupos/ }).first()).toBeVisible();
  await goTo(page, 'Análisis');
  await expect(page.getByRole('heading', { name: 'Evolución mes a mes' })).toBeVisible();
});

test('Si una sección no se puede descargar, avisa y el resto de la app sigue andando', async ({ page }) => {
  // Simulates losing the connection while the Grupos part is being downloaded.
  await page.route(/GroupsCard/, (route) => route.abort());
  await openApp(page);
  await goTo(page, 'Grupos');
  const alert = page.getByRole('alert').filter({ hasText: 'No se pudo cargar esta sección' });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Reintentar' })).toBeVisible();

  // Movements are untouched and other tabs keep working.
  await goTo(page, 'Inicio');
  await expect(page.getByText('Café').first()).toBeVisible();
  await goTo(page, 'Fijos');
  await expect(page.getByRole('heading', { name: 'Automáticos mensuales' })).toBeVisible();
});
