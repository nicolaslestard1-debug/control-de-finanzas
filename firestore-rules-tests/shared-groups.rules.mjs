// Pruebas de las reglas de seguridad de los grupos compartidos, contra el simulador de Firebase.
// No forman parte de `npm test` porque necesitan Java y el simulador. Cómo correrlas:
//   1) En una carpeta aparte: npm i firebase-tools@13 @firebase/rules-unit-testing firebase@11 --legacy-peer-deps
//   2) Copiar acá firestore.rules y este archivo, y un firebase.json con el emulador de firestore en el puerto 8089.
//   3) ./node_modules/.bin/firebase emulators:exec --only firestore --project demo-test "node shared-groups.rules.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, arrayUnion, arrayRemove, deleteField } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-test',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8089 },
});

let failures = 0;
let total = 0;
async function check(name, fn) {
  total += 1;
  try {
    await fn();
    console.log('  ok   ', name);
  } catch (error) {
    failures += 1;
    console.log('  FALLA', name, '\n        ', String(error?.message ?? error).split('\n')[0]);
  }
}

const dbOf = (uid) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());
const baseGroup = (over = {}) => ({
  name: 'Casa', ownerUid: 'ana', memberUids: ['ana', 'beto'], inviteOpen: true,
  members: { ana: { name: 'Ana' }, beto: { name: 'Beto' } }, createdAt: new Date(), ...over,
});
const baseExpense = (over = {}) => ({
  groupId: 'g1', kind: 'expense', description: 'Super', amount: 100, paidBy: 'ana', splitAmong: ['ana', 'beto'],
  date: '2026-12-01', createdBy: 'ana', createdAt: new Date(), ...over,
});

async function reset(group = baseGroup(), expenses = { e1: baseExpense() }) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'sharedGroups/g1'), group);
    for (const [id, data] of Object.entries(expenses)) await setDoc(doc(db, `sharedGroups/g1/expenses/${id}`), data);
    await setDoc(doc(db, 'users/ana/transactions/t1'), { amount: 1 });
  });
}

console.log('Datos personales (no cambian)');
await reset();
await check('cada uno lee lo suyo', () => assertSucceeds(getDoc(doc(dbOf('ana'), 'users/ana/transactions/t1'))));
await check('nadie lee lo de otro', () => assertFails(getDoc(doc(dbOf('beto'), 'users/ana/transactions/t1'))));
await check('sin sesión no se lee nada', () => assertFails(getDoc(doc(dbOf(null), 'users/ana/transactions/t1'))));
await check('un miembro de un grupo no ve los datos personales de otro miembro', () => assertFails(getDoc(doc(dbOf('beto'), 'users/ana/transactions/t1'))));

console.log('Crear grupo');
await reset();
const fresh = { name: 'Viaje', ownerUid: 'carla', memberUids: ['carla'], inviteOpen: true, members: { carla: { name: 'Carla' } }, createdAt: new Date() };
await check('crea un grupo propio', () => assertSucceeds(setDoc(doc(dbOf('carla'), 'sharedGroups/g2'), fresh)));
await check('no crea con otro dueño', () => assertFails(setDoc(doc(dbOf('carla'), 'sharedGroups/g3'), { ...fresh, ownerUid: 'ana' })));
await check('no crea metiendo a otros miembros', () => assertFails(setDoc(doc(dbOf('carla'), 'sharedGroups/g4'), { ...fresh, memberUids: ['carla', 'ana'], members: { carla: { name: 'C' }, ana: { name: 'A' } } })));
await check('no crea sin nombre', () => assertFails(setDoc(doc(dbOf('carla'), 'sharedGroups/g5'), { ...fresh, name: '' })));
await check('no crea con campos de más', () => assertFails(setDoc(doc(dbOf('carla'), 'sharedGroups/g6'), { ...fresh, extra: 1 })));
await check('sin sesión no crea', () => assertFails(setDoc(doc(dbOf(null), 'sharedGroups/g7'), fresh)));

