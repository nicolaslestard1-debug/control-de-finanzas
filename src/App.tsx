import React, { Suspense, lazy, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { X } from 'lucide-react';
import { auth, db, googleProvider } from './firebase';
import { signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged, User, GoogleAuthProvider, browserPopupRedirectResolver } from 'firebase/auth';
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, query, serverTimestamp, getDocFromServer } from 'firebase/firestore';
import { LOCAL_USER, isLocalUser, enableLocalMode, subscribeLocal, readLocal, writeLocal, deleteLocal, hydrateFromServer } from './localStore';
import { formatPeriodLabel, transactionInPeriod } from './periodFilter';
import { localIsoDate } from './dates';
import { LazySection, lazyRetry } from './LazySection';
import { useGoogleSheets } from './useGoogleSheets';
import { SheetsModal } from './SheetsModal';
import { AddMovementSheet } from './AddMovementSheet';
import { HistoryTab } from './HistoryTab';
import { HomeTab } from './HomeTab';
import GoalsCard from './GoalsCard';
import { cleanGoals, savingCategories, type Goals } from './goals';
import { useGoals } from './useGoals';
import { downloadCsv, downloadExcel } from './exportFiles';
import { useExchangeRates } from './useExchangeRates';
import { savedTotals, signedUsd, usdOf, type Withdrawal } from './savings';
import UpcomingPaymentsCard from './UpcomingPaymentsCard';
import { AnalysisTab, loadFinancialAnalysis } from './AnalysisTab';
import { ConfirmDialog, DeleteSelectedModal, ToastStack, useNotices } from './notices';
import { waitForWrite } from './offline';
import { BackupReminder } from './BackupReminder';
import type { QuickItem, QuickType } from './quickEntry';
import { cleanLimits, type BudgetLimits } from './budgets';
import { cleanDismissed } from './recurringSuggestions';
import { CutoffDialog } from './CutoffDialog';
import { WelcomeDialog, WELCOME_SEEN_KEY } from './WelcomeDialog';
import { JoinGroupDialog } from './JoinGroupDialog';
import { RestoreBackupDialog } from './RestoreBackupDialog';
import { parseJoinParam } from './sharedGroups';
import { NATURAL_CUTOFF, cleanCutoff, previousSelection, type Cutoff } from './cycles';
import { AppHeader, type AppTab } from './AppHeader';
import { TransactionRow } from './TransactionRow';
import WithdrawSavingsDialog from './WithdrawSavingsDialog';
import { categoryOptions, matchesCategory, type CategoryFilter } from './historyFilter';
import { LoginScreen } from './LoginScreen';
import { MobileNav } from './MobileNav';
import { boxCategories, filterMovements, periodTotals, spendingCategories } from './moneySummary';
import { useBackup } from './useBackup';
import { usePeriod } from './usePeriod';
import { useRecurringRules } from './useRecurringRules';
import { inRange, monthlySeries, previousPeriod, seriesEndMonth, sumTotals } from './analysisStats';
import { automaticDuplicateIds, dayFromIsoDate, installmentTag, monthFromIsoDate } from './recurring';

import { PeriodFilter } from './PeriodFilter';
import { DEFAULT_CATEGORIES, sortCategories, topCategories, type Transaction, type TransactionType } from './categories';

const ShareSummaryDialog = lazy(() => import('./ShareSummaryDialog'));
// Parts of the app that are only needed in one tab: downloaded when first used (and ahead of time when idle).
const loadGroupsCard = () => import('./GroupsCard');
const loadRecurringRules = () => import('./RecurringRulesCard').then((m) => ({ default: m.RecurringRulesCard }));
const loadSuggestedFixed = () => import('./SuggestedFixedCard');
const GroupsCard = lazyRetry(loadGroupsCard);
const RecurringRulesCard = lazyRetry(loadRecurringRules);
const SuggestedFixedCard = lazyRetry(loadSuggestedFixed);

// Mercado Pago linking was removed: delete the access token older versions kept on this device.
try { localStorage.removeItem('mp_access_token'); } catch { /* storage unavailable */ }

const TABS_WITH_PERIOD: AppTab[] = ['home', 'history', 'analysis'];

const compactNumber = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 });


enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}


const GOOGLE_LOGIN_FLAG = 'finanzas.googleLogin';

