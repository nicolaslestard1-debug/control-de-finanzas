import { expect, type Page, type APIRequestContext } from '@playwright/test';

export type SeedTx = { type: 'expense' | 'income' | 'refund' | 'saving'; amount: number; category: string; description: string; date: string; usd?: number };

export const emptyStore = () => ({
  transactions: {} as Record<string, unknown>,
  customCategories: { expense: [], income: [], refund: [], saving: [] },
  recurring: {},
  sheets: null,
});

/** Replaces the test data file with these movements (ids t0, t1, ...). */
export async function seed(request: APIRequestContext, txs: SeedTx[] = []) {
  const store = emptyStore();
  txs.forEach((t, i) => {
    store.transactions[`t${i}`] = { id: `t${i}`, userId: 'local-guest', createdAt: '2026-01-01T00:00:00.000Z', ...t };
  });
  const res = await request.put('/api/data', { data: store });
  expect(res.ok()).toBeTruthy();
}

/** What the app has saved, read straight from the test data file. */
export async function saved(request: APIRequestContext) {
  const res = await request.get('/api/data');
  const store = await res.json();
  return Object.values(store.transactions ?? {}) as (SeedTx & { id: string })[];
}

/** Waits until what is saved matches, since the app saves in the background. */
export async function expectSaved(request: APIRequestContext, check: (txs: (SeedTx & { id: string })[]) => boolean) {
  await expect.poll(async () => check(await saved(request)), { timeout: 10_000 }).toBe(true);
}

export async function openApp(page: Page) {
  await page.goto('/');
  // The header logo is there once the app is past the loading spinner.
  await expect(page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).first()).toBeVisible();
}

export async function goTo(page: Page, section: 'Inicio' | 'Historial' | 'Fijos' | 'Grupos' | 'Análisis') {
  await page.getByRole('button', { name: section, exact: true }).filter({ visible: true }).first().click();
}

/** The list rows of movements that are on screen. */
export const rows = (page: Page) =>
  page.locator('main div.group:visible').filter({ has: page.locator('[title="Editar"]') });

export async function openNewMovement(page: Page) {
  await page.getByRole('button', { name: 'Nuevo movimiento' }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo movimiento' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Local date as YYYY-MM-DD in the test time zone (Argentina). */
export async function todayInBrowser(page: Page) {
  return page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
}

/** Today in Argentina as YYYY-MM-DD, for seeding (the app itself uses localIsoDate). */
export function todayAR() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
}