console.log('Leer grupo');
await reset();
await check('un miembro lo lee', () => assertSucceeds(getDoc(doc(dbOf('beto'), 'sharedGroups/g1'))));
await check('quien no es miembro no lo lee', () => assertFails(getDoc(doc(dbOf('carla'), 'sharedGroups/g1'))));
await check('sin sesión no lo lee', () => assertFails(getDoc(doc(dbOf(null), 'sharedGroups/g1'))));
await check('lista los grupos propios', () => assertSucceeds(getDocs(query(collection(dbOf('beto'), 'sharedGroups'), where('memberUids', 'array-contains', 'beto')))));
await check('no lista los grupos de otro', () => assertFails(getDocs(query(collection(dbOf('beto'), 'sharedGroups'), where('memberUids', 'array-contains', 'ana')))));
await check('no lista todos los grupos', () => assertFails(getDocs(collection(dbOf('beto'), 'sharedGroups'))));

console.log('Unirse con el link');
const join = (uid, name = 'Carla') => updateDoc(doc(dbOf(uid), 'sharedGroups/g1'), { memberUids: arrayUnion(uid), [`members.${uid}`]: { name } });
await reset();
await check('se suma con el link abierto', () => assertSucceeds(join('carla')));
await reset(baseGroup({ inviteOpen: false }));
await check('no se suma con el link cerrado', () => assertFails(join('carla')));
await reset();
await check('no suma a otra persona en su lugar', () => assertFails(updateDoc(doc(dbOf('carla'), 'sharedGroups/g1'), { memberUids: arrayUnion('dani'), 'members.dani': { name: 'Dani' } })));
await check('no se suma y de paso se hace dueña', () => assertFails(updateDoc(doc(dbOf('carla'), 'sharedGroups/g1'), { memberUids: arrayUnion('carla'), 'members.carla': { name: 'C' }, ownerUid: 'carla' })));
await check('no se suma y reabre el link', () => assertFails(updateDoc(doc(dbOf('carla'), 'sharedGroups/g1'), { memberUids: arrayUnion('carla'), 'members.carla': { name: 'C' }, inviteOpen: false })));
await check('no se suma pisando el nombre de otro', () => assertFails(updateDoc(doc(dbOf('carla'), 'sharedGroups/g1'), { memberUids: arrayUnion('carla'), 'members.carla': { name: 'C' }, 'members.ana': { name: 'Hackeada' } })));
await check('no se suma sin dejar su nombre', () => assertFails(updateDoc(doc(dbOf('carla'), 'sharedGroups/g1'), { memberUids: arrayUnion('carla') })));
await check('sin sesión no se suma', () => assertFails(updateDoc(doc(dbOf(null), 'sharedGroups/g1'), { memberUids: arrayUnion('carla'), 'members.carla': { name: 'C' } })));
await check('quien ya es miembro no se vuelve a sumar', () => assertFails(join('beto', 'Otro')));
const full = Array.from({ length: 20 }, (_, i) => `u${i}`);
await reset(baseGroup({ memberUids: full, members: Object.fromEntries(full.map((u) => [u, { name: u }])), ownerUid: 'u0' }));
await check('no se suma si el grupo está lleno (20)', () => assertFails(join('carla')));

console.log('Irse del grupo');
await reset();
await check('un miembro se va y su nombre queda', () => assertSucceeds(updateDoc(doc(dbOf('beto'), 'sharedGroups/g1'), { memberUids: arrayRemove('beto') })));
await reset();
await check('el dueño no puede irse (debe borrar el grupo)', () => assertFails(updateDoc(doc(dbOf('ana'), 'sharedGroups/g1'), { memberUids: arrayRemove('ana') })));
await check('un miembro no saca a otro', () => assertFails(updateDoc(doc(dbOf('beto'), 'sharedGroups/g1'), { memberUids: arrayRemove('ana') })));
await check('al irse no puede borrar su nombre del grupo', () => assertFails(updateDoc(doc(dbOf('beto'), 'sharedGroups/g1'), { memberUids: arrayRemove('beto'), 'members.beto': deleteField() })));
await check('quien no es miembro no puede "irse"', () => assertFails(updateDoc(doc(dbOf('carla'), 'sharedGroups/g1'), { memberUids: arrayRemove('ana') })));

