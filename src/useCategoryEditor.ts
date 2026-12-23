import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { TransactionType } from './categories';
import { changeWrites, planCategoryChange, undoWrites, type CategoryChange, type CategoryState, type CategoryWrite } from './categoryChange';
import { db } from './firebase';
import { isLocalUser, writeLocal } from './localStore';
import type { ShowToast } from './notices';
import { waitForWrite } from './offline';

const CHUNK = 400; // Firestore acepta hasta 500 cambios juntos

// Guarda lo que se decide en "Mis categorías": agregar, ocultar, renombrar, juntar y deshacer.
export function useCategoryEditor({ user, state, showToast, onChanged }: {
  user: User | null;
  state: CategoryState;
  showToast: ShowToast;
  onChanged: (change: CategoryChange) => void; // para que un formulario abierto no siga con el nombre viejo
}) {
  const latest = useRef(state);
  latest.current = state;
  const [lastChange, setLastChange] = useState<CategoryChange | null>(null);

  const write = async (writes: CategoryWrite[]) => {
    if (!user || writes.length === 0) return;
    const full = writes.map((item) => ({
      path: `users/${user.uid}/${item.path}`,
      mode: item.mode,
      data:
        item.mode === 'update' ? item.data
          : item.path.startsWith('customCategories') ? { userId: user.uid, ...item.data }
            : { ...item.data, updatedAt: serverTimestamp() },
    }));
    if (isLocalUser(user)) {
      for (const item of full) writeLocal(item.path, item.data, item.mode);
      return;
    }
    // Cada tanda se guarda entera o no se guarda.
    for (let i = 0; i < full.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const item of full.slice(i, i + CHUNK)) {
        if (item.mode === 'update') batch.update(doc(db, item.path), item.data);
        else batch.set(doc(db, item.path), item.data);
      }
      await waitForWrite(batch.commit(), (error) => {
        console.error('Category change confirmed late with an error', error);
        showToast('Un cambio de categorías no se pudo guardar. Revisá la lista e intentá de nuevo.', 'error');
      });
    }
  };

  const attempt = async (work: () => Promise<void>, failure: string): Promise<boolean> => {
    try {
      await work();
      return true;
    } catch (error) {
      console.error('Category editor error', error);
      showToast(failure, 'error');
      return false;
    }
  };

  const addCategory = (type: TransactionType, name: string) =>
    attempt(async () => {
      const { custom } = latest.current;
      if (custom[type].includes(name)) return;
      await write([{ path: 'customCategories/categories', data: { ...custom, [type]: [...custom[type], name] }, mode: 'set' }]);
    }, 'No se pudo agregar la categoría. Intentá de nuevo.');

  // Solo para una propia que nadie usa.
  const removeCategory = (type: TransactionType, name: string) =>
    attempt(async () => {
      const { custom } = latest.current;
      await write([{ path: 'customCategories/categories', data: { ...custom, [type]: custom[type].filter((item) => item !== name) }, mode: 'set' }]);
    }, 'No se pudo eliminar la categoría. Intentá de nuevo.');

  const setHidden = (type: TransactionType, name: string, hide: boolean) =>
    attempt(async () => {
      const { hidden } = latest.current;
      const rest = hidden[type].filter((item) => item !== name);
      await write([{ path: 'settings/categories', data: { hidden: { ...hidden, [type]: hide ? [...rest, name] : rest } }, mode: 'set' }]);
    }, 'No se pudo guardar. Intentá de nuevo.');

  const changeCategory = (type: TransactionType, from: string, to: string) =>
    attempt(async () => {
      const change = planCategoryChange(latest.current, type, from, to);
      await write(changeWrites(latest.current, change));
      setLastChange(change);
      onChanged(change);
    }, 'No se pudo hacer el cambio. Revisá tu conexión e intentá de nuevo.');

  const undoLast = () =>
    attempt(async () => {
      if (!lastChange) return;
      await write(undoWrites(latest.current, lastChange));
      if (lastChange.addsTo) onChanged({ ...lastChange, from: lastChange.to, to: lastChange.from });
      setLastChange(null);
    }, 'No se pudo deshacer. Intentá de nuevo.');

  return { lastChange, addCategory, removeCategory, setHidden, changeCategory, undoLast };
}
