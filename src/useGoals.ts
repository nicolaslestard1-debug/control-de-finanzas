import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { NO_GOALS, cleanGoals, type Goals } from './goals';
import { isLocalUser, readLocal, subscribeLocal } from './localStore';

// Las metas guardadas en la cuenta. Solo lee.
export function useGoals(user: { uid: string } | null, ready: boolean): Goals {
  const [goals, setGoals] = useState<Goals>(NO_GOALS);
  useEffect(() => {
    setGoals(NO_GOALS);
    if (!ready || !user) return;
    if (isLocalUser(user)) {
      const apply = () => setGoals(cleanGoals(readLocal().goals));
      apply();
      return subscribeLocal(apply);
    }
    return onSnapshot(
      doc(db, `users/${user.uid}/settings/goals`),
      (snapshot) => setGoals(snapshot.exists() ? cleanGoals(snapshot.data()) : NO_GOALS),
      (error) => console.error('Error reading goals:', error),
    );
  }, [user?.uid, ready]);
  return goals;
}