console.log('El dueño saca a alguien');
const tres = () => reset(baseGroup({ memberUids: ['ana', 'beto', 'carla'], members: { ana: { name: 'Ana' }, beto: { name: 'Beto' }, carla: { name: 'Carla' } } }));
const g1 = (uid) => doc(dbOf(uid), 'sharedGroups/g1');
await tres();
await check('el dueño saca a un miembro', () => assertSucceeds(updateDoc(g1('ana'), { memberUids: arrayRemove('beto') })));
await check('quien fue sacado ya no lee el grupo', () => assertFails(getDoc(g1('beto'))));
await check('quien fue sacado ya no lee los gastos', () => assertFails(getDoc(doc(dbOf('beto'), 'sharedGroups/g1/expenses/e1'))));
await tres();
await check('el dueño no saca a dos a la vez', () => assertFails(updateDoc(g1('ana'), { memberUids: ['ana'] })));
await check('el dueño no saca a dos repitiendo su id', () => assertFails(updateDoc(g1('ana'), { memberUids: ['ana', 'ana'] })));
await check('el dueño no se saca a sí mismo', () => assertFails(updateDoc(g1('ana'), { memberUids: arrayRemove('ana') })));
await check('el dueño no cambia una persona por otra', () => assertFails(updateDoc(g1('ana'), { memberUids: ['ana', 'dani'] })));
await check('al sacar no puede borrar el nombre', () => assertFails(updateDoc(g1('ana'), { memberUids: arrayRemove('beto'), 'members.beto': deleteField() })));
await check('al sacar no puede cambiar otra cosa', () => assertFails(updateDoc(g1('ana'), { memberUids: arrayRemove('beto'), inviteOpen: false })));
await check('un miembro no saca a un tercero', () => assertFails(updateDoc(g1('beto'), { memberUids: arrayRemove('carla') })));

console.log('Dueño y cambios del grupo');
await reset();
await check('el dueño renombra', () => assertSucceeds(updateDoc(doc(dbOf('ana'), 'sharedGroups/g1'), { name: 'Casa nueva' })));
await check('el dueño cierra el link', () => assertSucceeds(updateDoc(doc(dbOf('ana'), 'sharedGroups/g1'), { inviteOpen: false })));
await check('el dueño no cambia al dueño', () => assertFails(updateDoc(doc(dbOf('ana'), 'sharedGroups/g1'), { ownerUid: 'beto' })));
await check('el dueño no suma gente a mano', () => assertFails(updateDoc(doc(dbOf('ana'), 'sharedGroups/g1'), { memberUids: arrayUnion('dani'), 'members.dani': { name: 'D' } })));
await check('un miembro no renombra', () => assertFails(updateDoc(doc(dbOf('beto'), 'sharedGroups/g1'), { name: 'Mío' })));
await check('un miembro no cierra el link', () => assertFails(updateDoc(doc(dbOf('beto'), 'sharedGroups/g1'), { inviteOpen: false })));
await check('un miembro no borra el grupo', () => assertFails(deleteDoc(doc(dbOf('beto'), 'sharedGroups/g1'))));
await check('el dueño borra el grupo', () => assertSucceeds(deleteDoc(doc(dbOf('ana'), 'sharedGroups/g1'))));

