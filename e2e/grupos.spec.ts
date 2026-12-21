import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openApp, goTo, seed } from './helpers';

test.beforeEach(async ({ request }) => {
  await seed(request, []);
});

const detalle = (page: Page, nombre: string) => page.getByRole('dialog', { name: `Grupo ${nombre}` });

async function nuevoGrupo(page: Page, nombre: string, tipo: 'Solo para mí' | 'Compartido', personas?: string) {
  await page.getByRole('button', { name: 'Nuevo grupo' }).click();
  const form = page.getByRole('form', { name: 'Nuevo grupo' });
  await form.getByRole('button', { name: new RegExp(tipo) }).click();
  await form.getByLabel('Nombre').fill(nombre);
  if (personas) await form.getByLabel('Con quiénes').fill(personas);
  await form.getByRole('button', { name: 'Crear grupo' }).click();
}

test('Grupo personal (como siempre): se crea con nombres, se carga un gasto y se calcula quién debe', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Grupos');
  await nuevoGrupo(page, 'Asado', 'Solo para mí', 'Juan, Ana');
  const d = detalle(page, 'Asado');
  await expect(d).toBeVisible();
  await d.getByLabel('Qué').fill('Carne');
  await d.getByLabel('Monto').fill('300');
  await d.getByRole('button', { name: 'Agregar gasto' }).click();
  await expect(d.getByText('Te deben $ 200,00').first()).toBeVisible();
  // Personal: se pueden sumar nombres a mano y no hay link de invitación.
  await expect(d.getByLabel('Sumar persona')).toBeVisible();
  await expect(d.getByRole('region', { name: 'Invitar' })).toHaveCount(0);
});

test('Grupo compartido: se crea sin nombres, da un link, se cargan gastos y se puede cerrar el link', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Grupos');
  await nuevoGrupo(page, 'Casa', 'Compartido');
  const d = detalle(page, 'Casa');
  await expect(d).toBeVisible();

  const link = await d.getByLabel('Link de invitación').inputValue();
  expect(link).toMatch(/\/\?unirme=[0-9a-f-]{36}$/);
  await expect(d.getByLabel('Sumar persona')).toHaveCount(0);

  await d.getByLabel('Qué').fill('Expensas');
  await d.getByLabel('Monto').fill('1000');
  await d.getByRole('button', { name: 'Agregar gasto' }).click();
  await expect(d.getByText('Expensas').first()).toBeVisible();
  // Solo estoy yo: lo pagué entero y no me debe nadie.
  await expect(d.getByText('Están todos a mano.')).toBeVisible();

  // El dueño puede cerrar y volver a abrir el link.
  await d.getByRole('button', { name: 'Cerrar el link' }).click();
  await expect(d.getByText('El link está cerrado')).toBeVisible();
  await expect(d.getByLabel('Link de invitación')).toHaveCount(0);
  await d.getByRole('button', { name: 'Volver a abrir el link' }).click();
  await expect(d.getByLabel('Link de invitación')).toBeVisible();

  // Lo compartido aparece marcado en la lista.
  await d.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(page.getByText('Compartido').first()).toBeVisible();
});

test('Grupo compartido: el dueño lo borra (con confirmación) y desaparece', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Grupos');
  await nuevoGrupo(page, 'Viaje', 'Compartido');
  const d = detalle(page, 'Viaje');
  await d.getByRole('button', { name: 'Borrar grupo' }).click();
  await expect(d.getByText('para todos los miembros')).toBeVisible();
  await d.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(d).toBeHidden();
  await expect(page.getByRole('button', { name: /Viaje/ })).toHaveCount(0);
});

test('Link de invitación: pregunta antes de sumar y avisa si el grupo ya no existe', async ({ page }) => {
  await openApp(page);
  await page.goto('/?unirme=00000000-0000-4000-8000-000000000000');
  const invitacion = page.getByRole('dialog', { name: 'Invitación a un grupo' });
  await expect(invitacion).toBeVisible();
  await expect(page).not.toHaveURL(/unirme/);
  await invitacion.getByRole('button', { name: 'Unirme al grupo' }).click();
  await expect(invitacion.getByRole('alert')).toContainText('Este link ya no sirve');
  await invitacion.getByRole('button', { name: 'Ahora no' }).click();
  await expect(invitacion).toBeHidden();

  // No vuelve a preguntar al recargar.
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Invitación a un grupo' })).toHaveCount(0);
});

test('Link de invitación: quien ya es parte lo sabe y va a Grupos', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Grupos');
  await nuevoGrupo(page, 'Casa', 'Compartido');
  const d = detalle(page, 'Casa');
  const link = await d.getByLabel('Link de invitación').inputValue();
  await page.goto(new URL(link).pathname + new URL(link).search);
  const invitacion = page.getByRole('dialog', { name: 'Invitación a un grupo' });
  await invitacion.getByRole('button', { name: 'Unirme al grupo' }).click();
  await expect(page.getByText('Ya sos parte de ese grupo.')).toBeVisible();
  await expect(page.getByText('Casa').first()).toBeVisible();
});

