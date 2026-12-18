import { test, expect } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { goTo, openApp, seed, todayAR, type SeedTx } from './helpers';

const card = (page: Page) => page.getByRole('region', { name: 'Posibles fijos' });

/** YYYY-MM-DD for `day` of the month `back` months before the current one (Argentina). */
function monthDay(back: number, day: number) {
  const [y, m] = todayAR().split('-').map(Number);
  const d = new Date(y, m - 1 - back, day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

async function store(request: APIRequestContext) {
  return (await request.get('/api/data')).json();
}

test.beforeEach(async ({ request }) => {
  const rows: SeedTx[] = [];
  for (const back of [3, 2, 1]) {
    rows.push({ type: 'expense', amount: 9000 + back, category: 'Recreativo', description: 'Netflix', date: monthDay(back, 5) });
    rows.push({ type: 'expense', amount: 25000, category: 'Otros', description: 'Internet Fibertel', date: monthDay(back, 12) });
    // A habit, not a bill: several times a month.
    for (const day of [2, 9, 16]) rows.push({ type: 'expense', amount: 30000, category: 'Comida', description: 'Coto', date: monthDay(back, day) });
  }
  await seed(request, rows);
});

test('Posibles fijos: agregar crea el Fijo desde el mes que viene', async ({ page, request }) => {
  await openApp(page);
  await goTo(page, 'Fijos');
  await expect(card(page).getByRole('listitem')).toHaveCount(2);
  await expect(card(page)).not.toContainText('Coto');

  await card(page).getByRole('button', { name: 'Agregar a Fijos: Netflix' }).click();
  await expect(card(page).getByRole('listitem')).toHaveCount(1);

  const currentMonth = todayAR().slice(0, 7);
  await expect.poll(async () => Object.values((await store(request)).recurring ?? {})).toEqual([
    expect.objectContaining({ type: 'expense', description: 'Netflix', amount: 9001, category: 'Recreativo', dayOfMonth: 5, lastProcessedMonth: currentMonth, active: true }),
  ]);
  // Nothing was charged for this month.
  const txs = Object.values((await store(request)).transactions) as { recurringId?: string }[];
  expect(txs.filter((t) => t.recurringId)).toHaveLength(0);
});

test('Posibles fijos: "No es fijo" se recuerda y se puede deshacer', async ({ page, request }) => {
  await openApp(page);
  await goTo(page, 'Fijos');
  await card(page).getByRole('button', { name: 'No es fijo: Internet Fibertel' }).click();
  await expect(card(page).getByRole('listitem')).toHaveCount(1);
  await expect.poll(async () => (await store(request)).suggestions?.dismissedRecurring).toEqual(['internet fibertel']);

  await page.reload();
  await goTo(page, 'Fijos');
  await expect(card(page).getByRole('listitem')).toHaveCount(1);
  await expect(card(page)).not.toContainText('Fibertel');

  await card(page).getByRole('button', { name: 'No es fijo: Netflix' }).click();
  await expect(card(page)).toBeHidden();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(card(page).getByRole('listitem')).toHaveCount(1);
  await expect(card(page)).toContainText('Netflix');
  expect(Object.keys((await store(request)).recurring ?? {})).toHaveLength(0);
});
