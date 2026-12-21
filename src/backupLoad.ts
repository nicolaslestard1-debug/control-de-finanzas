import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { isLocalUser, readLocal } from './localStore';
import { readLocalShared } from './sharedGroupsApi';

// Groups are only loaded while their tab is open, so the backup reads them on demand.
export async function loadGroupsForBackup(user: { uid: string }): Promise<{ groups: unknown[]; groupExpenses: unknown[] }> {
  if (isLocalUser(user)) {
    const local = readLocal();
    return {
      groups: Object.values(local.groups || {}),
      groupExpenses: Object.values(local.groupExpenses || {}),
    };
  }
  const [groups, groupExpenses] = await Promise.all([
    getDocs(collection(db, `users/${user.uid}/groups`)),
    getDocs(collection(db, `users/${user.uid}/groupExpenses`)),
  ]);
  return {
    groups: groups.docs.map((d) => ({ id: d.id, ...d.data() })),
    groupExpenses: groupExpenses.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}

// Los grupos compartidos donde estás hoy, cada uno con sus gastos. Solo lee.
export async function loadSharedForBackup(user: { uid: string }): Promise<unknown[]> {
  if (isLocalUser(user)) {
    const local = readLocalShared();
    return Object.values(local.groups)
      .filter((group) => group.memberUids.includes(user.uid))
      .map((group) => ({ ...group, expenses: Object.values(local.expenses[group.id] ?? {}) }));
  }
  const groups = await getDocs(query(collection(db, 'sharedGroups'), where('memberUids', 'array-contains', user.uid)));
  return Promise.all(
    groups.docs.map(async (group) => {
      const expenses = await getDocs(collection(db, 'sharedGroups', group.id, 'expenses'));
      return { id: group.id, ...group.data(), expenses: expenses.docs.map((d) => ({ id: d.id, ...d.data() })) };
    }),
  );
}
