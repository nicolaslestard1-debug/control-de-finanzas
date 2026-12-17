import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { isLocalUser, readLocal } from './localStore';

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
