// Lectura y escritura de los grupos compartidos. En la cuenta de Google usa Firestore (`sharedGroups/…`);
// en modo local (desarrollo) usa una copia en el navegador, sin tocar el servidor ni tus datos de prueba.
import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, setDoc, updateDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { isLocalUser } from './localStore';
import { waitForWrite } from './offline';
import { cleanMemberName, SHARED_MAX_MEMBERS, type SharedExpenseDoc, type SharedGroupDoc } from './sharedGroups';

export type ApiUser = { uid: string; displayName?: string | null };
export type NewSharedExpense = Pick<SharedExpenseDoc, 'kind' | 'description' | 'amount' | 'paidBy' | 'splitAmong' | 'date'>;

// ---------- copia local (solo desarrollo) ----------
const LOCAL_KEY = 'finanzas_local_shared';
type LocalShared = { groups: Record<string, SharedGroupDoc>; expenses: Record<string, Record<string, SharedExpenseDoc>> };
const localListeners = new Set<() => void>();

export function readLocalShared(): LocalShared {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
    return { groups: parsed.groups ?? {}, expenses: parsed.expenses ?? {} };
  } catch {
    return { groups: {}, expenses: {} };
  }
}
function writeLocalShared(data: LocalShared) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
  localListeners.forEach((fn) => fn());
}
export function subscribeLocalShared(listener: () => void) {
  localListeners.add(listener);
  return () => {
    localListeners.delete(listener);
  };
}

const late = (what: string) => (error: unknown) => console.error(`Shared groups: ${what} failed`, error);

// ---------- operaciones ----------
export async function createSharedGroup(user: ApiUser, name: string): Promise<string> {
  const id = crypto.randomUUID();
  const group = {
    name: name.trim().slice(0, 80),
    ownerUid: user.uid,
    memberUids: [user.uid],
    members: { [user.uid]: { name: cleanMemberName(user.displayName) } },
    inviteOpen: true,
  };
  if (isLocalUser(user)) {
    const data = readLocalShared();
    data.groups[id] = { id, ...group, createdAt: new Date().toISOString() };
    writeLocalShared(data);
    return id;
  }
  await waitForWrite(setDoc(doc(db, 'sharedGroups', id), { ...group, createdAt: serverTimestamp() }), late('create'));
  return id;
}

export async function addSharedExpense(user: ApiUser, groupId: string, expense: NewSharedExpense): Promise<void> {
  const data = { ...expense, groupId, createdBy: user.uid };
  if (isLocalUser(user)) {
    const all = readLocalShared();
    const id = crypto.randomUUID();
    (all.expenses[groupId] ??= {})[id] = { id, ...data, createdAt: new Date().toISOString() };
    writeLocalShared(all);
    return;
  }
  await waitForWrite(addDoc(collection(db, 'sharedGroups', groupId, 'expenses'), { ...data, createdAt: serverTimestamp() }).then(() => undefined), late('add expense'));
}

// Copia gastos (ya armados y revisados por planImport). Cada uno tiene un id fijo: si se repite, se pisa a sí mismo.
// Van de a pocos documentos sueltos (no en lote) para que las reglas de Firebase revisen cada uno por separado.
export async function importSharedExpenses(user: ApiUser, groupId: string, docs: (NewSharedExpense & { id: string })[]): Promise<void> {
  if (isLocalUser(user)) {
    const all = readLocalShared();
    const bucket = (all.expenses[groupId] ??= {});
    for (const item of docs) {
      if (bucket[item.id]) continue;
      bucket[item.id] = { ...item, groupId, createdBy: user.uid, createdAt: new Date().toISOString() };
    }
    writeLocalShared(all);
    return;
  }
  for (let i = 0; i < docs.length; i += 10) {
    const chunk = docs.slice(i, i + 10);
    await waitForWrite(
      Promise.all(
        chunk.map(({ id, kind, description, amount, paidBy, splitAmong, date }) =>
          setDoc(doc(db, 'sharedGroups', groupId, 'expenses', id), {
            groupId, kind, description, amount, paidBy, splitAmong, date, createdBy: user.uid, createdAt: serverTimestamp(),
          }),
        ),
      ).then(() => undefined),
      late('import expenses'),
    );
  }
}