function googleLoginErrorText(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: string }).code) : '';
  const message = error instanceof Error ? error.message : String(error);
  if (code === 'auth/unauthorized-domain') {
    return `Firebase no autoriza este sitio (${window.location.hostname}). En Firebase → Autenticación → Settings → Authorized domains agregá exactamente ese dominio.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Chrome bloqueó la ventana de Google. Permití ventanas emergentes para este sitio y volvé a tocar Continuar con Google.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Inicio de sesión cancelado. Si viste una pantalla en blanco, volvé a tocar Continuar con Google.';
  }
  if (code === 'auth/network-request-failed') {
    return 'No se pudo conectar con Google. Revisá la red y volvé a intentar.';
  }
  if (message.toLowerCase().includes('requested action is invalid')) {
    return 'Cerrá Control de Finanzas.app y abrí localhost:3001 en una pestaña de Chrome.';
  }
  return `No se pudo iniciar sesión: ${message.slice(0, 120)}`;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const { toasts, showToast, dismissToast, confirmDialog, askConfirm, closeConfirm } = useNotices();

  const handleFirestoreError = useCallback((error: unknown, operationType: OperationType, path: string | null) => {
    const message = error instanceof Error ? error.message : String(error);
    const errInfo = {
      error: message,
      operationType,
      path,
      authInfo: {
        userId: auth.currentUser?.uid,
        email: auth.currentUser?.email,
      }
    };
    console.error('Firestore Error:', JSON.stringify(errInfo));
    
    let userMessage = 'Error al conectar con la base de datos de Firebase.';
    if (message.includes('permission-denied') || message.includes('Missing or insufficient permissions') || message.includes('insufficient permissions')) {
      userMessage = 'Error de permisos: No estás autorizado para realizar esta acción o tu sesión ha expirado.';
    } else if (message.includes('not-found')) {
      userMessage = 'El registro solicitado no fue encontrado.';
    } else if (message.includes('quota') || message.includes('resource-exhausted')) {
      userMessage = 'Se ha superado la cuota de consultas gratuitas de Firebase de hoy.';
    } else if (message.includes('offline') || message.includes('failed-precondition')) {
      userMessage = 'Error de conexión: Por favor, verifica tu conexión a internet.';
    } else {
      userMessage = `Error de base de datos: ${message.slice(0, 80)}`;
    }
    
    showToast(userMessage, 'error');
  }, [showToast]);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [customCategories, setCustomCategories] = useState<Record<TransactionType, string[]>>({
    expense: [], income: [], refund: [], saving: []
  });

  // Form State
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES['expense'][0]);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(localIsoDate());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringMode, setRecurringMode] = useState<'forever' | 'installments'>('forever');
  const [installmentCount, setInstallmentCount] = useState('6');
  const [showEndedRules, setShowEndedRules] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const txLoadedRef = useRef(false);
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
  const [selectedTransactionIds, setSelectedTransactionIds] = useState<string[]>([]);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showExportDropdown, setShowExportDropdown] = useState(false);

  // Google Sheets state
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [budgetLimits, setBudgetLimits] = useState<BudgetLimits>({});
  const [cutoff, setCutoff] = useState<Cutoff>(NATURAL_CUTOFF);
  const [showCutoffDialog, setShowCutoffDialog] = useState(false);
  const [txReady, setTxReady] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showRestore, setShowRestore] = useState(false);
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
  const [dismissedSuggestions, setDismissedSuggestions] = useState<string[]>([]);
  const [showMonthSummary, setShowMonthSummary] = useState(false);
  // Tailwind's lg breakpoint: the budgets card sits in the side column there and in the main column on phones.
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const {
    sheetConfig,
    setSheetConfig,
    isSyncingSheets,
    isSavingConfig,
    isImportingSheets,
    importProgress,
    sheetsSyncError,
    setSheetsSyncError,
    showSheetsModal,
    setShowSheetsModal,
    customSheetsUrlOrId,
    setCustomSheetsUrlOrId,
    customTabName,
    setCustomTabName,
    handleDisconnectSheets,
    saveSheetsConfigOnly,
    importFromGoogleSheets,
    syncToGoogleSheets,
  } = useGoogleSheets({ user, transactions, getFilteredTransactions: () => filteredTransactions, googleAccessToken, setGoogleAccessToken, showToast, askConfirm });

  // Savings Adjustment State
  const [isEditingSavings, setIsEditingSavings] = useState(false);
  const [savingsInput, setSavingsInput] = useState('');
  const [showWithdraw, setShowWithdraw] = useState(false);

  // Income Adjustment State
  const [isEditingIncome, setIsEditingIncome] = useState(false);
  const [incomeInput, setIncomeInput] = useState('');

  // Expense Adjustment State
  const [isEditingExpense, setIsEditingExpense] = useState(false);
  const [expenseInput, setExpenseInput] = useState('');

  // Expanded Box State
  const [expandedBox, setExpandedBox] = useState<TransactionType | 'balance' | null>(null);

  // Currency Conversion State
  const [currency, setCurrency] = useState<'ARS' | 'USD'>('ARS');
  const [usdInput, setUsdInput] = useState(''); // al editar un ahorro: cuántos dólares eran
  const { rates, rateType, setRateType, customRate, setCustomRate, exchangeRate, isFetchingRate } = useExchangeRates();

  // Download the other tabs in the background once the app is idle, so they also
  // open without internet (the service worker keeps what was downloaded).
  useEffect(() => {
    const warmUp = () => {
      [() => import('./AnalysisCharts'), loadRecurringRules, loadSuggestedFixed, loadGroupsCard, loadFinancialAnalysis, () => import('./ShareSummaryDialog')]
        .forEach((load) => { load().catch(() => {}); });
    };
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (idle) idle(warmUp); else setTimeout(warmUp, 3000);
  }, []);

  const {
    timeFilter, handleTimeFilter, startDate, setStartDate, endDate, setEndDate,
    pinnedPeriod, isPinned, pinPeriod, unpinPeriod, restorePinnedPeriod,
    rangeInvalid, activePeriodLabel, cycleEnd, cycleSpan, cycleControls,
  } = usePeriod(cutoff, () => setShowCutoffDialog(true));
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(null);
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

  // Test connection on boot
  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    }
    testConnection();
  }, []);

  const [accessUrls, setAccessUrls] = useState<string[]>([]);
  const runningLocally = typeof window !== 'undefined' && (
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  );

  // Auth Listener
  useEffect(() => {
    if (runningLocally) {
      enableLocalMode();
      setUser(LOCAL_USER as unknown as User);
      setIsAuthReady(true);
      // Hasta que termina de leer lo guardado, no se sabe si la cuenta está vacía.
      hydrateFromServer().finally(() => setTxReady(true));
      fetch('/api/info')
        .then((res) => (res.ok ? res.json() : null))
        .then((info) => {
          if (info?.urls) setAccessUrls(info.urls.filter((url: string) => !url.includes('localhost')));
        })
        .catch(() => {});
      return;
    }

    getRedirectResult(auth, browserPopupRedirectResolver)
      .then((result) => {
        const pending = sessionStorage.getItem(GOOGLE_LOGIN_FLAG);
        sessionStorage.removeItem(GOOGLE_LOGIN_FLAG);
        if (!result) {
          if (pending) {
            setLoginError('Google no terminó el inicio de sesión. Volvé a intentar desde Safari.');
          }
          return;
        }
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) setGoogleAccessToken(credential.accessToken);
      })
      .catch((error) => {
        sessionStorage.removeItem(GOOGLE_LOGIN_FLAG);
        console.error('Google redirect login failed', error);
        const text = googleLoginErrorText(error);
        setLoginError(text);
        showToast(text, 'error');
      });

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, [runningLocally, showToast]);

  // Bienvenida: solo a quien entra por primera vez (sin movimientos) y una sola vez por dispositivo.
  // En modo local (desarrollo) solo se muestra con ?bienvenida en la dirección.
  useEffect(() => {
    if (!user || !txReady || transactions.length > 0 || pendingJoin) return;
    if (localStorage.getItem(WELCOME_SEEN_KEY)) return;
    if (isLocalUser(user) && !new URLSearchParams(window.location.search).has('bienvenida')) return;
    setShowWelcome(true);
  }, [user, txReady, transactions.length, pendingJoin]);

  const finishJoin = () => {
    localStorage.removeItem('finanzas.pendingJoin');
    setPendingJoin(null);
  };

  const closeWelcome = () => {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
    setShowWelcome(false);
  };

  const goals = useGoals(user, isAuthReady);
  // Corte de mes guardado en la cuenta. Solo actualiza si cambió, para no mover el período elegido.
  const applyLoadedCutoff = (next: Cutoff) => {
    setCutoff((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  };

  // Data Fetching
  useEffect(() => {
    if (!isAuthReady || !user) {
      setTransactions([]);
      setCustomCategories({ expense: [], income: [], refund: [], saving: [] });
      setBudgetLimits({});
      setTxReady(false);
      setCutoff(NATURAL_CUTOFF);
      setDismissedSuggestions([]);
      return;
    }

    if (isLocalUser(user)) {
      const applyLocal = () => {
        const local = readLocal();
        const txs = Object.values(local.transactions).map((row) => ({ id: String(row.id), ...row })) as Transaction[];
        txs.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setTransactions(txs);
        setCustomCategories(local.customCategories);
        setBudgetLimits(cleanLimits(local.budgets?.limits));
        applyLoadedCutoff(cleanCutoff(local.period?.cutoff));
        setDismissedSuggestions(cleanDismissed(local.suggestions?.dismissedRecurring));
        if (local.sheets) {
          setSheetConfig({
            id: String(local.sheets.id || ''),
            url: String(local.sheets.url || ''),
            lastSynced: (local.sheets.lastSynced as string | null) || null,
            customTabName: String(local.sheets.customTabName || 'Control de Finanzas'),
          });
        } else {
          setSheetConfig(null);
        }
      };
      applyLocal();
      return subscribeLocal(applyLocal);
    }

    const txPath = `users/${user.uid}/transactions`;
    const q = query(collection(db, txPath));
    txLoadedRef.current = false;
    
    const unsubscribeTx = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      setHasPendingWrites(snapshot.metadata.hasPendingWrites);
      // Solo cuando el servidor respondió: la copia del dispositivo puede estar vacía en un equipo nuevo.
      if (!snapshot.metadata.fromCache) setTxReady(true);
      if (snapshot.docChanges({ includeMetadataChanges: false }).length === 0 && txLoadedRef.current) return;
      txLoadedRef.current = true;
      const txs: Transaction[] = [];
      snapshot.forEach((doc) => {
        txs.push({ id: doc.id, ...doc.data({ serverTimestamps: 'estimate' }) } as Transaction);
      });
      
      // Sort in-memory to prevent requiring composite indexes in Firestore
      txs.sort((a, b) => {
        const dateA = a.date || '';
        const dateB = b.date || '';
        if (dateA !== dateB) {
          return dateB.localeCompare(dateA); // Newest date first
        }
        
        const getMs = (val: any): number => {
          if (!val) return 0;
          if (typeof val.toMillis === 'function') return val.toMillis();
          if (val.seconds !== undefined) return val.seconds * 1000 + (val.nanoseconds ? val.nanoseconds / 1000000 : 0);
          if (val instanceof Date) return val.getTime();
          const parsed = new Date(val);
          return isNaN(parsed.getTime()) ? 0 : parsed.getTime();
        };

        return getMs(b.createdAt) - getMs(a.createdAt); // Newest created first
      });

      setTransactions(txs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, txPath);
    });

    const catPath = `users/${user.uid}/customCategories/categories`;
    const unsubscribeCat = onSnapshot(doc(db, catPath), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setCustomCategories({
          expense: data.expense || [],
          income: data.income || [],
          refund: data.refund || [],
          saving: data.saving || []
        });
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, catPath);
    });

    const sheetPath = `users/${user.uid}/settings/googlesheets`;
    const unsubscribeSheet = onSnapshot(doc(db, sheetPath), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setSheetConfig({
          id: data.id || '',
          url: data.url || '',
          lastSynced: data.lastSynced || null,
          customTabName: data.customTabName || 'Control de Finanzas'
        });
      } else {
        setSheetConfig(null);
      }
    }, (error) => {
      console.error("Error reading sheets config:", error);
    });

    const budgetsPath = `users/${user.uid}/settings/budgets`;
    const unsubscribeBudgets = onSnapshot(doc(db, budgetsPath), (docSnap) => {
      setBudgetLimits(docSnap.exists() ? cleanLimits(docSnap.data().limits) : {});
    }, (error) => {
      console.error('Error reading budgets:', error);
    });

    const periodPath = `users/${user.uid}/settings/period`;
    const unsubscribePeriod = onSnapshot(doc(db, periodPath), (docSnap) => {
      applyLoadedCutoff(docSnap.exists() ? cleanCutoff(docSnap.data().cutoff) : NATURAL_CUTOFF);
    }, (error) => {
      console.error('Error reading period setting:', error);
    });

    const suggestionsPath = `users/${user.uid}/settings/suggestions`;
    const unsubscribeSuggestions = onSnapshot(doc(db, suggestionsPath), (docSnap) => {
      setDismissedSuggestions(docSnap.exists() ? cleanDismissed(docSnap.data().dismissedRecurring) : []);
    }, (error) => {
      console.error('Error reading suggestions:', error);
    });

    return () => {
      unsubscribeTx();
      unsubscribeCat();
      unsubscribeSheet();
      unsubscribeBudgets();
      unsubscribePeriod();
      unsubscribeSuggestions();
    };
  }, [user, isAuthReady]);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // Al elegir otro tipo en el formulario se vuelve a la primera categoría de ese tipo.
  // No va en un efecto: abrir un movimiento para editarlo también cambia el tipo y le pisaba la categoría.
  const changeType = (next: TransactionType) => {
    if (next === type) return;
    setType(next);
    setIsCustomCategory(false);
    setCustomCategoryName('');
    setCategory(DEFAULT_CATEGORIES[next][0]);
  };

  const handleLogin = async () => {
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      sessionStorage.setItem(GOOGLE_LOGIN_FLAG, '1');
      const ua = navigator.userAgent;
      const isChromeIOS = /CriOS/.test(ua);
      const isMobile = /Android|iPhone|iPad|iPod/.test(ua);
      // Chrome on iPhone rewrites a full-page hop to accounts.google.com and
      // Google answers 400. A new tab (popup) keeps the OAuth URL intact.
      // Safari still uses redirect: a popup there gets blocked.
      if (isMobile && !isChromeIOS) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      sessionStorage.removeItem(GOOGLE_LOGIN_FLAG);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setGoogleAccessToken(credential.accessToken);
      }
    } catch (error) {
      sessionStorage.removeItem(GOOGLE_LOGIN_FLAG);
      console.error("Error logging in", error);
      const text = googleLoginErrorText(error);
      setLoginError(text);
      showToast(text, 'error');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLocalMode = () => {
    enableLocalMode();
    setLoginError(null);
    setUser(LOCAL_USER as unknown as User);
  };

  const persistSet = async (path: string, data: Record<string, unknown>, mode: 'set' | 'update' = 'set') => {
    if (isLocalUser(user)) {
      writeLocal(path, data, mode);
      return;
    }
    try {
      const write = mode === 'update' ? updateDoc(doc(db, path), data) : setDoc(doc(db, path), data);
      await waitForWrite(write, (error) => handleFirestoreError(error, OperationType.WRITE, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
      throw error;
    }
  };

  const persistDelete = async (path: string) => {
    if (isLocalUser(user)) {
      deleteLocal(path);
      return;
    }
    await waitForWrite(deleteDoc(doc(db, path)), (error) => handleFirestoreError(error, OperationType.DELETE, path));
  };

  const {
    recurringRules, confirmEndRuleId, setConfirmEndRuleId, endRecurringRule, updateRecurringRule,
    fixedSuggestions, nextMonthLabel, dismissSuggestion, addSuggestionAsFixed,
  } = useRecurringRules({ user, isAuthReady, isOnline, activeTab, transactions, dismissedSuggestions, persistSet, persistDelete, showToast });

  const removedAutomaticIds = useRef(new Set<string>());
  useEffect(() => {
    if (!user || !isAuthReady) return;
    const extra = automaticDuplicateIds(transactions).filter((id) => !removedAutomaticIds.current.has(id));
    if (extra.length === 0) return;
    extra.forEach((id) => removedAutomaticIds.current.add(id));
    Promise.all(extra.map((id) => persistDelete(`users/${user.uid}/transactions/${id}`)))
      .then(() => {
        showToast(
          extra.length === 1
            ? 'Saqué un gasto automático repetido.'
            : `Saqué ${extra.length} gastos automáticos repetidos.`,
          'info'
        );
      })
      .catch((error) => {
        extra.forEach((id) => removedAutomaticIds.current.delete(id));
        console.error('Error removing duplicate automatic expenses', error);
      });
  }, [user, isAuthReady, transactions, showToast]);

  const handleLogout = async () => {
    try {
      if (!isLocalUser(user)) {
        await signOut(auth);
      }
      enableLocalMode();
      setUser(LOCAL_USER as unknown as User);
      setGoogleAccessToken(null);
    } catch (error) {
      console.error("Error logging out", error);
    }
  };

  const handleEdit = (t: Transaction) => {
    setEditingId(t.id);
    setType(t.type);
    // Un retiro o ajuste está guardado en negativo: se edita sin el signo y al guardar vuelve a restar.
    setAmount(Math.abs(t.amount).toString());
    setCurrency('ARS'); // lo guardado siempre está en pesos
    setUsdInput(usdOf(t) === null ? '' : Math.abs(usdOf(t)!).toString());
    setDescription(t.description);
    setDate(t.date);
    
    const isDefault = DEFAULT_CATEGORIES[t.type].includes(t.category);
    const isExistingCustom = customCategories[t.type]?.includes(t.category);
    if (!isDefault && !isExistingCustom) {
      setIsCustomCategory(true);
      setCustomCategoryName(t.category);
    } else {
      setIsCustomCategory(false);
      setCustomCategoryName('');
      setCategory(t.category);
    }

    setIsAddOpen(true);
  };

  const closeAddSheet = () => {
    setIsAddOpen(false);
    if (editingId) {
      setEditingId(null);
      setAmount('');
      setDescription('');
    }
  };

  const openAddSheet = () => {
    if (editingId) {
      setEditingId(null);
      setAmount('');
      setDescription('');
    }
    setIsAddOpen(true);
  };

  const goToTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!isAddOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAddSheet();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  });

  const parsedInstallments = (() => {
    const value = Number(installmentCount);
    return Number.isInteger(value) && value >= 2 && value <= 120 ? value : null;
  })();

  const recurringCategoryOptions = (ruleType: string) => {
    const key = ruleType as TransactionType;
    return sortCategories([...(DEFAULT_CATEGORIES[key] || []), ...(customCategories[key] || [])]);
  };

  const saveGoals = async (next: Goals): Promise<boolean> => {
    if (!user) return false;
    try {
      await persistSet(`users/${user.uid}/settings/goals`, { ...cleanGoals(next), updatedAt: serverTimestamp() });
      showToast(
        !next.enabled ? 'Metas desactivadas. Si las volvés a activar, siguen ahí.' : goals.enabled ? 'Metas guardadas.' : 'Metas activadas: las tenés más abajo, en Inicio.',
        'success',
      );
      return true;
    } catch (error) {
      console.error('Goals save error', error);
      showToast('No se pudieron guardar las metas. Intentá de nuevo.', 'error');
      return false;
    }
  };

  // Only writes the one budgets document; movements are just read to show progress.
  const saveBudgets = async (limits: BudgetLimits): Promise<boolean> => {
    if (!user) return false;
    try {
      await persistSet(`users/${user.uid}/settings/budgets`, { limits: cleanLimits(limits), updatedAt: serverTimestamp() });
      showToast('Presupuestos guardados.', 'success');
      return true;
    } catch (error) {
      console.error('Budgets save error', error);
      showToast('No se pudieron guardar los presupuestos. Intentá de nuevo.', 'error');
      return false;
    }
  };

  const saveQuickItems = async (items: QuickItem[], quickDate: string): Promise<boolean> => {
    if (!user) return false;
    try {
      await Promise.all(
        items.map((item) =>
          persistSet(`users/${user.uid}/transactions/${crypto.randomUUID()}`, {
            userId: user.uid,
            type: item.type,
            amount: item.amount,
            category: item.category,
            description: item.description.trim() || item.category,
            date: quickDate,
            createdAt: serverTimestamp()
          })
        )
      );
      showToast(items.length === 1 ? '¡Listo! Cargué 1 movimiento.' : `¡Listo! Cargué ${items.length} movimientos.`);
      return true;
    } catch (error) {
      console.error('Error saving quick entries', error);
      showToast('No se pudo cargar. Probá de nuevo.', 'error');
      return false;
    }
  };

  const quickCategoriesFor = (quickType: QuickType) => recurringCategoryOptions(quickType);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !amount || isNaN(Number(amount)) || Number(amount) <= 0) return;

    const finalCategory = isCustomCategory ? customCategoryName.trim() : category;
    if (!finalCategory) return;

    let finalAmount = Number(amount);
    if (currency === 'USD') {
      if (!(exchangeRate > 0)) {
        showToast('Falta la cotización del dólar. Elegí «Propio» y poné el tipo de cambio.', 'error');
        return;
      }
      finalAmount = finalAmount * exchangeRate;
    }

    let finalType = type;
    if (finalType === 'expense' && finalCategory.toLowerCase().includes('ahorro')) {
      finalType = 'saving';
    }

    const original = editingId ? transactions.find((t) => t.id === editingId) : undefined;
    if (original && original.amount < 0 && original.type === finalType) finalAmount = -finalAmount;

    // Un ahorro en dólares guarda además cuántos fueron.
    const dollars = finalType === 'saving' ? signedUsd(Number(currency === 'USD' ? amount : editingId ? usdInput : ''), finalAmount) : null;

    // Al editar sin cambiar la categoría no hay nada nuevo para sumar a tus categorías.
    const sameCategory = !!original && original.type === finalType && original.category === finalCategory;
    if (isCustomCategory && !sameCategory) {
      const exists = DEFAULT_CATEGORIES[finalType].includes(finalCategory) || customCategories[finalType].includes(finalCategory);
      if (!exists) {
        const newCats = {
          ...customCategories,
          [finalType]: [...customCategories[finalType], finalCategory]
        };
        const catPath = `users/${user.uid}/customCategories/categories`;
        try {
          await persistSet(catPath, {
            userId: user.uid,
            ...newCats
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, catPath);
        }
      }
    }

    try {
      if (editingId) {
        const txPath = `users/${user.uid}/transactions/${editingId}`;
        await persistSet(txPath, {
          type: finalType,
          amount: finalAmount,
          category: finalCategory,
          description: description || 'Sin descripción',
          date,
          ...(dollars !== null || original?.usd != null ? { usd: dollars } : {})
        }, 'update');
        setEditingId(null);
        showToast('¡Transacción actualizada con éxito!', 'success');
      } else {
        const txId = crypto.randomUUID();
        const txPath = `users/${user.uid}/transactions/${txId}`;
        const baseDescription = description || 'Sin descripción';
        const totalInstallments = isRecurring && recurringMode === 'installments' ? parsedInstallments : null;
        if (isRecurring && recurringMode === 'installments' && !totalInstallments) {
          showToast('Poné una cantidad de cuotas entre 2 y 120.', 'error');
          return;
        }
        await persistSet(txPath, {
          userId: user.uid,
          type: finalType,
          amount: finalAmount,
          category: finalCategory,
          description: totalInstallments ? `${baseDescription} · ${installmentTag(1, totalInstallments)}` : baseDescription,
          date,
          ...(dollars !== null ? { usd: dollars } : {}),
          createdAt: serverTimestamp()
        });

        if (isRecurring) {
          const recurringPath = `users/${user.uid}/recurringTransactions/${txId}`;
          await persistSet(recurringPath, {
            userId: user.uid,
            type: finalType,
            amount: finalAmount,
            category: finalCategory,
            description: baseDescription,
            dayOfMonth: dayFromIsoDate(date),
            lastProcessedMonth: monthFromIsoDate(date),
            active: true,
            ...(totalInstallments ? { totalCount: totalInstallments, generatedCount: 1 } : {}),
            createdAt: serverTimestamp()
          });
        }
        showToast(
          totalInstallments
            ? `¡Listo! Cuota 1 de ${totalInstallments} cargada. Las siguientes se agregan solas cada mes.`
            : '¡Transacción agregada con éxito!',
          'success'
        );
      }
      
      setAmount('');
      setDescription('');
      setCurrency('ARS');
      setRateType('blue');
      setCustomRate('');
      setIsRecurring(false);
      setRecurringMode('forever');
      setInstallmentCount('6');
      setIsAddOpen(false);
      if (isCustomCategory) {
        setCategory(finalCategory);
        setIsCustomCategory(false);
        setCustomCategoryName('');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/transactions`);
    }
  };

  // Puts back movements that were just deleted, exactly as they were (same id, same data).
  const restoreTransactions = async (removed: Transaction[]) => {
    if (!user) return;
    try {
      await Promise.all(
        removed.map(({ id, ...data }) =>
          persistSet(`users/${user.uid}/transactions/${id}`, data as Record<string, unknown>)
        )
      );
      showToast(removed.length === 1 ? 'Listo, volvió el movimiento.' : `Listo, volvieron ${removed.length} movimientos.`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/transactions`);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    const txPath = `users/${user.uid}/transactions/${id}`;
    const removed = transactions.find((t) => t.id === id);
    try {
      await persistDelete(txPath);
      if (removed) {
        showToast('Movimiento eliminado.', 'info', { label: 'Deshacer', onClick: () => { void restoreTransactions([removed]); } });
      } else {
        showToast('Movimiento eliminado.', 'info');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, txPath);
    }
  };

  const handleDeleteSelected = () => {
    if (!user || selectedTransactionIds.length === 0) return;
    setShowDeleteConfirmModal(true);
  };

  const executeDeleteSelected = async () => {
    if (!user || selectedTransactionIds.length === 0) return;
    
    const removed = transactions.filter((t) => selectedTransactionIds.includes(t.id));
    try {
      await Promise.all(
        selectedTransactionIds.map(id =>
          persistDelete(`users/${user.uid}/transactions/${id}`)
        )
      );
      setSelectedTransactionIds([]);
      setShowDeleteConfirmModal(false);
      showToast('Transacciones seleccionadas eliminadas.', 'info', removed.length > 0 ? { label: 'Deshacer', onClick: () => { void restoreTransactions(removed); } } : undefined);
    } catch (error) {
      console.error("Error deleting multiple transactions:", error);
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/transactions`);
    }
  };

  const toggleTransactionSelection = (id: string) => {
    setSelectedTransactionIds(prev => 
      prev.includes(id) ? prev.filter(tId => tId !== id) : [...prev, id]
    );
  };

  const toggleAllTransactionsSelection = () => {
    if (selectedTransactionIds.length === historyTransactions.length) {
      setSelectedTransactionIds([]);
    } else {
      setSelectedTransactionIds(historyTransactions.map(t => t.id));
    }
  };

  // Ajustar un total: se anota la diferencia como un movimiento más.
  const adjustTotal = async (type: 'saving' | 'income' | 'expense', input: string, total: number, name: string, close: () => void) => {
    if (!user || isNaN(Number(input))) return;
    const diff = Number(input) - total;
    if (diff === 0) {
      close();
      return;
    }
    try {
      await persistSet(`users/${user.uid}/transactions/${crypto.randomUUID()}`, {
        userId: user.uid,
        type,
        amount: diff,
        category: 'Ajuste',
        description: `Ajuste manual de ${name}`,
        date: localIsoDate(),
        createdAt: serverTimestamp()
      });
      close();
      showToast(`¡${name[0].toUpperCase()}${name.slice(1)} ajustados con éxito!`, 'success');
    } catch (error) {
      console.error(`Error adjusting ${type}:`, error);
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/transactions`);
    }
  };
  const handleSavingsAdjustment = () => adjustTotal('saving', savingsInput, totalSaving, 'ahorros', () => setIsEditingSavings(false));
  const handleIncomeAdjustment = () => adjustTotal('income', incomeInput, totalIncome, 'ingresos', () => setIsEditingIncome(false));
  const handleExpenseAdjustment = () => adjustTotal('expense', expenseInput, totalExpense, 'gastos', () => setIsEditingExpense(false));

  const withdrawSavings = async (movement: Withdrawal & { date: string; category: string }) => {
    if (!user) return;
    try {
      await persistSet(`users/${user.uid}/transactions/${crypto.randomUUID()}`, {
        userId: user.uid,
        type: 'saving',
        ...movement,
        createdAt: serverTimestamp()
      });
      setShowWithdraw(false);
      showToast(`Retiro anotado: ${formatCurrency(-movement.amount)}.`, 'success');
    } catch (error) {
      console.error("Error withdrawing savings:", error);
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/transactions`);
    }
  };

  // Calculations
  const timeFilteredTransactions = useMemo(() => {
    return transactions.filter(t => transactionInPeriod(t.date, timeFilter, startDate, endDate));
  }, [transactions, timeFilter, startDate, endDate]);

  const filteredTransactions = useMemo(() => {
    return filterMovements(timeFilteredTransactions, expandedBox, searchTerm);
  }, [timeFilteredTransactions, expandedBox, searchTerm]);

  // Historial also narrows by category (from its picker or from a bar in Análisis).
  const historyTransactions = useMemo(
    () => (categoryFilter ? filteredTransactions.filter((t) => matchesCategory(t, categoryFilter)) : filteredTransactions),
    [filteredTransactions, categoryFilter],
  );
  const historyCategories = useMemo(() => categoryOptions(filteredTransactions), [filteredTransactions]);

  // When the list changes, drop the selection: "Eliminar (n)" must never delete rows you can no longer see.
  useEffect(() => {
    setSelectedTransactionIds([]);
  }, [expandedBox, searchTerm, categoryFilter, timeFilter, startDate, endDate]);

  const { totalIncome, totalExpense, totalRefund, totalSaving, balance } = useMemo(() => {
    // If searching, we use filteredTransactions to show the sum of results
    // Otherwise we use timeFilteredTransactions for the period totals
    const source = searchTerm ? filteredTransactions : timeFilteredTransactions;

    return periodTotals(source);
  }, [timeFilteredTransactions, filteredTransactions, searchTerm]);

  // Todo lo ahorrado menos lo retirado, sin importar el período elegido.
  const accumulatedSaving = useMemo(() => savedTotals(transactions), [transactions]);

  const boxBreakdown = useMemo(() => {
    return boxCategories(filteredTransactions, expandedBox);
  }, [filteredTransactions, expandedBox]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      minimumFractionDigits: 2,
    }).format(value);
  };

  const formatDisplayValue = (value: number, categoryName?: string) => {
    // Sin los dólares anotados se estima con la cotización de hoy; si están anotados, se muestran los pesos guardados.
    if ((categoryName === 'Dólares' || categoryName === 'Dolares') && exchangeRate > 0 && !accumulatedSaving.hasUsd) {
      return `USD ${(value / exchangeRate).toFixed(2)}`;
    }
    return formatCurrency(value);
  };

  const exportToCSV = () => downloadCsv(filteredTransactions);

  const { reminder, snoozeReminder, exportBackup, loadRestoreCurrent, restoreBackup } = useBackup({
    user, transactions, recurringRules, customCategories, budgetLimits, goals, cutoff, dismissedSuggestions,
    persistSet, persistDelete, showToast,
  });

  const exportToExcel = async () => {
    // Excel library is only downloaded when someone exports.
    let XLSX: typeof import('xlsx');
    try {
      XLSX = await import('xlsx');
    } catch {
      showToast('No se pudo preparar el archivo de Excel. Revisá tu conexión e intentá de nuevo.', 'error');
      return;
    }
    downloadExcel(XLSX, filteredTransactions);
  };

  // Chart Data
  const topExpenseCategories = useMemo(() => topCategories(timeFilteredTransactions, 'expense', 5), [timeFilteredTransactions]);

  const chartPieData = useMemo(() => {
    if (!expandedBox || expandedBox === 'balance') {
      return spendingCategories(filteredTransactions);
    }
    
    // If a box is expanded, show its categories
    return boxBreakdown || [];
  }, [expandedBox, filteredTransactions, boxBreakdown]);

  // Análisis: totals of the period, the same stretch just before it, and the last 6 months.
  // The search box applies here too, so the numbers match the list.
  const analysisData = useMemo(() => {
    if (activeTab !== 'analysis') return null;
    const search = searchTerm.toLowerCase();
    const matches = (t: Transaction) =>
      !search || t.category.toLowerCase().includes(search) || t.description.toLowerCase().includes(search);
    const searched = search ? transactions.filter(matches) : transactions;
    const prevRange = timeFilter === 'cycle' ? previousSelection(cycleEnd, cycleSpan, cutoff) : previousPeriod(timeFilter, startDate, endDate);
    return {
      current: sumTotals(search ? timeFilteredTransactions.filter(matches) : timeFilteredTransactions),
      previous: prevRange ? sumTotals(searched.filter((t) => inRange(t.date, prevRange.start, prevRange.end))) : null,
      compareLabel: prevRange?.label ?? (timeFilter === 'all' ? 'Todo el historial' : 'Sin período para comparar'),
      months: monthlySeries(searched, seriesEndMonth(timeFilter, endDate), 6),
    };
  }, [activeTab, searchTerm, transactions, timeFilteredTransactions, timeFilter, startDate, endDate, cycleEnd, cycleSpan, cutoff]);
  const saveCutoff = async (next: Cutoff): Promise<boolean> => {
    if (!user) return false;
    try {
      await persistSet(`users/${user.uid}/settings/period`, { cutoff: next, updatedAt: serverTimestamp() });
      setCutoff(next);
      showToast('Corte de mes guardado.', 'success');
      return true;
    } catch (error) {
      console.error('Period setting save error', error);
      showToast('No se pudo guardar el corte de mes. Intentá de nuevo.', 'error');
      return false;
    }
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900 dark:border-zinc-100"></div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={handleLogin} isLoggingIn={isLoggingIn} loginError={loginError} invited={!!pendingJoin} />;
  }

  const renderTransactionRow = (t: Transaction, selectable: boolean) => (
    <React.Fragment key={t.id}><TransactionRow t={t} selectable={selectable} selectedTransactionIds={selectedTransactionIds} toggleTransactionSelection={toggleTransactionSelection} handleEdit={handleEdit} handleDelete={handleDelete} formatCurrency={formatCurrency} /></React.Fragment>
  );

  return (
    <div className="min-h-screen bg-[#f4f5f7] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans transition-colors duration-200">
      {/* Header */}
      <AppHeader
        user={user} accessUrls={accessUrls} activeTab={activeTab} goToTab={goToTab}
        isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode}
        timeFilter={timeFilter} setTimeFilter={handleTimeFilter} cycle={cycleControls}
        startDate={startDate} setStartDate={setStartDate} endDate={endDate} setEndDate={setEndDate}
        rangeInvalid={rangeInvalid} isPinned={isPinned} pinnedPeriod={pinnedPeriod}
        pinPeriod={pinPeriod} unpinPeriod={unpinPeriod} restorePinnedPeriod={restorePinnedPeriod}
        openAddSheet={openAddSheet} showExportDropdown={showExportDropdown} setShowExportDropdown={setShowExportDropdown}
        exportToCSV={exportToCSV} exportToExcel={exportToExcel} exportBackup={exportBackup} openRestore={() => setShowRestore(true)} openWelcome={() => setShowWelcome(true)}
        sheetConfig={sheetConfig} isSyncingSheets={isSyncingSheets} syncToGoogleSheets={syncToGoogleSheets}
        setShowSheetsModal={setShowSheetsModal} handleLogin={handleLogin} handleLogout={handleLogout}
        isOnline={isOnline} showSyncing={showSyncing}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-32 lg:pb-12 space-y-6">
        {sheetsSyncError && (
          <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl p-4 flex items-center justify-between gap-3 text-sm text-red-700 dark:text-red-400 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex items-center gap-2">
              <span className="font-semibold">Error al sincronizar con Sheets:</span>
              <span>{sheetsSyncError}</span>
            </div>
            <button 
              onClick={() => setSheetsSyncError(null)}
              className="text-red-500 hover:text-red-700 dark:hover:text-red-300 transition-colors p-1 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg animate-in fade-in"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {TABS_WITH_PERIOD.includes(activeTab) && (
          <div className="md:hidden">
            <PeriodFilter
              stacked
              cycle={cycleControls}
              timeFilter={timeFilter}
              onTimeFilter={handleTimeFilter}
              startDate={startDate}
              endDate={endDate}
              onStartDate={setStartDate}
              onEndDate={setEndDate}
              rangeInvalid={rangeInvalid}
              isPinned={isPinned}
              hasSavedPin={!!pinnedPeriod}
              savedPinLabel={pinnedPeriod ? formatPeriodLabel('custom', pinnedPeriod.start, pinnedPeriod.end) : ''}
              onPin={pinPeriod}
              onUnpin={unpinPeriod}
              onRestore={restorePinnedPeriod}
            />
          </div>
        )}

        {activeTab === 'home' && reminder && (
          <BackupReminder days={reminder.days} onBackup={exportBackup} onSnooze={snoozeReminder} />
        )}

        {activeTab === 'home' && (
          <HomeTab
            transactions={transactions}
            filteredTransactions={filteredTransactions}
            timeFilteredTransactions={timeFilteredTransactions}
            searchTerm={searchTerm}
            balance={balance}
            totalSaving={totalSaving}
            accumulatedSaving={accumulatedSaving}
            usdRate={rates.blue}
            goalsCard={goals.enabled ? <GoalsCard goals={goals} transactions={transactions} onSave={saveGoals} /> : null}
            activateGoals={() => void saveGoals({ ...goals, enabled: true })}
            showAccumulated={timeFilter !== 'all' || !!searchTerm}
            totalIncome={totalIncome}
            totalExpense={totalExpense}
            totalRefund={totalRefund}
            activePeriodLabel={activePeriodLabel}
            formatCurrency={formatCurrency}
            formatDisplayValue={formatDisplayValue}
            expandedBox={expandedBox}
            setExpandedBox={setExpandedBox}
            boxBreakdown={boxBreakdown}
            exchangeRate={exchangeRate}
            rateType={rateType}
            onWithdraw={() => setShowWithdraw(true)}
            isEditingSavings={isEditingSavings}
            setIsEditingSavings={setIsEditingSavings}
            savingsInput={savingsInput}
            setSavingsInput={setSavingsInput}
            handleSavingsAdjustment={handleSavingsAdjustment}
            isEditingIncome={isEditingIncome}
            setIsEditingIncome={setIsEditingIncome}
            incomeInput={incomeInput}
            setIncomeInput={setIncomeInput}
            handleIncomeAdjustment={handleIncomeAdjustment}
            isEditingExpense={isEditingExpense}
            setIsEditingExpense={setIsEditingExpense}
            expenseInput={expenseInput}
            setExpenseInput={setExpenseInput}
            handleExpenseAdjustment={handleExpenseAdjustment}
            quickCategoriesFor={quickCategoriesFor}
            saveQuickItems={saveQuickItems}
            isDesktop={isDesktop}
            budgetLimits={budgetLimits}
            expenseCategories={recurringCategoryOptions('expense')}
            cutoff={cutoff}
            saveBudgets={saveBudgets}
            goToTab={goToTab}
            renderTransactionRow={renderTransactionRow}
            recurringRules={recurringRules}
            topExpenseCategories={topExpenseCategories}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            historyTransactions={historyTransactions}
            historyCategories={historyCategories}
            activePeriodLabel={activePeriodLabel}
            expandedBox={expandedBox}
            setExpandedBox={setExpandedBox}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            selectedTransactionIds={selectedTransactionIds}
            toggleAllTransactionsSelection={toggleAllTransactionsSelection}
            handleDeleteSelected={handleDeleteSelected}
            renderTransactionRow={renderTransactionRow}
          />
        )}

        {activeTab === 'fixed' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <LazySection quiet>
              <SuggestedFixedCard
                suggestions={fixedSuggestions}
                nextMonthLabel={nextMonthLabel}
                formatCurrency={formatCurrency}
                onAdd={addSuggestionAsFixed}
                onDismiss={dismissSuggestion}
              />
            </LazySection>
            <UpcomingPaymentsCard rules={recurringRules} formatCurrency={formatCurrency} />

            <LazySection>
              <RecurringRulesCard
                rules={recurringRules}
                confirmEndRuleId={confirmEndRuleId}
                onAskEnd={setConfirmEndRuleId}
                onEnd={endRecurringRule}
                showEnded={showEndedRules}
                onToggleEnded={() => setShowEndedRules((current) => !current)}
                formatCurrency={formatCurrency}
                categoryOptions={recurringCategoryOptions}
                onSave={updateRecurringRule}
              />
            </LazySection>

          </div>
        )}

        {activeTab === 'groups' && (
          <div className="max-w-2xl mx-auto">
            <LazySection>
              <GroupsCard
                user={user}
                ready={isAuthReady}
                persistSet={persistSet}
                persistDelete={persistDelete}
                formatCurrency={formatCurrency}
                expenseCategories={recurringCategoryOptions('expense')}
                showToast={showToast}
              />
            </LazySection>
          </div>
        )}

        {activeTab === 'analysis' && (
          <AnalysisTab
            analysisData={analysisData}
            chartPieData={chartPieData}
            filteredTransactions={filteredTransactions}
            balance={balance}
            expandedBox={expandedBox}
            activePeriodLabel={activePeriodLabel}
            isDarkMode={isDarkMode}
            compactNumber={compactNumber}
            formatCurrency={formatCurrency}
            formatDisplayValue={formatDisplayValue}
            setCategoryFilter={setCategoryFilter}
            goToTab={goToTab}
            openMonthSummary={() => setShowMonthSummary(true)}
          />
        )}
      </main>

      <MobileNav activeTab={activeTab} goToTab={goToTab} openAddSheet={openAddSheet} />

      {showMonthSummary && (
        <Suspense fallback={null}>
          <ShareSummaryDialog
            transactions={transactions}
            limits={budgetLimits}
            cutoff={cutoff}
            onClose={() => setShowMonthSummary(false)}
            showToast={showToast}
          />
        </Suspense>
      )}

      {showWithdraw && (
        <WithdrawSavingsDialog
          accumulated={accumulatedSaving}
          categories={goals.enabled ? savingCategories(transactions) : []}
          rates={rates}
          formatCurrency={formatCurrency}
          onConfirm={withdrawSavings}
          onClose={() => setShowWithdraw(false)}
        />
      )}

      {isAddOpen && (
        <AddMovementSheet
          type={type} setType={changeType}
          amount={amount} setAmount={setAmount}
          category={category} setCategory={setCategory}
          isCustomCategory={isCustomCategory} setIsCustomCategory={setIsCustomCategory}
          customCategoryName={customCategoryName} setCustomCategoryName={setCustomCategoryName}
          customCategories={customCategories}
          description={description} setDescription={setDescription}
          date={date} setDate={setDate}
          currency={currency} setCurrency={setCurrency}
          rateType={rateType} setRateType={setRateType}
          customRate={customRate} setCustomRate={setCustomRate}
          exchangeRate={exchangeRate} isFetchingRate={isFetchingRate}
          usdInput={usdInput} setUsdInput={setUsdInput}
          isRecurring={isRecurring} setIsRecurring={setIsRecurring}
          recurringMode={recurringMode} setRecurringMode={setRecurringMode}
          installmentCount={installmentCount} setInstallmentCount={setInstallmentCount}
          parsedInstallments={parsedInstallments}
          editingId={editingId}
          subtracts={transactions.some((t) => t.id === editingId && t.amount < 0 && t.type === type)}
          formatCurrency={formatCurrency}
          handleSubmit={handleSubmit}
          closeAddSheet={closeAddSheet}
        />
      )}
      
      {pendingJoin && (
        <JoinGroupDialog
          user={user}
          groupId={pendingJoin}
          onDismiss={finishJoin}
          onDone={(result) => {
            finishJoin();
            goToTab('groups');
            showToast(result === 'already' ? 'Ya sos parte de ese grupo.' : '¡Listo! Te sumaste al grupo.', 'success');
          }}
        />
      )}

      {showRestore && user && (
        <RestoreBackupDialog uid={user.uid} loadCurrent={loadRestoreCurrent} onApply={restoreBackup} onClose={() => setShowRestore(false)} />
      )}

      {showWelcome && !pendingJoin && <WelcomeDialog onClose={closeWelcome} />}

      {showCutoffDialog && (
        <CutoffDialog cutoff={cutoff} onSave={saveCutoff} onClose={() => setShowCutoffDialog(false)} />
      )}

      {showSheetsModal && (
        <SheetsModal
          sheetConfig={sheetConfig}
          customSheetsUrlOrId={customSheetsUrlOrId}
          setCustomSheetsUrlOrId={setCustomSheetsUrlOrId}
          customTabName={customTabName}
          setCustomTabName={setCustomTabName}
          importProgress={importProgress}
          isImportingSheets={isImportingSheets}
          isSyncingSheets={isSyncingSheets}
          isSavingConfig={isSavingConfig}
          importFromGoogleSheets={importFromGoogleSheets}
          handleDisconnectSheets={handleDisconnectSheets}
          saveSheetsConfigOnly={saveSheetsConfigOnly}
          syncToGoogleSheets={syncToGoogleSheets}
          filteredCount={filteredTransactions.length}
          askConfirm={askConfirm}
          onClose={() => setShowSheetsModal(false)}
        />
      )}

      {showDeleteConfirmModal && (
        <DeleteSelectedModal
          count={selectedTransactionIds.length}
          onCancel={() => setShowDeleteConfirmModal(false)}
          onConfirm={executeDeleteSelected}
        />
      )}

      {confirmDialog && <ConfirmDialog dialog={confirmDialog} closeConfirm={closeConfirm} />}

      <ToastStack toasts={toasts} dismiss={dismissToast} />

    </div>
  );
}