console.log('Gastos del grupo');
await reset(baseGroup({ memberUids: ['ana', 'beto'], members: { ana: { name: 'Ana' }, beto: { name: 'Beto' }, carla: { name: 'Carla' } } }));
const exp = (uid, id, data) => setDoc(doc(dbOf(uid), `sharedGroups/g1/expenses/${id}`), data);
await check('un miembro lee los gastos', () => assertSucceeds(getDoc(doc(dbOf('beto'), 'sharedGroups/g1/expenses/e1'))));
await check('quien no es miembro no los lee', () => assertFails(getDoc(doc(dbOf('dani'), 'sharedGroups/g1/expenses/e1'))));
await check('quien se fue ya no los lee', () => assertFails(getDoc(doc(dbOf('carla'), 'sharedGroups/g1/expenses/e1'))));
await check('sin sesión no los lee', () => assertFails(getDoc(doc(dbOf(null), 'sharedGroups/g1/expenses/e1'))));
await check('un miembro carga un gasto', () => assertSucceeds(exp('beto', 'n1', baseExpense({ createdBy: 'beto', paidBy: 'beto' }))));
await check('quien no es miembro no carga', () => assertFails(exp('dani', 'n2', baseExpense({ createdBy: 'dani' }))));
await check('no carga a nombre de otro', () => assertFails(exp('beto', 'n3', baseExpense({ createdBy: 'ana' }))));
await check('no carga con alguien de afuera como pagador', () => assertFails(exp('beto', 'n4', baseExpense({ createdBy: 'beto', paidBy: 'dani' }))));
await check('no reparte con alguien de afuera', () => assertFails(exp('beto', 'n5', baseExpense({ createdBy: 'beto', splitAmong: ['ana', 'dani'] }))));
await check('no carga monto cero', () => assertFails(exp('beto', 'n6', baseExpense({ createdBy: 'beto', amount: 0 }))));
await check('no carga monto negativo', () => assertFails(exp('beto', 'n7', baseExpense({ createdBy: 'beto', amount: -5 }))));
await check('no carga monto como texto', () => assertFails(exp('beto', 'n8', baseExpense({ createdBy: 'beto', amount: '100' }))));
await check('no carga sin repartir', () => assertFails(exp('beto', 'n9', baseExpense({ createdBy: 'beto', splitAmong: [] }))));
await check('no carga en otro grupo por el campo groupId', () => assertFails(exp('beto', 'n10', baseExpense({ createdBy: 'beto', groupId: 'otro' }))));
await check('no carga con campos de más', () => assertFails(exp('beto', 'n11', baseExpense({ createdBy: 'beto', extra: true }))));
await check('anota un pago entre miembros', () => assertSucceeds(exp('beto', 'p1', baseExpense({ createdBy: 'beto', kind: 'payment', paidBy: 'beto', splitAmong: ['ana'] }))));
await check('quien cargó el gasto lo borra', async () => { await exp('beto', 'mio', baseExpense({ createdBy: 'beto', paidBy: 'beto' })); await assertSucceeds(deleteDoc(doc(dbOf('beto'), 'sharedGroups/g1/expenses/mio'))); });
await check('el dueño borra el gasto de otro', () => assertSucceeds(deleteDoc(doc(dbOf('ana'), 'sharedGroups/g1/expenses/n1'))));
await reset();
await check('un miembro no borra el gasto de otro', () => assertFails(deleteDoc(doc(dbOf('beto'), 'sharedGroups/g1/expenses/e1'))));
await check('nadie edita un gasto', () => assertFails(updateDoc(doc(dbOf('ana'), 'sharedGroups/g1/expenses/e1'), { amount: 5 })));
await check('quien no es miembro no borra', () => assertFails(deleteDoc(doc(dbOf('dani'), 'sharedGroups/g1/expenses/e1'))));

await env.cleanup();
console.log(`\n${total - failures} de ${total} casos como se esperaba${failures ? ` — ${failures} FALLARON` : ''}.`);
process.exit(failures ? 1 : 0);
