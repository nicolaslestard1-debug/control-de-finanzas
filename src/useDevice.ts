// Lo que depende del dispositivo y no de la cuenta: tamaño de pantalla, tema y conexión.
import { useEffect, useState } from 'react';

// Tailwind's lg breakpoint: the budgets card sits in the side column there and in the main column on phones.
export function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return isDesktop;
}

export function useDarkMode() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark' || 
        (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  return [isDarkMode, setIsDarkMode] as const;
}

export function useConnection(hasPendingWrites: boolean) {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [showSyncing, setShowSyncing] = useState(false);

  // Online writes confirm in well under a second; only mention syncing when it takes longer.
  useEffect(() => {
    if (!isOnline || !hasPendingWrites) {
      setShowSyncing(false);
      return;
    }
    const timer = setTimeout(() => setShowSyncing(true), 1200);
    return () => clearTimeout(timer);
  }, [isOnline, hasPendingWrites]);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return { isOnline, showSyncing };
}
