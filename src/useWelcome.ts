import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { isLocalUser } from './localStore';
import { parseJoinParam } from './sharedGroups';
import { WELCOME_SEEN_KEY } from './WelcomeDialog';

// Lo que recibe a alguien al entrar: la bienvenida y la invitación a un grupo compartido.
// isEmptyAccount: ya se leyó la cuenta y no tiene movimientos.
export function useWelcome(user: User | null, isEmptyAccount: boolean) {
  const [showWelcome, setShowWelcome] = useState(false);
  // Link de invitación a un grupo compartido. Se guarda en el dispositivo para que sobreviva al inicio de sesión.
  const [pendingJoin, setPendingJoin] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const fromLink = parseJoinParam(window.location.search);
    if (fromLink) {
      localStorage.setItem('finanzas.pendingJoin', fromLink);
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      return fromLink;
    }
    return parseJoinParam(`?unirme=${localStorage.getItem('finanzas.pendingJoin') ?? ''}`);
  });

  // Bienvenida: solo a quien entra por primera vez (sin movimientos) y una sola vez por dispositivo.
  // En modo local (desarrollo) solo se muestra con ?bienvenida en la dirección.
  useEffect(() => {
    if (!user || !isEmptyAccount || pendingJoin) return;
    if (localStorage.getItem(WELCOME_SEEN_KEY)) return;
    if (isLocalUser(user) && !new URLSearchParams(window.location.search).has('bienvenida')) return;
    setShowWelcome(true);
  }, [user, isEmptyAccount, pendingJoin]);

  const finishJoin = () => {
    localStorage.removeItem('finanzas.pendingJoin');
    setPendingJoin(null);
  };

  const closeWelcome = () => {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
    setShowWelcome(false);
  };

  return { showWelcome, openWelcome: () => setShowWelcome(true), closeWelcome, pendingJoin, finishJoin };
}
