# Control de Finanzas

App web para registrar gastos, ingresos, reembolsos y ahorros. Pensada para el día a día en Argentina: la usás en la computadora o en el celular, con la misma cuenta de Google, y los datos se sincronizan.

**Probar la app:** [https://control-de-finanzas-six.vercel.app](https://control-de-finanzas-six.vercel.app)

Entrá con Google. En el celular, abrí el mismo link y agregala a la pantalla de inicio para usarla como app.

---

## Qué hace

- Carga gastos, ingresos, reembolsos y ahorros, con categorías
- **Carga rápida** por texto o dictado: «café 2800, uber 3200»
- **Gastos fijos y cuotas** que se cargan solos cada mes, con aviso de próximos pagos
- **Grupos** para dividir gastos con otras personas (balances y saldar deudas)
- Balance, gráficos y análisis del período, con filtro de fechas
- **Funciona sin internet**: lo que cargues se guarda en el aparato y se sincroniza al volver la conexión
- Exporta a CSV o Excel, y baja una **copia de seguridad** de todo en un archivo (menú de descarga del encabezado)
- Deshacer al borrar un movimiento
- Puede sincronizar con Google Sheets
- Modo claro y oscuro

Cada persona ve **solo sus** datos. Si compartís el link, quien entre usa su propia cuenta de Google.

---

## Cómo usarla

1. Abrí [la app en Vercel](https://control-de-finanzas-six.vercel.app).
2. Iniciá sesión con Google.
3. Cargá un movimiento. Al recargar la página, tiene que seguir ahí.

**En el iPhone:** Safari → Compartir → Agregar a inicio.  
**En Android:** Chrome → menú ⋮ → Agregar a pantalla de inicio.

---

## Stack

React, Vite, Tailwind, Firebase (Authentication + Firestore) y Vercel. En local puede guardar en un archivo JSON, sin Google.

---

## Correrla en tu máquina

Hace falta Node.js 22 o más.

```bash
git clone https://github.com/nicolaslestard1-debug/control-de-finanzas.git
cd control-de-finanzas
npm install
npm run dev
```

Abrí la URL que muestre la terminal (por ejemplo `http://localhost:3000`).

### Pruebas

```bash
npm test
```

Revisa automáticamente las reglas de fechas, gastos fijos, cuotas, grupos, carga rápida, filtro de período y copia de seguridad.

#### Pruebas en el navegador

```bash
npm run test:e2e
```

Abren la app de verdad (en ancho de compu y de celular) y prueban lo que más importa: cargar un movimiento y que siga después de recargar, que la fecha sea la de Argentina aunque sea de noche, editar sin duplicar, borrar y recuperar con "Deshacer", la carga rápida y los totales de Análisis. Usan un archivo de datos aparte en la carpeta temporal del sistema, así que **no tocan tus datos**.

La primera vez en tu máquina, instalá el navegador de pruebas:

```bash
npx playwright install chromium
```

No hace falta configurar variables de entorno.

Para que el login de Google y el guardado en la nube funcionen en producción, hay que configurar un proyecto de Firebase (Authentication con Google y Firestore) y desplegar, por ejemplo en Vercel.

---

Hecha a partir de un export de Google AI Studio.
