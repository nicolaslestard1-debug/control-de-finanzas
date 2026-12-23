// Escribe en la cuenta lo que planeó restore.ts y sabe deshacerlo. Solo agrega documentos nuevos
// (con el mismo identificador de la copia) y ajustes que estaban vacíos.
import { doc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { isLocalUser } from './localStore';
import { waitForWrite } from './offline';
import type { RestoreCurrent, RestorePlan } from './restore';

type Persist = (path: string, data: Record<string, unknown>, mode?: 'set' | 'update') => Promise<void>;
type PersistDelete = (path: string) => Promise<void>;

export type RestoreHelpers = { persistSet: Persist; persistDelete: PersistDelete; stamp: () => unknown };

export type RestoreApplied = {
  paths: string[]; // documentos agregados, dentro de users/{uid}/
  undo: () => Promise<void>;
};

const CHUNK = 400;
const late = (error: unknown) => console.error('Restore: write confirmed late with an error', error);

async function setMany(uid: string, items: { path: string; data: Record<string, unknown> }[], local: boolean, helpers: RestoreHelpers) {
  if (local) {
    for (const item of items) await helpers.persistSet(`users/${uid}/${item.path}`, item.data);
    return;
  }
  for (let i = 0; i < items.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const item of items.slice(i, i + CHUNK)) batch.set(doc(db, `users/${uid}/${item.path}`), item.data);
    await waitForWrite(batch.commit(), late);
  }
}

async function deleteMany(uid: string, paths: string[], local: boolean, helpers: RestoreHelpers) {
  if (local) {
    for (const path of paths) await helpers.persistDelete(`users/${uid}/${path}`);
    return;
  }
  for (let i = 0; i < paths.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const path of paths.slice(i, i + CHUNK)) batch.delete(doc(db, `users/${uid}/${path}`));
    await waitForWrite(batch.commit(), late);
  }
}

export async function applyRestore(
  user: { uid: string },
  plan: RestorePlan,
  current: RestoreCurrent,
  helpers: RestoreHelpers
): Promise<RestoreApplied> {
  const uid = user.uid;
  const local = isLocalUser(user);

  // Primero los documentos nuevos, después los ajustes.
  await setMany(uid, plan.writes, local, helpers);

  const settingUndo: (() => Promise<void>)[] = [];
  if (plan.categories) {
    const previous = current.customCategories;
    await helpers.persistSet(`users/${uid}/customCategories/categories`, { userId: uid, ...plan.categories.next });
    settingUndo.push(() => helpers.persistSet(`users/${uid}/customCategories/categories`, { userId: uid, ...previous }));
  }
  if (plan.budgets) {
    await helpers.persistSet(`users/${uid}/settings/budgets`, { limits: plan.budgets, updatedAt: helpers.stamp() });
    settingUndo.push(() => helpers.persistSet(`users/${uid}/settings/budgets`, { limits: {}, updatedAt: helpers.stamp() }));
  }
  if (plan.goals) {
    await helpers.persistSet(`users/${uid}/settings/goals`, { ...plan.goals, updatedAt: helpers.stamp() });
    settingUndo.push(() => helpers.persistSet(`users/${uid}/settings/goals`, { enabled: false, items: [], ...current.goals, updatedAt: helpers.stamp() }));
  }
  if (plan.hidden) {
    await helpers.persistSet(`users/${uid}/settings/categories`, { hidden: plan.hidden, updatedAt: helpers.stamp() });
    settingUndo.push(() => helpers.persistSet(`users/${uid}/settings/categories`, { hidden: {}, updatedAt: helpers.stamp() }));
  }
  if (plan.cutoff) {
    await helpers.persistSet(`users/${uid}/settings/period`, { cutoff: plan.cutoff, updatedAt: helpers.stamp() });
    settingUndo.push(() => helpers.persistSet(`users/${uid}/settings/period`, { cutoff: current.cutoff, updatedAt: helpers.stamp() }));
  }
  if (plan.dismissed) {
    await helpers.persistSet(`users/${uid}/settings/suggestions`, { dismissedRecurring: plan.dismissed.next, updatedAt: helpers.stamp() });
    settingUndo.push(() => helpers.persistSet(`users/${uid}/settings/suggestions`, { dismissedRecurring: current.dismissed, updatedAt: helpers.stamp() }));
  }

  const paths = plan.writes.map((w) => w.path);
  return {
    paths,
    undo: async () => {
      await deleteMany(uid, paths, local, helpers);
      for (const revert of settingUndo) await revert();
    },
  };
}