test('Link de invitación con valores raros se ignora', async ({ page }) => {
  await page.goto('/?unirme=../../users/otro/transactions');
  await expect(page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Invitación a un grupo' })).toHaveCount(0);
});

test('Pasar un grupo personal a compartido: se traen los gastos sin duplicar y el personal queda igual', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Grupos');
  await nuevoGrupo(page, 'Asado', 'Solo para mí', 'Juan, Ana');
  const personal = detalle(page, 'Asado');
  await personal.getByLabel('Qué').fill('Carne');
  await personal.getByLabel('Monto').fill('300');
  await personal.getByRole('button', { name: 'Agregar gasto' }).click();
  await expect(personal.getByText('Carne').first()).toBeVisible();

  // Con confirmación: se crea un grupo compartido nuevo.
  await personal.getByRole('button', { name: 'Pasar a compartido' }).click();
  await expect(personal.getByText('quedan como están')).toBeVisible();
  await personal.getByRole('button', { name: 'Sí, crear el compartido' }).click();
  const shared = page.getByRole('dialog', { name: 'Grupo Asado' });
  await expect(shared.getByLabel('Link de invitación')).toBeVisible();
  await expect(shared.getByRole('region', { name: 'Traer gastos' })).toBeVisible();
  await shared.getByRole('button', { name: 'Cerrar', exact: true }).click();

  // Juan y Ana se suman (simulado: en local no hay otra cuenta real).
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('finanzas_local_shared') || '{}');
    const group = Object.values(data.groups)[0] as { memberUids: string[]; members: Record<string, { name: string }> };
    group.memberUids.push('u-juan', 'u-ana');
    group.members['u-juan'] = { name: 'Juan' };
    group.members['u-ana'] = { name: 'Ana Gómez' };
    localStorage.setItem('finanzas_local_shared', JSON.stringify(data));
  });
  await page.reload();
  await goTo(page, 'Grupos');
  await page.getByRole('button', { name: /Asado/ }).filter({ hasText: 'Compartido' }).click();
  const d = page.getByRole('dialog', { name: 'Grupo Asado' });
  const traer = d.getByRole('region', { name: 'Traer gastos' });
  await traer.getByRole('button', { name: 'Traer gastos…' }).click();
  await expect(traer.getByLabel('Grupo personal')).toHaveValue(/.+/); // mismo nombre: ya viene elegido
  await expect(traer.getByLabel('Cuenta de Juan')).toHaveValue('u-juan');
  await expect(traer.getByLabel('Cuenta de Ana')).toHaveValue('u-ana');
  await expect(traer.getByText(/Se traerían 1 de 1 gastos/)).toBeVisible();

  // Sin asignar a Juan, el gasto queda afuera.
  await traer.getByLabel('Cuenta de Juan').selectOption('');
  await expect(traer.getByText(/Se traerían 0 de 1/)).toBeVisible();
  await expect(traer.getByText(/quedan afuera/)).toBeVisible();
  await traer.getByLabel('Cuenta de Juan').selectOption('u-juan');

  await traer.getByRole('button', { name: 'Traer 1 gastos' }).click();
  await expect(d.getByText('Carne').first()).toBeVisible();
  await expect(traer.getByText(/Se traerían 0 de 1/)).toBeVisible();
  await expect(traer.getByText(/1 ya estaban traídos/)).toBeVisible();
  await expect(traer.getByRole('button', { name: 'Traer 0 gastos' })).toBeDisabled();
  await expect(d.getByText('Te deben $ 200,00').first()).toBeVisible();

  // El grupo personal sigue con su gasto.
  await d.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: /Asado/ }).filter({ hasNotText: 'Compartido' }).click();
  await expect(detalle(page, 'Asado').getByText('Carne').first()).toBeVisible();
});

test('Grupo compartido: el dueño saca a una persona (con confirmación)', async ({ page }) => {
  await openApp(page);
  await goTo(page, 'Grupos');
  await nuevoGrupo(page, 'Casa', 'Compartido');
  await detalle(page, 'Casa').getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('finanzas_local_shared') || '{}');
    const group = Object.values(data.groups)[0] as { memberUids: string[]; members: Record<string, { name: string }> };
    group.memberUids.push('u-beto');
    group.members['u-beto'] = { name: 'Beto' };
    localStorage.setItem('finanzas_local_shared', JSON.stringify(data));
  });
  await page.reload();
  await goTo(page, 'Grupos');
  await page.getByRole('button', { name: /Casa/ }).click();
  const d = detalle(page, 'Casa');

  await d.getByRole('button', { name: 'Sacar a Beto' }).click();
  await expect(d.getByText('El link está abierto')).toBeVisible();
  await d.getByRole('button', { name: 'No', exact: true }).click();
  await expect(d.getByText('¿Sacar a Beto')).toHaveCount(0);

  await d.getByRole('button', { name: 'Sacar a Beto' }).click();
  await d.getByRole('button', { name: 'Sí, sacar' }).click();
  await expect(d.getByRole('region', { name: 'Personas' }).getByText('Beto (ya no está)')).toBeVisible();
  await expect(d.getByRole('button', { name: /Sacar a/ })).toHaveCount(0);
});
