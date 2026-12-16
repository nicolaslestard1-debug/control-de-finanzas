import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { isLocalUser, readLocal, subscribeLocal } from './localStore';
import type { Group, GroupExpense } from './groups';

function toGroup(id: string, data: Record<string, unknown>): Group {
  return {
    id,
    name: String(data.name ?? 'Grupo'),
    members: Array.isArray(data.members) ? (data.members as Group['members']) : [],
    createdAt: data.createdAt,
  };
}

function toExpense(id: string, data: Record<string, unknown>): GroupExpense {
  return {
    id,
    groupId: String(data.groupId ?? ''),
    kind: data.kind === 'payment' ? 'payment' : 'expense',
    description: String(data.description ?? ''),
    amount: Number(data.amount) || 0,
    paidBy: String(data.paidBy ?? ''),
    splitAmong: Array.isArray(data.splitAmong) ? (data.splitAmong as string[]) : [],
    date: String(data.date ?? ''),
    createdAt: data.createdAt,
  };
}

export function useGroups(user: { uid: string } | null, ready: boolean) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [expenses, setExpenses] = useState<GroupExpense[]>([]);

  useEffect(() => {
    if (!ready || !user) {
      setGroups([]);
      setExpenses([]);
      return;
    }

    if (isLocalUser(user)) {
      const apply = () => {
        const local = readLocal();
        setGroups(Object.values(local.groups || {}).map((row) => toGroup(String(row.id), row)));
        setExpenses(Object.values(local.groupExpenses || {}).map((row) => toExpense(String(row.id), row)));
      };
      apply();
      return subscribeLocal(apply);
    }

    const unsubscribeGroups = onSnapshot(
      collection(db, `users/${user.uid}/groups`),
      (snapshot) => setGroups(snapshot.docs.map((docSnap) => toGroup(docSnap.id, docSnap.data()))),
      (error) => console.error('Error reading groups', error)
    );
    const unsubscribeExpenses = onSnapshot(
      collection(db, `users/${user.uid}/groupExpenses`),
      (snapshot) => setExpenses(snapshot.docs.map((docSnap) => toExpense(docSnap.id, docSnap.data({ serverTimestamps: 'estimate' })))),
      (error) => console.error('Error reading group expenses', error)
    );
    return () => {
      unsubscribeGroups();
      unsubscribeExpenses();
    };
  }, [user, ready]);

  return { groups, expenses };
}
