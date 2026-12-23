import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { NO_LISTS, cleanLists, type CategoryLists } from './categoryChange';
import { db } from './firebase';
import { isLocalUser, readLocal, subscribeLocal } from './localStore';

// Las categorías que la persona eligió no ver: users/{uid}/settings/categories = { hidden }. Solo lee.
export function useHiddenCategories(user: { uid: string } | null, ready: boolean): CategoryLists {
  const [hidden, setHidden] = useState<CategoryLists>(NO_LISTS);
  useEffect(() => {
    setHidden(NO_LISTS);
    if (!ready || !user) return;
    if (isLocalUser(user)) {
      const apply = () => setHidden(cleanLists(readLocal().categories?.hidden));
      apply();
      return subscribeLocal(apply);
    }
    return onSnapshot(
      doc(db, `users/${user.uid}/settings/categories`),
      (snapshot) => setHidden(snapshot.exists() ? cleanLists(snapshot.data().hidden) : NO_LISTS),
      (error) => console.error('Error reading hidden categories:', error),
    );
  }, [user?.uid, ready]);
  return hidden;
}