export async function deleteSharedExpense(user: ApiUser, groupId: string, expenseId: string): Promise<void> {
  if (isLocalUser(user)) {
    const all = readLocalShared();
    delete all.expenses[groupId]?.[expenseId];
    writeLocalShared(all);
    return;
  }
  await waitForWrite(deleteDoc(doc(db, 'sharedGroups', groupId, 'expenses', expenseId)), late('delete expense'));
}

export async function setInviteOpen(user: ApiUser, groupId: string, open: boolean): Promise<void> {
  if (isLocalUser(user)) {
    const all = readLocalShared();
    if (all.groups[groupId]) all.groups[groupId].inviteOpen = open;
    writeLocalShared(all);
    return;
  }
  await waitForWrite(updateDoc(doc(db, 'sharedGroups', groupId), { inviteOpen: open }), late('invite toggle'));
}

// Te vas del grupo; tu nombre y tus gastos quedan para que las cuentas sigan cerrando.
export async function leaveSharedGroup(user: ApiUser, groupId: string): Promise<void> {
  if (isLocalUser(user)) {
    const all = readLocalShared();
    const group = all.groups[groupId];
    if (group) group.memberUids = group.memberUids.filter((uid) => uid !== user.uid);
    writeLocalShared(all);
    return;
  }
  await waitForWrite(updateDoc(doc(db, 'sharedGroups', groupId), { memberUids: arrayRemove(user.uid) }), late('leave'));
}

// Solo el dueño. Saca a otra persona; su nombre y sus gastos quedan para que las cuentas sigan cerrando.
export async function removeSharedMember(user: ApiUser, groupId: string, memberUid: string): Promise<void> {
  if (isLocalUser(user)) {
    const all = readLocalShared();
    const group = all.groups[groupId];
    if (group && group.ownerUid === user.uid && memberUid !== user.uid) {
      group.memberUids = group.memberUids.filter((uid) => uid !== memberUid);
    }
    writeLocalShared(all);
    return;
  }
  await waitForWrite(updateDoc(doc(db, 'sharedGroups', groupId), { memberUids: arrayRemove(memberUid) }), late('remove member'));
}

// Solo el dueño. Borra primero los gastos y después el grupo.
export async function deleteSharedGroup(user: ApiUser, groupId: string, expenseIds: string[]): Promise<void> {
  if (isLocalUser(user)) {
    const all = readLocalShared();
    delete all.groups[groupId];
    delete all.expenses[groupId];
    writeLocalShared(all);
    return;
  }
  await Promise.all(expenseIds.map((id) => deleteDoc(doc(db, 'sharedGroups', groupId, 'expenses', id))));
  await deleteDoc(doc(db, 'sharedGroups', groupId));
}

export type JoinResult = 'joined' | 'already' | 'unavailable' | 'offline' | 'error';

// Quien abre el link se suma solo si el link sigue abierto. Las reglas de Firebase lo vuelven a comprobar.
export async function joinSharedGroup(user: ApiUser, groupId: string): Promise<JoinResult> {
  if (isLocalUser(user)) {
    const all = readLocalShared();
    const group = all.groups[groupId];
    if (!group) return 'unavailable';
    if (group.memberUids.includes(user.uid)) return 'already';
    if (!group.inviteOpen || group.memberUids.length >= SHARED_MAX_MEMBERS) return 'unavailable';
    group.memberUids.push(user.uid);
    group.members[user.uid] = { name: cleanMemberName(user.displayName) };
    writeLocalShared(all);
    return 'joined';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  const ref = doc(db, 'sharedGroups', groupId);
  try {
    // Si se puede leer, ya sos parte del grupo.
    const existing = await getDoc(ref);
    if (existing.exists()) return 'already';
  } catch {
    // Sin permiso de lectura: todavía no sos miembro, seguimos.
  }
  try {
    await updateDoc(ref, { memberUids: arrayUnion(user.uid), [`members.${user.uid}`]: { name: cleanMemberName(user.displayName) } });
    return 'joined';
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'permission-denied' || code === 'not-found') return 'unavailable';
    console.error('Shared groups: join failed', error);
    return 'error';
  }
}
