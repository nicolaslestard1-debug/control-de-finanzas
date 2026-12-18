import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { isLocalUser } from './localStore';
import { readLocalShared, subscribeLocalShared } from './sharedGroupsApi';
import { cleanSharedExpense, cleanSharedGroup, type SharedExpenseDoc, type SharedGroupDoc } from './sharedGroups';

// Los grupos donde estás hoy y sus gastos. Cada grupo tiene su propia lista de gastos que se sigue en vivo.
export function useSharedGroups(user: { uid: string } | null, ready: boolean) {
  const [groups, setGroups] = useState<SharedGroupDoc[]>([]);
  const [expensesByGroup, setExpensesByGroup] = useState<Record<string, SharedExpenseDoc[]>>({});
  const listeners = useRef(new Map<string, () => void>());

  useEffect(() => {
    const stopAll = () => {
      listeners.current.forEach((stop) => stop());
      listeners.current.clear();
    };

    if (!ready || !user) {
      setGroups([]);
      setExpensesByGroup({});
      return;
    }

    if (isLocalUser(user)) {
      const apply = () => {
        const local = readLocalShared();
        const mine = Object.values(local.groups).filter((g) => g.memberUids.includes(user.uid));
        setGroups(mine);
        setExpensesByGroup(
          Object.fromEntries(mine.map((g) => [g.id, Object.values(local.expenses[g.id] ?? {})]))
        );
      };
      apply();
      return subscribeLocalShared(apply);
    }

    const stopGroups = onSnapshot(
      query(collection(db, 'sharedGroups'), where('memberUids', 'array-contains', user.uid)),
      (snapshot) => {
        const next = snapshot.docs.map((d) => cleanSharedGroup(d.id, d.data({ serverTimestamps: 'estimate' })));
        setGroups(next);
        const ids = new Set(next.map((g) => g.id));
        // Deja de seguir los grupos que ya no están (te fuiste o se borraron).
        for (const [id, stop] of listeners.current) {
          if (!ids.has(id)) {
            stop();
            listeners.current.delete(id);
            setExpensesByGroup((current) => {
              const { [id]: _removed, ...rest } = current;
              return rest;
            });
          }
        }
        // Empieza a seguir los grupos nuevos.
        for (const id of ids) {
          if (listeners.current.has(id)) continue;
          const stop = onSnapshot(
            collection(db, 'sharedGroups', id, 'expenses'),
            (expenseSnapshot) => {
              const items = expenseSnapshot.docs.map((d) => cleanSharedExpense(d.id, id, d.data({ serverTimestamps: 'estimate' })));
              setExpensesByGroup((current) => ({ ...current, [id]: items }));
            },
            (error) => console.error('Error reading shared expenses', error)
          );
          listeners.current.set(id, stop);
        }
      },
      (error) => console.error('Error reading shared groups', error)
    );

    return () => {
      stopGroups();
      stopAll();
    };
  }, [user?.uid, ready]);

  return { groups, expensesByGroup };
}
