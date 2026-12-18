import React, { Suspense, lazy, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  Plus, ArrowDownCircle, ArrowUpCircle, RefreshCcw, Trash2, Wallet,
  Calendar, Tag, AlignLeft, X, Download, PiggyBank, BarChart3,
  PieChart as PieChartIcon,   Filter, LogOut, Moon, Sun,
  Edit2, CreditCard, RefreshCw, Handshake, DollarSign, ChevronDown, Search, FileSpreadsheet, ExternalLink, Settings, Pin, WifiOff, House, ReceiptText, Repeat, Users, ChevronRight, Share2, type LucideIcon
} from 'lucide-react';
import { auth, db, googleProvider } from './firebase';
import { signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged, User, GoogleAuthProvider, browserPopupRedirectResolver } from 'firebase/auth';
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, getDocFromServer, runTransaction } from 'firebase/firestore';
import { LOCAL_USER, isLocalUser, enableLocalMode, subscribeLocal, readLocal, writeLocal, deleteLocal, hydrateFromServer } from './localStore';
import { formatPeriodLabel, isRangeInvalid, parsePinnedPeriod, PINNED_PERIOD_KEY, transactionInPeriod, type PinnedPeriod, type TimeFilter } from './periodFilter';
import { formatTransactionDate, localIsoDate } from './dates';
import { LazySection, lazyRetry } from './LazySection';
import { waitForWrite } from './offline';
import { backupFileName, buildBackup, downloadBackup } from './backup';
import { loadGroupsForBackup } from './backupLoad';
import QuickAddCard from './QuickAddCard';
import type { QuickItem, QuickType } from './quickEntry';
import UpcomingPaymentsCard from './UpcomingPaymentsCard';
import TopCategoriesCard from './TopCategoriesCard';
import BudgetsCard from './BudgetsCard';
import { cleanLimits, type BudgetLimits } from './budgets';
import { cleanDismissed, recurringSuggestions, type RecurringSuggestion } from './recurringSuggestions';
import { MovementAvatar } from './MovementAvatar';
import { categoryOptions, matchesCategory, type CategoryFilter } from './historyFilter';
import { LoginScreen } from './LoginScreen';
import { AnalysisSummary } from './AnalysisSummary';
import { inRange, monthlySeries, previousPeriod, seriesEndMonth, sumTotals } from './analysisStats';
import { automaticDescription, automaticDuplicateIds, calendarMonth, chargeDate, dayFromIsoDate, dueMonths, formatDayShort, formatMonthShort, hasInstallments, installmentTag, isRuleActive, lastInstallmentMonth, MAX_INSTALLMENTS, ruleGroupKey, monthFromIsoDate, nextChargeDate, recurringChargeId, ruleEditUpdate, type RecurringRule, type RuleEdit } from './recurring';

import { PeriodFilter } from './PeriodFilter';
import { DEFAULT_CATEGORIES, getGroupedCategory, sortCategories, topCategories, type Transaction, type TransactionType } from './categories';

const MonthlyEvolutionChart = lazy(() => import('./AnalysisCharts').then((m) => ({ default: m.MonthlyEvolutionChart })));
const ShareSummaryDialog = lazy(() => import('./ShareSummaryDialog'));
// Parts of the app that are only needed in one tab: downloaded when first used (and ahead of time when idle).
const loadGroupsCard = () => import('./GroupsCard');
const loadRecurringRules = () => import('./RecurringRulesCard').then((m) => ({ default: m.RecurringRulesCard }));
const loadSuggestedFixed = () => import('./SuggestedFixedCard');
const loadFinancialAnalysis = () => import('./FinancialAnalysis').then((m) => ({ default: m.FinancialAnalysis }));
const GroupsCard = lazyRetry(loadGroupsCard);
const RecurringRulesCard = lazyRetry(loadRecurringRules);
const SuggestedFixedCard = lazyRetry(loadSuggestedFixed);
const FinancialAnalysis = lazyRetry(loadFinancialAnalysis);
const DistributionBarChart = lazy(() => import('./AnalysisCharts').then((m) => ({ default: m.DistributionBarChart })));

const ChartFallback = () => (
  <div className="h-full w-full flex items-center justify-center text-sm text-zinc-400 dark:text-zinc-500">Cargando gráfico…</div>
);

// Mercado Pago linking was removed: delete the access token older versions kept on this device.
try { localStorage.removeItem('mp_access_token'); } catch { /* storage unavailable */ }

const recurringInFlight = new Set<string>();

type AppTab = 'home' | 'history' | 'fixed' | 'groups' | 'analysis';

const APP_TABS: { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Inicio', icon: House },
  { id: 'history', label: 'Historial', icon: ReceiptText },
  { id: 'fixed', label: 'Fijos', icon: Repeat },
  { id: 'groups', label: 'Grupos', icon: Users },
  { id: 'analysis', label: 'Análisis', icon: PieChartIcon },
];

// Phone bottom bar: two sections on each side of the "+"; Grupos moves to the header there.
const MOBILE_TABS = APP_TABS.filter(({ id }) => id !== 'groups');

const HISTORY_TYPE_CHIPS: { value: TransactionType | null; label: string }[] = [
  { value: null, label: 'Todos' },
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Ingresos' },
  { value: 'saving', label: 'Ahorros' },
  { value: 'refund', label: 'Reembolsos' },
];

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

  type ToastAction = { label: string; onClick: () => void };
  const [toasts, setToasts] = useState<Array<{ id: string; type: 'success' | 'error' | 'info'; message: string; action?: ToastAction }>>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success', action?: ToastAction) => {
    const id = crypto.randomUUID();
    setToasts(prev => [...prev, { id, type, message, action }]);
    // Longer messages and ones with an action button stay a bit more on screen.
    const duration = Math.min(10000, 4000 + message.length * 35) + (action ? 3000 : 0);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  }, []);

  // In-app question window, instead of the grey one the browser draws.
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; message: string; confirmLabel: string; resolve: (ok: boolean) => void } | null>(null);
  const askConfirm = useCallback(
    (opts: { title: string; message: string; confirmLabel?: string }) =>
      new Promise<boolean>((resolve) => {
        setConfirmDialog({ title: opts.title, message: opts.message, confirmLabel: opts.confirmLabel ?? 'Continuar', resolve });
      }),
    []
  );
  const closeConfirm = (ok: boolean) => {
    confirmDialog?.resolve(ok);
    setConfirmDialog(null);
  };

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
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [confirmEndRuleId, setConfirmEndRuleId] = useState<string | null>(null);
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
  const [sheetConfig, setSheetConfig] = useState<{ id: string; url: string; lastSynced: string | null; customTabName?: string } | null>(null);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isImportingSheets, setIsImportingSheets] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [sheetsSyncError, setSheetsSyncError] = useState<string | null>(null);
  const [showSheetsModal, setShowSheetsModal] = useState(false);
  const [customSheetsUrlOrId, setCustomSheetsUrlOrId] = useState('');
  const [customTabName, setCustomTabName] = useState('Control de Finanzas');

  // Savings Adjustment State
  const [isEditingSavings, setIsEditingSavings] = useState(false);
  const [savingsInput, setSavingsInput] = useState('');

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
  const [rates, setRates] = useState<{ blue: number, mep: number }>({ blue: 0, mep: 0 });
  const [rateType, setRateType] = useState<'blue' | 'mep' | 'custom'>('blue');
  const [customRate, setCustomRate] = useState<string>('');
  const [isFetchingRate, setIsFetchingRate] = useState(false);

  const exchangeRate = useMemo(() => {
    if (rateType === 'custom') return Number(customRate) || 0;
    return rates[rateType] || 0;
  }, [rateType, customRate, rates]);

  useEffect(() => {
    const fetchRates = async () => {
      setIsFetchingRate(true);
      try {
        const [blueRes, mepRes] = await Promise.all([
          fetch('https://dolarapi.com/v1/dolares/blue'),
          fetch('https://dolarapi.com/v1/dolares/bolsa')
        ]);
        
        const newRates = { ...rates };
        
        if (blueRes.ok) {
          const data = await blueRes.json();
          newRates.blue = data.venta;
        }
        
        if (mepRes.ok) {
          const data = await mepRes.json();
          newRates.mep = data.venta;
        }
        
        setRates(newRates);
      } catch (error) {
        console.error("Error fetching exchange rates:", error);
      } finally {
        setIsFetchingRate(false);
      }
    };
    fetchRates();
  }, []);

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

  const [pinnedPeriod, setPinnedPeriod] = useState<PinnedPeriod | null>(() => {
    if (typeof window === 'undefined') return null;
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY));
  });
  const [timeFilter, setTimeFilter] = useState<TimeFilter>(() => {
    if (typeof window === 'undefined') return 'all';
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY)) ? 'custom' : 'all';
  });
  const [startDate, setStartDate] = useState(() => {
    if (typeof window === 'undefined') return '';
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY))?.start ?? '';
  });
  const [endDate, setEndDate] = useState(() => {
    if (typeof window === 'undefined') return '';
    return parsePinnedPeriod(localStorage.getItem(PINNED_PERIOD_KEY))?.end ?? '';
  });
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
      hydrateFromServer();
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

  // Data Fetching
  useEffect(() => {
    if (!isAuthReady || !user) {
      setTransactions([]);
      setCustomCategories({ expense: [], income: [], refund: [], saving: [] });
      setBudgetLimits({});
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

  // Recurring Transactions Processor
  useEffect(() => {
    if (!isAuthReady || !user) {
      setRecurringRules([]);
      return;
    }

    const recurringPath = `users/${user.uid}/recurringTransactions`;

    const chargesFor = (rule: RecurringRule, months: string[]) => {
      const startNumber = (rule.generatedCount ?? 1) + 1;
      return months.map((month, index) => ({
        id: recurringChargeId(rule.id, month),
        data: {
          userId: user.uid,
          type: rule.type,
          amount: rule.amount,
          category: rule.category,
          description: automaticDescription(
            rule.description,
            hasInstallments(rule) ? { number: startNumber + index, total: rule.totalCount as number } : undefined
          ),
          date: chargeDate(month, Number(rule.dayOfMonth)),
          recurringId: rule.id,
          createdAt: serverTimestamp()
        }
      }));
    };

    const ruleUpdate = (rule: RecurringRule, months: string[]): Record<string, unknown> => {
      const update: Record<string, unknown> = { lastProcessedMonth: months[months.length - 1] };
      if (hasInstallments(rule)) {
        const generated = (rule.generatedCount ?? 1) + months.length;
        update.generatedCount = generated;
        if (generated >= (rule.totalCount as number)) {
          update.active = false;
          update.endedAt = new Date().toISOString();
        }
      }
      return update;
    };

    if (isLocalUser(user)) {
      const readRules = () =>
        Object.values(readLocal().recurring).map((row) => ({ ...row, id: String(row.id) })) as RecurringRule[];
      // writeLocal notifies subscribers synchronously, so guard against re-entering.
      let processing = false;
      const runLocal = () => {
        if (processing) return;
        processing = true;
        try {
          const now = new Date();
          for (const rule of readRules()) {
            const months = dueMonths(rule, now);
            if (months.length === 0) continue;
            writeLocal(`${recurringPath}/${rule.id}`, ruleUpdate(rule, months), 'update');
            for (const charge of chargesFor(rule, months)) {
              writeLocal(`users/${user.uid}/transactions/${charge.id}`, charge.data);
            }
          }
        } finally {
          processing = false;
        }
        setRecurringRules(readRules());
      };
      runLocal();
      return subscribeLocal(runLocal);
    }

    const q = query(collection(db, recurringPath));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const rules = snapshot.docs.map((docSnap) => ({ ...docSnap.data(), id: docSnap.id }) as RecurringRule);
      setRecurringRules(rules);

      // Transactions need the server; the effect re-runs when the connection is back.
      if (!navigator.onLine) return;
      rules.forEach((rule) => {
        if (dueMonths(rule, new Date()).length === 0) return;

        const flightKey = `${user.uid}:${rule.id}`;
        if (recurringInFlight.has(flightKey)) return;
        recurringInFlight.add(flightKey);

        const recurringRef = doc(db, recurringPath, rule.id);

        runTransaction(db, async (transaction) => {
          const fresh = await transaction.get(recurringRef);
          if (!fresh.exists()) return;
          const freshRule = { ...fresh.data(), id: rule.id } as RecurringRule;
          const months = dueMonths(freshRule, new Date());
          if (months.length === 0) return;
          for (const charge of chargesFor(freshRule, months)) {
            transaction.set(doc(db, `users/${user.uid}/transactions/${charge.id}`), charge.data);
          }
          transaction.update(recurringRef, ruleUpdate(freshRule, months));
        }).catch((error) => {
          console.error("Error processing recurring transaction", error);
        }).finally(() => {
          recurringInFlight.delete(flightKey);
        });
      });
    }, (error) => {
      console.error("Error fetching recurring transactions", error);
    });

    return () => unsubscribe();
  }, [user, isAuthReady, isOnline]);

  // Update category when type changes
  useEffect(() => {
    setIsCustomCategory(false);
    setCustomCategoryName('');
    setCategory(DEFAULT_CATEGORIES[type][0]);
  }, [type]);

  // Sync Sheets configuration inputs when sheetConfig changes
  useEffect(() => {
    if (sheetConfig) {
      setCustomSheetsUrlOrId(sheetConfig.url || sheetConfig.id || '');
      setCustomTabName(sheetConfig.customTabName || 'Control de Finanzas');
    } else {
      setCustomSheetsUrlOrId('');
      setCustomTabName('Control de Finanzas');
    }
  }, [sheetConfig]);

  const extractSpreadsheetId = (urlOrId: string): string => {
    const clean = urlOrId.trim();
    if (clean.includes('docs.google.com/spreadsheets')) {
      const match = clean.match(/\/d\/([a-zA-Z0-9-_]+)/);
      return match ? match[1] : clean;
    }
    return clean;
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
    setAmount(t.amount.toString());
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

  const endRecurringRule = async (rule: RecurringRule) => {
    if (!user) return;
    try {
      await persistSet(
        `users/${user.uid}/recurringTransactions/${rule.id}`,
        { active: false, endedAt: new Date().toISOString() },
        'update'
      );
      setConfirmEndRuleId(null);
      showToast(`«${rule.description}» ya no se va a cargar más. Lo que ya se cargó queda.`, 'info');
    } catch (error) {
      console.error('Error ending recurring rule', error);
      showToast('No se pudo finalizar. Probá de nuevo.', 'error');
    }
  };

  const updateRecurringRule = async (rule: RecurringRule, edit: RuleEdit): Promise<string | null> => {
    if (!user) return 'No hay sesión activa.';
    const result = ruleEditUpdate(rule, edit, new Date());
    if ('error' in result) return result.error;
    try {
      await persistSet(`users/${user.uid}/recurringTransactions/${rule.id}`, result.update, 'update');
      showToast(
        result.update.active === false
          ? `«${result.update.description}» se terminó: ya tiene todas sus cuotas cargadas.`
          : `«${result.update.description}» actualizado. Se aplica desde la próxima carga.`
      );
      return null;
    } catch (error) {
      console.error('Error updating recurring rule', error);
      return 'No se pudo guardar. Probá de nuevo.';
    }
  };

  const recurringCategoryOptions = (ruleType: string) => {
    const key = ruleType as TransactionType;
    return sortCategories([...(DEFAULT_CATEGORIES[key] || []), ...(customCategories[key] || [])]);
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

  const fixedSuggestions = useMemo(
    () => (activeTab === 'fixed' ? recurringSuggestions(transactions, recurringRules, dismissedSuggestions) : []),
    [activeTab, transactions, recurringRules, dismissedSuggestions],
  );
  const nextMonthLabel = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString('es-AR', { month: 'long' });
  }, []);

  // Only writes the one suggestions document (the list of "No es fijo").
  const saveDismissed = async (keys: string[]) => {
    if (!user) return;
    await persistSet(`users/${user.uid}/settings/suggestions`, { dismissedRecurring: keys, updatedAt: serverTimestamp() });
  };

  const dismissSuggestion = async (suggestion: RecurringSuggestion) => {
    const previous = dismissedSuggestions;
    try {
      await saveDismissed(cleanDismissed([...previous, suggestion.key]));
      showToast(`Listo, no vamos a sugerir «${suggestion.description}» de nuevo.`, 'info', {
        label: 'Deshacer',
        onClick: () => { void saveDismissed(previous).catch(() => showToast('No se pudo deshacer. Intentá de nuevo.', 'error')); },
      });
    } catch (error) {
      console.error('Dismiss suggestion error', error);
      showToast('No se pudo guardar. Intentá de nuevo.', 'error');
    }
  };

  // Creates a Fijo exactly like ticking "Se repite"; the first automatic charge is next month.
  const addSuggestionAsFixed = async (suggestion: RecurringSuggestion) => {
    if (!user) return;
    const ruleId = crypto.randomUUID();
    const rulePath = `users/${user.uid}/recurringTransactions/${ruleId}`;
    try {
      await persistSet(rulePath, {
        userId: user.uid,
        type: 'expense',
        amount: suggestion.amount,
        category: suggestion.category,
        description: suggestion.description,
        dayOfMonth: suggestion.dayOfMonth,
        lastProcessedMonth: calendarMonth(new Date()),
        active: true,
        createdAt: serverTimestamp(),
      });
      showToast(`«${suggestion.description}» quedó en Fijos. Se carga solo desde ${nextMonthLabel}.`, 'success', {
        label: 'Deshacer',
        onClick: () => { void persistDelete(rulePath).catch(() => showToast('No se pudo deshacer. Intentá de nuevo.', 'error')); },
      });
    } catch (error) {
      console.error('Add suggestion error', error);
      showToast('No se pudo agregar a Fijos. Intentá de nuevo.', 'error');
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
    if (currency === 'USD' && exchangeRate > 0) {
      finalAmount = finalAmount * exchangeRate;
    }

    let finalType = type;
    if (finalType === 'expense' && finalCategory.toLowerCase().includes('ahorro')) {
      finalType = 'saving';
    }

    if (isCustomCategory) {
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
          date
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

  const handleSavingsAdjustment = async () => {
    if (!user || isNaN(Number(savingsInput))) return;
    
    const newTotal = Number(savingsInput);
    const diff = newTotal - totalSaving;
    
    if (diff === 0) {
      setIsEditingSavings(false);
      return;
    }

    try {
      const txId = crypto.randomUUID();
      const txPath = `users/${user.uid}/transactions/${txId}`;
      await persistSet(txPath, {
        userId: user.uid,
        type: 'saving',
        amount: diff,
        category: 'Ajuste',
        description: 'Ajuste manual de ahorros',
        date: localIsoDate(),
        createdAt: serverTimestamp()
      });
      setIsEditingSavings(false);
      showToast('¡Ahorros ajustados con éxito!', 'success');
    } catch (error) {
      console.error("Error adjusting savings:", error);
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/transactions`);
    }
  };

  const handleIncomeAdjustment = async () => {
    if (!user || isNaN(Number(incomeInput))) return;
    
    const newTotal = Number(incomeInput);
    const diff = newTotal - totalIncome;
    
    if (diff === 0) {
      setIsEditingIncome(false);
      return;
    }

    try {
      const txId = crypto.randomUUID();
      const txPath = `users/${user.uid}/transactions/${txId}`;
      await persistSet(txPath, {
        userId: user.uid,
        type: 'income',
        amount: diff,
        category: 'Ajuste',
        description: 'Ajuste manual de ingresos',
        date: localIsoDate(),
        createdAt: serverTimestamp()
      });
      setIsEditingIncome(false);
      showToast('¡Ingresos ajustados con éxito!', 'success');
    } catch (error) {
      console.error("Error adjusting income:", error);
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/transactions`);
    }
  };

  const handleExpenseAdjustment = async () => {
    if (!user || isNaN(Number(expenseInput))) return;
    
    const newTotal = Number(expenseInput);
    const diff = newTotal - totalExpense;
    
    if (diff === 0) {
      setIsEditingExpense(false);
      return;
    }

    try {
      const txId = crypto.randomUUID();
      const txPath = `users/${user.uid}/transactions/${txId}`;
      await persistSet(txPath, {
        userId: user.uid,
        type: 'expense',
        amount: diff,
        category: 'Ajuste',
        description: 'Ajuste manual de gastos',
        date: localIsoDate(),
        createdAt: serverTimestamp()
      });
      setIsEditingExpense(false);
      showToast('¡Gastos ajustados con éxito!', 'success');
    } catch (error) {
      console.error("Error adjusting expense:", error);
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/transactions`);
    }
  };

  // Calculations
  const timeFilteredTransactions = useMemo(() => {
    return transactions.filter(t => transactionInPeriod(t.date, timeFilter, startDate, endDate));
  }, [transactions, timeFilter, startDate, endDate]);

  const filteredTransactions = useMemo(() => {
    let result = timeFilteredTransactions;
    
    if (expandedBox && expandedBox !== 'balance') {
      result = result.filter(t => t.type === expandedBox);
    }
    
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(t => 
        t.category.toLowerCase().includes(lowerSearch) || 
        t.description.toLowerCase().includes(lowerSearch)
      );
    }
    
    return result;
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

    return source.reduce(
      (acc, curr) => {
        if (curr.type === 'income') {
          acc.totalIncome += curr.amount;
          acc.balance += curr.amount;
        } else if (curr.type === 'expense') {
          acc.totalExpense += curr.amount;
          acc.balance -= curr.amount;
        } else if (curr.type === 'refund') {
          acc.totalRefund += curr.amount;
          acc.balance += curr.amount;
          acc.totalExpense -= curr.amount;
        } else if (curr.type === 'saving') {
          acc.totalSaving += curr.amount;
          acc.balance -= curr.amount;
        }
        return acc;
      },
      { totalIncome: 0, totalExpense: 0, totalRefund: 0, totalSaving: 0, balance: 0 }
    );
  }, [timeFilteredTransactions, filteredTransactions, searchTerm]);

  const boxBreakdown = useMemo(() => {
    if (!expandedBox || expandedBox === 'balance') return null;
    
    let relevantTx = filteredTransactions.filter(t => t.type === expandedBox);
    
    // If we are looking at expenses, we should also include refunds as negative expenses
    // to match the net totalExpense calculation
    if (expandedBox === 'expense') {
      const refunds = filteredTransactions.filter(t => t.type === 'refund');
      relevantTx = [...relevantTx, ...refunds.map(r => ({ ...r, amount: -r.amount }))];
    }

    const grouped = relevantTx.reduce((acc, curr) => {
      const categoryName = getGroupedCategory(curr.category, curr.type, curr.description);
      acc[categoryName] = (acc[categoryName] || 0) + curr.amount;
      return acc;
    }, {} as Record<string, number>);
    
    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value: value as number }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTransactions, expandedBox]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      minimumFractionDigits: 2,
    }).format(value);
  };

  const formatDisplayValue = (value: number, categoryName?: string) => {
    if ((categoryName === 'Dólares' || categoryName === 'Dolares') && exchangeRate > 0) {
      return `USD ${(value / exchangeRate).toFixed(2)}`;
    }
    return formatCurrency(value);
  };

  const exportToCSV = () => {
    const headers = ['ID', 'Tipo', 'Monto', 'Categoría', 'Descripción', 'Fecha'];
    
    // Sort transactions by date, category, and amount
    const sortedTransactions = [...filteredTransactions].sort((a, b) => {
      // Date ascending
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      // Category ascending
      if (a.category !== b.category) return a.category.localeCompare(b.category);
      // Amount descending
      return b.amount - a.amount;
    });

    const rows = sortedTransactions.map(t => [
      t.id,
      t.type === 'expense' ? 'Gasto' : t.type === 'income' ? 'Ingreso' : t.type === 'refund' ? 'Reembolso' : 'Ahorro',
      t.amount,
      t.category,
      `"${t.description.replace(/"/g, '""')}"`,
      t.date
    ]);
    const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'finanzas.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Full copy of everything (movements, fixed, groups, categories) as a file. Read-only.
  const exportBackup = async () => {
    if (!user) return;
    try {
      const { groups, groupExpenses } = await loadGroupsForBackup(user);
      const now = new Date();
      const backup = buildBackup(
        { transactions, recurring: recurringRules, customCategories, budgets: budgetLimits, dismissedSuggestions, groups, groupExpenses },
        now
      );
      downloadBackup(backup, backupFileName(now));
      showToast(`Copia descargada: ${backup.counts.transactions} movimientos, ${backup.counts.recurring} fijos y ${backup.counts.groups} grupos.`, 'success');
    } catch (error) {
      console.error('Backup error', error);
      showToast('No se pudo armar la copia de seguridad. Revisá tu conexión e intentá de nuevo.', 'error');
    }
  };

  const exportToExcel = async () => {
    // Excel library is only downloaded when someone exports.
    let XLSX: typeof import('xlsx');
    try {
      XLSX = await import('xlsx');
    } catch {
      showToast('No se pudo preparar el archivo de Excel. Revisá tu conexión e intentá de nuevo.', 'error');
      return;
    }
    // Sort transactions by date, category, and amount
    const sortedTransactions = [...filteredTransactions].sort((a, b) => {
      // Date ascending
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      // Category ascending
      if (a.category !== b.category) return a.category.localeCompare(b.category);
      // Amount descending
      return b.amount - a.amount;
    });

    const data = sortedTransactions.map(t => ({
      'Fecha': t.date,
      'Tipo': t.type === 'expense' ? 'Gasto' : t.type === 'income' ? 'Ingreso' : t.type === 'refund' ? 'Reembolso' : 'Ahorro',
      'Categoría': t.category,
      'Monto': t.amount,
      'Descripción': t.description,
      'ID': t.id
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Finanzas");

    // Trigger download
    XLSX.writeFile(workbook, "finanzas.xlsx");
  };

  const handleDisconnectSheets = async () => {
    if (!user) return;
    try {
      if (await askConfirm({
        title: 'Desvincular planilla',
        message: 'Los datos no se borrarán de Google Sheets, pero la aplicación ya no los sincronizará automáticamente aquí.',
        confirmLabel: 'Sí, desvincular',
      })) {
        await deleteDoc(doc(db, `users/${user.uid}/settings/googlesheets`));
        setSheetConfig(null);
        setCustomSheetsUrlOrId('');
        setCustomTabName('Control de Finanzas');
        showToast('Planilla desvinculada del sistema.', 'success');
      }
    } catch (err) {
      console.error(err);
      showToast('Error al desvincular la planilla.', 'error');
    }
  };

  const saveSheetsConfigOnly = async () => {
    if (!user) return;
    setIsSavingConfig(true);
    let token = googleAccessToken;

    try {
      let spreadsheetId = extractSpreadsheetId(customSheetsUrlOrId);
      let tabName = customTabName.trim() || 'Control de Finanzas';

      if (!spreadsheetId) {
        showToast('Por favor introduce un enlace o ID de planilla válido.', 'error');
        setIsSavingConfig(false);
        return;
      }

      if (!token) {
        const sheetsProvider = new GoogleAuthProvider();
        sheetsProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
        sheetsProvider.addScope('https://www.googleapis.com/auth/drive.file');

        const result = await signInWithPopup(auth, sheetsProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          token = credential.accessToken;
          setGoogleAccessToken(token);
        } else {
          throw new Error('No se pudo obtener el token de acceso de Google con permisos de Sheets.');
        }
      }

      // Verify spreadsheet access and get webViewLink
      const getMetaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}?fields=webViewLink`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      let webViewLink = `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
      if (getMetaRes.ok) {
        const metaData = await getMetaRes.json();
        if (metaData && metaData.webViewLink) {
          webViewLink = metaData.webViewLink;
        }
      } else {
        const errorData = await getMetaRes.json();
        throw new Error(errorData.error?.message || 'No se pudo acceder a la planilla. Asegúrate de que el enlace sea correcto y tengas permisos de acceso.');
      }

      // Save to Firestore
      const lastSyncedStr = sheetConfig?.lastSynced || null;
      await setDoc(doc(db, `users/${user.uid}/settings/googlesheets`), {
        id: spreadsheetId,
        url: webViewLink,
        lastSynced: lastSyncedStr,
        customTabName: tabName
      });

      showToast('¡Planilla vinculada con éxito! Ahora se sincronizará o recuperará usando esta planilla.', 'success');
      setShowSheetsModal(false);
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : 'Error al vincular la planilla.', 'error');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const importFromGoogleSheets = async () => {
    if (!user) return;
    setIsImportingSheets(true);
    setImportProgress('Verificando acceso a Google Sheets...');

    const formatTo10CharDate = (rawDate: string): string => {
      if (!rawDate) return localIsoDate();
      let clean = rawDate.trim();
      
      const yyyymmddRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (yyyymmddRegex.test(clean)) {
        return clean;
      }
      
      const parts = clean.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          const y = parts[0];
          const m = parts[1].padStart(2, '0');
          const d = parts[2].padStart(2, '0');
          return `${y}-${m}-${d}`;
        } else {
          let first = parts[0].padStart(2, '0');
          let second = parts[1].padStart(2, '0');
          let third = parts[2];
          if (third.length === 2) {
            third = '20' + third;
          }
          return `${third}-${second}-${first}`;
        }
      }
      
      try {
        const parsed = new Date(clean);
        if (!isNaN(parsed.getTime())) {
          return localIsoDate(parsed);
        }
      } catch (e) {
        console.error("Failed to parse date:", rawDate);
      }
      return localIsoDate();
    };

    let token = googleAccessToken;

    try {
      let spreadsheetId = customSheetsUrlOrId || sheetConfig?.id || '';
      let tabName = customTabName.trim() || 'Control de Finanzas';

      spreadsheetId = extractSpreadsheetId(spreadsheetId);
      if (!spreadsheetId) {
        throw new Error('Primero debes introducir el enlace o ID de tu planilla existente.');
      }

      if (!token) {
        const sheetsProvider = new GoogleAuthProvider();
        sheetsProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
        sheetsProvider.addScope('https://www.googleapis.com/auth/drive.file');

        const result = await signInWithPopup(auth, sheetsProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          token = credential.accessToken;
          setGoogleAccessToken(token);
        } else {
          throw new Error('No se pudo obtener el token de acceso de Google con permisos de Sheets.');
        }
      }

      setImportProgress('Obteniendo datos de la planilla...');
      const getRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(tabName)}!A1:Z10000`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!getRes.ok) {
        const errorData = await getRes.json();
        throw new Error(errorData.error?.message || `No se pudo obtener datos de la pestaña "${tabName}". Verifica que el nombre de la pestaña sea exacto.`);
      }

      const response = await getRes.json();
      const rows = response.values as any[][];

      if (!rows || rows.length <= 1) {
        throw new Error(`La pestaña "${tabName}" no contiene filas con datos para importar.`);
      }

      setImportProgress('Analizando registros...');

      // Find headers
      const headers = rows[0].map((h: any) => (h || '').toString().toLowerCase().trim());
      const dateIdx = headers.findIndex((h: string) => h.includes('fech') || h.includes('date'));
      const typeIdx = headers.findIndex((h: string) => h.includes('tip') || h.includes('type'));
      const catIdx = headers.findIndex((h: string) => h.includes('cat'));
      const amountIdx = headers.findIndex((h: string) => h.includes('mont') || h.includes('val') || h.includes('cant') || h.includes('amou'));
      const descIdx = headers.findIndex((h: string) => h.includes('desc') || h.includes('det'));
      const idIdx = headers.findIndex((h: string) => h === 'id' || h.includes('identif'));

      const dIdx = dateIdx !== -1 ? dateIdx : 0;
      const tIdx = typeIdx !== -1 ? typeIdx : 1;
      const cIdx = catIdx !== -1 ? catIdx : 2;
      const aIdx = amountIdx !== -1 ? amountIdx : 3;
      const dsIdx = descIdx !== -1 ? descIdx : 4;
      const iIdx = idIdx !== -1 ? idIdx : 5;

      let importedCount = 0;
      setImportProgress(`Guardando transacciones en la base de datos...`);

      // Let's import all rows
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0 || !row[dIdx]) continue;

        const rawDate = row[dIdx].toString().trim();
        const rawType = (row[tIdx] || 'gasto').toString().toLowerCase().trim();
        const category = (row[cIdx] || 'Otros').toString().trim();
        
        // Parse amount robustly
        let rawAmountStr = (row[aIdx] || '0').toString().trim();
        let cleanAmountStr = rawAmountStr.replace(/[^0-9,.-]/g, '');
        let amountVal = 0;
        if (cleanAmountStr.includes(',') && cleanAmountStr.includes('.')) {
          if (cleanAmountStr.indexOf('.') < cleanAmountStr.indexOf(',')) {
            amountVal = parseFloat(cleanAmountStr.replace(/\./g, '').replace(',', '.'));
          } else {
            amountVal = parseFloat(cleanAmountStr.replace(/,/g, ''));
          }
        } else if (cleanAmountStr.includes(',')) {
          amountVal = parseFloat(cleanAmountStr.replace(',', '.'));
        } else {
          amountVal = parseFloat(cleanAmountStr);
        }

        if (isNaN(amountVal)) amountVal = 0;

        const description = (row[dsIdx] || 'Importado de Sheets').toString().trim();
        let txId = (row[iIdx] || '').toString().trim();
        if (!txId) {
          txId = crypto.randomUUID();
        }

        // Map type
        let txType: TransactionType = 'expense';
        if (rawType.includes('ingres') || rawType.includes('inco')) {
          txType = 'income';
        } else if (rawType.includes('reembol') || rawType.includes('refu')) {
          txType = 'refund';
        } else if (rawType.includes('ahorr') || rawType.includes('savi') || rawType.includes('guar')) {
          txType = 'saving';
        }

        // Save to Firestore
        const txPath = `users/${user.uid}/transactions/${txId}`;
        await setDoc(doc(db, txPath), {
          userId: user.uid,
          type: txType,
          amount: amountVal,
          category: category,
          description: description,
          date: formatTo10CharDate(rawDate),
          createdAt: new Date()
        });

        importedCount++;
        if (importedCount % 15 === 0 || importedCount === rows.length - 1) {
          setImportProgress(`Importando transacciones: ${importedCount} guardadas...`);
        }
      }

      // Save sheets settings config too
      const lastSyncedStr = new Date().toLocaleString('es-AR');
      await setDoc(doc(db, `users/${user.uid}/settings/googlesheets`), {
        id: spreadsheetId,
        url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
        lastSynced: lastSyncedStr,
        customTabName: tabName
      });

      showToast(`¡Recuperación exitosa! Se importaron ${importedCount} transacciones de tu planilla directamente a la base de datos de Firebase.`, 'success');
      showToast(`¡Recuperación exitosa! Se importaron ${importedCount} transacciones de tu planilla directamente a Firebase Firestore.`, 'success');
      setShowSheetsModal(false);
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : 'Error al recuperar e importar registros.', 'error');
    } finally {
      setIsImportingSheets(false);
      setImportProgress(null);
    }
  };

  const syncToGoogleSheets = async (targetSpreadsheetId?: string, targetTabName?: string) => {
    if (!user) return;
    setIsSyncingSheets(true);
    setSheetsSyncError(null);

    let token = googleAccessToken;

    try {
      // If we don't have a token, we must request one with Google Sheets scopes (incremental consent)
      if (!token) {
        const sheetsProvider = new GoogleAuthProvider();
        sheetsProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
        sheetsProvider.addScope('https://www.googleapis.com/auth/drive.file');

        const result = await signInWithPopup(auth, sheetsProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          token = credential.accessToken;
          setGoogleAccessToken(token);
        } else {
          throw new Error('No se pudo obtener el token de acceso de Google con permisos de Sheets.');
        }
      }

      let spreadsheetId = targetSpreadsheetId || customSheetsUrlOrId || sheetConfig?.id || '';
      let webViewLink = sheetConfig?.url || '';
      let tabName = targetTabName || customTabName || sheetConfig?.customTabName || 'Control de Finanzas';

      // Clean inputs
      spreadsheetId = extractSpreadsheetId(spreadsheetId);
      tabName = tabName.trim() || 'Control de Finanzas';

      const headers = { 
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      };

      if (!spreadsheetId) {
        // Search or create a spreadsheet named 'Mis Finanzas Personales'
        const queryStr = encodeURIComponent("name = 'Mis Finanzas Personales' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
        const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${queryStr}&fields=files(id,name,webViewLink)`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (!searchRes.ok) {
          const errorData = await searchRes.json();
          throw new Error(errorData.error?.message || 'Error al buscar la planilla en tu Google Drive.');
        }

        const searchData = await searchRes.json();
        if (searchData.files && searchData.files.length > 0) {
          spreadsheetId = searchData.files[0].id;
          webViewLink = searchData.files[0].webViewLink;
        } else {
          const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
              properties: {
                title: 'Mis Finanzas Personales'
              }
            })
          });

          if (!createRes.ok) {
            const errorData = await createRes.json();
            throw new Error(errorData.error?.message || 'Error al crear la planilla de Google Sheets en Drive.');
          }

          const createData = await createRes.json();
          spreadsheetId = createData.spreadsheetId;
          webViewLink = createData.spreadsheetUrl;
        }
      } else {
        // Fetch spreadsheet metadata to get the actual webViewLink
        const getMetaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}?fields=webViewLink`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (getMetaRes.ok) {
          const metaData = await getMetaRes.json();
          webViewLink = metaData.webViewLink || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
        } else {
          webViewLink = `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
        }
      }

      // Check if the tab (sheet name) exists in the spreadsheet
      const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!metaRes.ok) {
        const errorData = await metaRes.json();
        throw new Error(errorData.error?.message || 'Error al verificar la planilla. Asegúrate de tener permisos de acceso y edición, y de que el enlace sea correcto.');
      }

      const metaData = await metaRes.json();
      const existingSheets = metaData.sheets?.map((s: any) => s.properties?.title) || [];
      const tabExists = existingSheets.includes(tabName);

      if (!tabExists) {
        // Create the individual sheet/tab inside the spreadsheet
        const addSheetRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
          method: 'POST',
          headers: headers,
          body: JSON.stringify({
            requests: [
              {
                addSheet: {
                  properties: {
                    title: tabName
                  }
                }
              }
            ]
          })
        });

        if (!addSheetRes.ok) {
          const errorData = await addSheetRes.json();
          throw new Error(errorData.error?.message || `Error al crear la pestaña "${tabName}" en el archivo.`);
        }
      }

      // Clear existing values inside ONLY that specific tab: tabName + '!A1:Z10000'
      const clearRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(tabName)}!A1:Z10000:clear`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!clearRes.ok) {
        const errorData = await clearRes.json();
        throw new Error(errorData.error?.message || `Error al borrar los datos antiguos de la pestaña "${tabName}".`);
      }

      // Formulate the transaction entries
      const sortedTransactions = [...filteredTransactions].sort((a, b) => {
        return a.date.localeCompare(b.date);
      });

      const cols = ['Fecha', 'Tipo', 'Categoría', 'Monto', 'Descripción', 'ID'];
      const rows = sortedTransactions.map(t => [
        t.date,
        t.type === 'expense' ? 'Gasto' : t.type === 'income' ? 'Ingreso' : t.type === 'refund' ? 'Reembolso' : 'Ahorro',
        t.category,
        t.amount,
        t.description || '',
        t.id
      ]);

      const values = [cols, ...rows];

      // Update values in range tabName + '!A1'
      const updateRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(tabName)}!A1?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: headers,
        body: JSON.stringify({
          range: `${tabName}!A1`,
          majorDimension: 'ROWS',
          values: values
        })
      });

      if (!updateRes.ok) {
        const errorData = await updateRes.json();
        throw new Error(errorData.error?.message || 'Error al guardar los datos en las celdas.');
      }

      // Save back to Firestore
      const lastSyncedStr = new Date().toLocaleString('es-AR');
      await setDoc(doc(db, `users/${user.uid}/settings/googlesheets`), {
        id: spreadsheetId,
        url: webViewLink,
        lastSynced: lastSyncedStr,
        customTabName: tabName
      });

      showToast(`¡Sincronización exitosa en la pestaña "${tabName}"!`, 'success');
      return true;
    } catch (error) {
      console.error("Error syncing Google Sheets:", error);
      setSheetsSyncError(error instanceof Error ? error.message : 'Error desconocido al sincronizar.');
      return false;
    } finally {
      setIsSyncingSheets(false);
    }
  };

  // Chart Data
  const topExpenseCategories = useMemo(() => topCategories(timeFilteredTransactions, 'expense', 5), [timeFilteredTransactions]);

  const chartPieData = useMemo(() => {
    if (!expandedBox || expandedBox === 'balance') {
      // Default: Gastos + Ahorros
      const expenses = filteredTransactions.filter(t => t.type === 'expense' || t.type === 'saving');
      const grouped = expenses.reduce((acc, curr) => {
        const categoryName = getGroupedCategory(curr.category, curr.type, curr.description);
        acc[categoryName] = (acc[categoryName] || 0) + curr.amount;
        return acc;
      }, {} as Record<string, number>);
      return Object.entries(grouped)
        .map(([name, value]) => ({ name, value: Number(value) }))
        .sort((a, b) => b.value - a.value);
    }
    
    // If a box is expanded, show its categories
    return boxBreakdown || [];
  }, [expandedBox, filteredTransactions, boxBreakdown]);

  const COLORS = ['#f87171', '#fb923c', '#fbbf24', '#a3e635', '#34d399', '#2dd4bf', '#38bdf8', '#818cf8', '#c084fc', '#f472b6'];

  const rangeInvalid = timeFilter === 'custom' && isRangeInvalid(startDate, endDate);
  const activePeriodLabel = formatPeriodLabel(timeFilter, startDate, endDate);

  // Análisis: totals of the period, the same stretch just before it, and the last 6 months.
  // The search box applies here too, so the numbers match the list.
  const analysisData = useMemo(() => {
    if (activeTab !== 'analysis') return null;
    const search = searchTerm.toLowerCase();
    const matches = (t: Transaction) =>
      !search || t.category.toLowerCase().includes(search) || t.description.toLowerCase().includes(search);
    const searched = search ? transactions.filter(matches) : transactions;
    const prevRange = previousPeriod(timeFilter, startDate, endDate);
    return {
      current: sumTotals(search ? timeFilteredTransactions.filter(matches) : timeFilteredTransactions),
      previous: prevRange ? sumTotals(searched.filter((t) => inRange(t.date, prevRange.start, prevRange.end))) : null,
      compareLabel: prevRange?.label ?? (timeFilter === 'all' ? 'Todo el historial' : 'Sin período para comparar'),
      months: monthlySeries(searched, seriesEndMonth(timeFilter, endDate), 6),
    };
  }, [activeTab, searchTerm, transactions, timeFilteredTransactions, timeFilter, startDate, endDate]);
  const isPinned = !!(
    pinnedPeriod &&
    timeFilter === 'custom' &&
    pinnedPeriod.start === startDate &&
    pinnedPeriod.end === endDate
  );

  const pinPeriod = () => {
    if (!startDate && !endDate) return;
    if (isRangeInvalid(startDate, endDate)) return;
    const next = { start: startDate, end: endDate };
    localStorage.setItem(PINNED_PERIOD_KEY, JSON.stringify(next));
    setPinnedPeriod(next);
    setTimeFilter('custom');
  };

  const unpinPeriod = () => {
    localStorage.removeItem(PINNED_PERIOD_KEY);
    setPinnedPeriod(null);
    setTimeFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const restorePinnedPeriod = () => {
    if (!pinnedPeriod) return;
    setTimeFilter('custom');
    setStartDate(pinnedPeriod.start);
    setEndDate(pinnedPeriod.end);
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900 dark:border-zinc-100"></div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={handleLogin} isLoggingIn={isLoggingIn} loginError={loginError} />;
  }

  const renderTransactionRow = (t: Transaction, selectable: boolean) => (
                    <div key={t.id} className={`p-4 sm:px-6 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors flex items-center justify-between gap-3 group ${selectedTransactionIds.includes(t.id) ? 'bg-zinc-50 dark:bg-zinc-800/30' : ''}`}>
                      <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0 sm:group-hover:pr-[76px] sm:group-focus-within:pr-[76px]">
                        {selectable && (
                          <input
                            type="checkbox"
                            checked={selectedTransactionIds.includes(t.id)}
                            onChange={() => toggleTransactionSelection(t.id)}
                            aria-label={`Seleccionar ${t.category}`}
                            className="w-4 h-4 shrink-0 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:checked:bg-zinc-100 cursor-pointer"
                          />
                        )}
                        <MovementAvatar type={t.type} description={t.description} category={t.category} />
                        
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{t.category}</p>
                          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 min-w-0">
                            {t.description?.trim() && (
                              <>
                                <span className="truncate">{t.description}</span>
                                <span className="hidden sm:inline shrink-0">•</span>
                              </>
                            )}
                            <span className="whitespace-nowrap shrink-0">{formatTransactionDate(t.date)}</span>
                          </div>
                        </div>
                      </div>

                      {/* On a computer the amount sits at the right edge; on hover it slides left to make room for the buttons. */}
                      <div className="relative flex flex-col items-end sm:flex-row sm:items-center gap-1 shrink-0">
                        <span className={`font-medium whitespace-nowrap sm:transition-transform sm:group-hover:-translate-x-[76px] sm:group-focus-within:-translate-x-[76px] ${
                          t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' :
                          t.type === 'expense' ? 'text-red-600 dark:text-red-400' :
                          t.type === 'saving' ? 'text-violet-600 dark:text-violet-400' :
                          'text-blue-600 dark:text-blue-400'
                        }`}>
                          {(() => {
                            const isNegative = t.amount < 0;
                            const absAmount = Math.abs(t.amount);
                            if (t.type === 'income' || t.type === 'refund') {
                              return (isNegative ? '-' : '+') + formatCurrency(absAmount);
                            } else {
                              // expense or saving
                              return (isNegative ? '+' : '-') + formatCurrency(absAmount);
                            }
                          })()}
                        </span>
                        <div className="flex sm:absolute sm:right-0 sm:top-1/2 sm:-translate-y-1/2 sm:opacity-0 sm:pointer-events-none sm:group-hover:opacity-100 sm:group-hover:pointer-events-auto sm:focus-within:opacity-100 sm:focus-within:pointer-events-auto transition-opacity">
                          <button
                            onClick={() => handleEdit(t)}
                            className="p-2 text-zinc-400 dark:text-zinc-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-all"
                            title="Editar"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button
                            onClick={() => handleDelete(t.id)}
                            className="p-2 text-zinc-400 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-all"
                            title="Eliminar"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    </div>
  );

  // Summary cards (Ahorros, Ingresos, Gastos, Reembolsos).
  const STAT_ACCENTS: Record<TransactionType, { chip: string; ring: string }> = {
    saving: { chip: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300', ring: 'ring-violet-500/70' },
    income: { chip: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', ring: 'ring-emerald-500/70' },
    expense: { chip: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', ring: 'ring-rose-500/70' },
    refund: { chip: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300', ring: 'ring-sky-500/70' },
  };
  const statInputClass = 'w-full mt-2.5 px-2 py-0.5 rounded-lg text-lg sm:text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50 bg-zinc-100 dark:bg-zinc-800 border-none outline-none focus:ring-2 focus:ring-zinc-400';
  const movementCount = (kind: TransactionType) => {
    // Same movements the totals use, so selecting a card doesn't change the others.
    const source = searchTerm ? filteredTransactions : timeFilteredTransactions;
    const count = source.filter((t) => t.type === kind).length;
    return count === 1 ? '1 movimiento' : `${count} movimientos`;
  };
  // "85% de tus ingresos"; without income in the period it falls back to the count.
  const shareOfIncome = (kind: TransactionType, value: number) => {
    if (!(totalIncome > 0)) return movementCount(kind);
    return `${Math.round((value / totalIncome) * 100)}% de tus ingresos`;
  };
  const renderStatCard = ({
    kind,
    label,
    icon: Icon,
    value,
    hint,
    adjust,
  }: {
    kind: TransactionType;
    label: string;
    icon: LucideIcon;
    value: number;
    hint: string;
    adjust?: { editing: boolean; title: string; start: () => void; input: React.ReactNode };
  }) => {
    const selected = expandedBox === kind;
    const accent = STAT_ACCENTS[kind];
    const toggle = () => {
      if (adjust?.editing) return;
      setExpandedBox(selected ? null : kind);
    };
    return (
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`${label}: ver detalle por categoría`}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        }}
        className={`group relative min-w-0 rounded-3xl p-4 sm:p-5 bg-white dark:bg-zinc-900 border shadow-[0_1px_3px_rgba(16,24,40,0.06)] transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
          selected
            ? `border-transparent ring-2 ${accent.ring}`
            : 'border-zinc-200/70 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${accent.chip}`}>
              <Icon size={16} />
            </span>
            <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400 truncate">{label}</p>
          </div>
          {adjust && !adjust.editing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                adjust.start();
              }}
              title={adjust.title}
              aria-label={adjust.title}
              className="shrink-0 flex items-center gap-1 rounded-lg px-1.5 sm:px-2 py-1 text-xs font-medium text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Edit2 size={13} />
              <span className="hidden sm:inline">Ajustar</span>
            </button>
          )}
        </div>
        {adjust?.editing ? (
          <div onClick={(e) => e.stopPropagation()}>{adjust.input}</div>
        ) : (
          <p className="mt-3 text-lg sm:text-2xl font-semibold tracking-tight tabular-nums truncate text-zinc-900 dark:text-zinc-50">
            {formatCurrency(value)}
          </p>
        )}
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 truncate">{hint}</p>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f5f7] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans transition-colors duration-200">
      {/* Header */}
      <header className="bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200/70 dark:border-zinc-800 px-4 sm:px-6 py-3 sticky top-0 z-30 transition-colors duration-200">
        {accessUrls[0] && (
          <p className="max-w-7xl mx-auto mb-3 text-xs text-zinc-500 dark:text-zinc-400">
            En el celular (Safari): abrí {accessUrls[0]} → Compartir → Agregar a inicio
          </p>
        )}
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-emerald-500 to-teal-700 text-white p-2 rounded-2xl shadow-sm">
              <Wallet size={22} />
            </div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight hidden min-[400px]:block">Finanzas</h1>
            {accessUrls[0] && (
              <p className="hidden lg:block text-xs text-zinc-500 truncate max-w-xs">
                Celular: {accessUrls[0]}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition-colors"
              title={isDarkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            >
              {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <PeriodFilter
              className="hidden md:flex"
              timeFilter={timeFilter}
              onTimeFilter={setTimeFilter}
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
            {sheetConfig && (
              <a
                href={sheetConfig.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden lg:flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 px-4 py-2 rounded-xl text-sm font-medium transition-all"
                title={`Última sincronización: ${sheetConfig.lastSynced}`}
              >
                <FileSpreadsheet size={16} />
                <span>Ver Planilla</span>
                <ExternalLink size={12} />
              </a>
            )}
            {/* On phones Grupos lives up here, so the bottom bar keeps 2 sections on each side of the "+". */}
            <button
              onClick={() => goToTab('groups')}
              aria-label="Grupos"
              aria-current={activeTab === 'groups' ? 'page' : undefined}
              title="Grupos"
              className={`lg:hidden p-2 rounded-xl transition-colors ${
                activeTab === 'groups'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
                  : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <Users size={16} />
            </button>
            <div className="relative">
              <button
                onClick={() => setShowExportDropdown(!showExportDropdown)}
                className="flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 p-2 sm:px-4 sm:py-2 rounded-xl text-sm font-medium transition-colors"
                title="Exportar datos"
                aria-label="Exportar datos"
              >
                <Download size={16} />
                <span className="hidden sm:inline">Exportar</span>
                <ChevronDown size={14} className={`hidden sm:block transition-transform duration-200 ${showExportDropdown ? 'rotate-180' : ''}`} />
              </button>

              {showExportDropdown && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setShowExportDropdown(false)}
                  />
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg py-1 z-20 animate-in fade-in zoom-in-95 duration-100">
                    {sheetConfig && (
                      <a
                        href={sheetConfig.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setShowExportDropdown(false)}
                        className="lg:hidden w-full flex items-center gap-2 px-4 py-2 text-sm text-emerald-700 dark:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <ExternalLink size={14} />
                        <span>Ver planilla</span>
                      </a>
                    )}
                    <button
                      onClick={() => {
                        exportToCSV();
                        setShowExportDropdown(false);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Download size={14} />
                      <span>CSV</span>
                    </button>
                    <button
                      onClick={() => {
                        exportToExcel();
                        setShowExportDropdown(false);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <CreditCard size={14} />
                      <span>Excel</span>
                    </button>
                    <button
                      onClick={() => {
                        exportBackup();
                        setShowExportDropdown(false);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Download size={14} />
                      <span>Copia de seguridad (todo)</span>
                    </button>
                    <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-1" />
                    <button
                      onClick={() => {
                        if (!sheetConfig) {
                          setShowSheetsModal(true);
                        } else {
                          syncToGoogleSheets();
                        }
                        setShowExportDropdown(false);
                      }}
                      disabled={isSyncingSheets}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
                      title={sheetConfig ? `Última sincronización: ${sheetConfig.lastSynced}` : "Sincronizar planilla en Google Drive"}
                    >
                      <FileSpreadsheet size={14} className={isSyncingSheets ? "animate-spin text-emerald-500" : "text-emerald-500"} />
                      <span>{isSyncingSheets ? 'Sincronizando...' : 'Sincronizar Sheets'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowSheetsModal(true);
                        setShowExportDropdown(false);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Settings size={14} className="text-zinc-500" />
                      <span>Ajustes de Sheets</span>
                    </button>
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 pl-1 sm:pl-4 sm:border-l border-zinc-200 dark:border-zinc-800">
              {isLocalUser(user) ? (
                <button
                  onClick={handleLogin}
                  className="text-xs font-medium px-3 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  title="Sincronizar con Google"
                >
                  Sincronizar
                </button>
              ) : (
                <img src={user.photoURL || ''} alt="User" className="w-8 h-8 rounded-full border border-zinc-200 dark:border-zinc-800" />
              )}
              <button
                onClick={handleLogout}
                className="p-2 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition-colors"
                title="Cerrar sesión"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </div>
        
        {!isOnline ? (
          <p role="status" className="max-w-7xl mx-auto mt-3 flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <WifiOff size={14} className="mt-0.5 shrink-0" />
            Sin conexión. Lo que cargues queda guardado en este dispositivo y se sube solo cuando vuelva internet.
          </p>
        ) : showSyncing ? (
          <p role="status" className="max-w-7xl mx-auto mt-3 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <RefreshCw size={14} className="animate-spin shrink-0" />
            Subiendo los cambios que hiciste sin conexión…
          </p>
        ) : null}
        <nav aria-label="Secciones" className="hidden lg:flex max-w-7xl mx-auto mt-3 items-center justify-between">
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-zinc-100 dark:bg-zinc-800/70">
            {APP_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => goToTab(id)}
                aria-current={activeTab === id ? 'page' : undefined}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                  activeTab === id
                    ? 'bg-white text-emerald-700 shadow-sm dark:bg-zinc-950 dark:text-emerald-400'
                    : 'text-zinc-500 hover:text-zinc-900 hover:bg-white/60 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-700/50'
                }`}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={openAddSheet}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-sm transition-colors"
          >
            <Plus size={16} />
            Nuevo movimiento
          </button>
        </nav>
      </header>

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
              timeFilter={timeFilter}
              onTimeFilter={setTimeFilter}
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

        {activeTab === 'home' && (
          <>
        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div 
            className="col-span-2 lg:row-span-2 flex flex-col justify-center relative overflow-hidden rounded-3xl p-5 sm:p-6 text-white shadow-lg shadow-emerald-900/10 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 dark:from-emerald-800 dark:via-emerald-900 dark:to-teal-950"
          >
            <div className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 rounded-full bg-white/10" />
            <div className="pointer-events-none absolute right-10 -bottom-16 w-32 h-32 rounded-full bg-white/5" />
            <div className="relative flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-emerald-50/90">Disponible</p>
              <span className="text-xs font-medium bg-white/15 rounded-full px-2.5 py-1 truncate">{activePeriodLabel}</span>
            </div>
            <p className="relative mt-2 text-4xl sm:text-[2.6rem] lg:text-5xl font-semibold tracking-tight tabular-nums truncate">
              {formatCurrency(balance)}
            </p>
            <p className="relative mt-2 text-xs text-emerald-50/80">
              {balance < 0 ? 'Gastaste más de lo que entró en este período.' : 'Lo que te queda después de gastos y ahorros.'}
            </p>
          </div>
          
          {renderStatCard({
            kind: 'saving',
            label: 'Ahorros',
            icon: PiggyBank,
            value: totalSaving,
            hint: shareOfIncome('saving', totalSaving),
            adjust: {
              editing: isEditingSavings,
              title: 'Ajustar ahorros',
              start: () => {
                setSavingsInput(totalSaving.toString());
                setIsEditingSavings(true);
                setExpandedBox(null);
              },
              input: (
                <div className="flex flex-col gap-1">
                  <input
                    autoFocus
                    type="number"
                    value={savingsInput}
                    onChange={(e) => setSavingsInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSavingsAdjustment();
                      if (e.key === 'Escape') setIsEditingSavings(false);
                    }}
                    onBlur={handleSavingsAdjustment}
                    aria-label="Nuevo total de ahorros"
                    className={statInputClass}
                  />
                  {exchangeRate > 0 && (
                    <p className="text-[10px] text-zinc-400 uppercase tracking-wider">
                      Equiv. USD ({rateType === 'custom' ? 'Propio' : rateType.toUpperCase()}): {(Number(savingsInput) / exchangeRate).toFixed(2)}
                    </p>
                  )}
                </div>
              ),
            },
          })}
          {renderStatCard({
            kind: 'income',
            label: 'Ingresos',
            icon: ArrowUpCircle,
            value: totalIncome,
            hint: movementCount('income'),
            adjust: {
              editing: isEditingIncome,
              title: 'Ajustar ingresos',
              start: () => {
                setIncomeInput(totalIncome.toString());
                setIsEditingIncome(true);
                setExpandedBox(null);
              },
              input: (
                <input
                  autoFocus
                  type="number"
                  value={incomeInput}
                  onChange={(e) => setIncomeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleIncomeAdjustment();
                    if (e.key === 'Escape') setIsEditingIncome(false);
                  }}
                  onBlur={handleIncomeAdjustment}
                  aria-label="Nuevo total de ingresos"
                  className={statInputClass}
                />
              ),
            },
          })}
          {renderStatCard({
            kind: 'expense',
            label: 'Gastos',
            icon: ArrowDownCircle,
            value: totalExpense,
            hint: shareOfIncome('expense', totalExpense),
            adjust: {
              editing: isEditingExpense,
              title: 'Ajustar gastos',
              start: () => {
                setExpenseInput(totalExpense.toString());
                setIsEditingExpense(true);
                setExpandedBox(null);
              },
              input: (
                <input
                  autoFocus
                  type="number"
                  value={expenseInput}
                  onChange={(e) => setExpenseInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleExpenseAdjustment();
                    if (e.key === 'Escape') setIsEditingExpense(false);
                  }}
                  onBlur={handleExpenseAdjustment}
                  aria-label="Nuevo total de gastos"
                  className={statInputClass}
                />
              ),
            },
          })}
          {renderStatCard({
            kind: 'refund',
            label: 'Reembolsos',
            icon: RefreshCcw,
            value: totalRefund,
            hint: movementCount('refund'),
          })}
        </div>

        {/* Breakdown Section */}
        {expandedBox && expandedBox !== 'balance' && boxBreakdown && (
          <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6 animate-in slide-in-from-top-2 duration-300">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                Desglose de {
                  expandedBox === 'saving' ? 'Ahorros' : 
                  expandedBox === 'income' ? 'Ingresos' : 
                  expandedBox === 'expense' ? 'Gastos' : 'Reembolsos'
                }
                {expandedBox === 'saving' && exchangeRate > 0 && (
                  <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full ml-2">
                    Total USD ({rateType === 'custom' ? 'Propio' : rateType.toUpperCase()}): {(totalSaving / exchangeRate).toFixed(2)}
                  </span>
                )}
              </h3>
              <button 
                onClick={() => setExpandedBox(null)}
                className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-400"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {boxBreakdown.map((item, idx) => (
                <div key={idx} className="p-4 bg-zinc-50 dark:bg-zinc-950 rounded-xl border border-zinc-100 dark:border-zinc-800">
                  <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">{item.name}</p>
                  <p className="text-xl font-medium">{formatDisplayValue(item.value, item.name)}</p>
                  <div className="mt-2 w-full bg-zinc-200 dark:bg-zinc-800 h-1 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full ${
                        expandedBox === 'saving' ? 'bg-violet-500' : 
                        expandedBox === 'income' ? 'bg-emerald-500' : 
                        expandedBox === 'expense' ? 'bg-red-500' : 'bg-blue-500'
                      }`}
                      style={{ 
                        width: `${(() => {
                          const total = (
                            expandedBox === 'saving' ? totalSaving : 
                            expandedBox === 'income' ? totalIncome : 
                            expandedBox === 'expense' ? totalExpense : totalRefund
                          );
                          if (total === 0) return 0;
                          return (item.value / total) * 100;
                        })()}%` 
                      }}
                    />
                  </div>
                </div>
              ))}
              {boxBreakdown.length === 0 && (
                <p className="col-span-full text-center py-8 text-zinc-500">No hay datos para mostrar en este período.</p>
              )}
            </div>
          </div>
        )}


            <QuickAddCard
              categoriesFor={quickCategoriesFor}
              history={transactions}
              onSave={saveQuickItems}
              formatCurrency={formatCurrency}
            />

            {!isDesktop && (
              <BudgetsCard
                limits={budgetLimits}
                transactions={transactions}
                expenseCategories={recurringCategoryOptions('expense')}
                onSave={saveBudgets}
              />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <section aria-label="Últimos movimientos" className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 overflow-hidden">
                <div className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800">
                  <h2 className="text-lg font-semibold">Últimos movimientos</h2>
                  {filteredTransactions.length > 0 && (
                    <button
                      onClick={() => goToTab('history')}
                      className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Ver todos
                      <ChevronRight size={16} />
                    </button>
                  )}
                </div>
                {filteredTransactions.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    <p className="font-medium text-zinc-900 dark:text-zinc-100 mb-1">Todavía no hay movimientos en este período</p>
                    <p>Cargá el primero con la carga rápida o el botón +.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {filteredTransactions.slice(0, 8).map((t) => renderTransactionRow(t, false))}
                  </div>
                )}
              </section>
              <aside className="hidden lg:flex flex-col gap-6" aria-label="Resumen al costado">
                {isDesktop && (
                  <BudgetsCard
                    limits={budgetLimits}
                    transactions={transactions}
                    expenseCategories={recurringCategoryOptions('expense')}
                    onSave={saveBudgets}
                  />
                )}
                <UpcomingPaymentsCard rules={recurringRules} formatCurrency={formatCurrency} />
                <TopCategoriesCard
                  items={topExpenseCategories.items}
                  total={topExpenseCategories.total}
                  periodLabel={activePeriodLabel}
                  formatCurrency={formatCurrency}
                  onSeeAnalysis={() => goToTab('analysis')}
                />
              </aside>
            </div>
          </>
        )}

        {activeTab === 'history' && (
          <>
            <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">Historial</h2>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-full truncate">
                    {historyTransactions.length} {historyTransactions.length === 1 ? 'movimiento' : 'movimientos'} · {activePeriodLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5" role="group" aria-label="Tipo de movimiento">
                    {HISTORY_TYPE_CHIPS.map(({ value, label }) => {
                      const active = (expandedBox === 'balance' ? null : expandedBox) === value;
                      return (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setExpandedBox(value);
                            setCategoryFilter(null);
                          }}
                          className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                            active
                              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                              : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative">
                    <select
                      aria-label="Categoría"
                      value={categoryFilter?.name ?? ''}
                      onChange={(e) => {
                        const name = e.target.value;
                        const types: TransactionType[] = expandedBox && expandedBox !== 'balance' ? [expandedBox] : ['expense', 'income', 'refund', 'saving'];
                        setCategoryFilter(name ? { name, types } : null);
                      }}
                      className={`appearance-none pl-3 pr-8 py-1.5 rounded-full text-sm font-medium border outline-none focus:ring-2 focus:ring-emerald-500 transition-colors ${
                        categoryFilter
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-700'
                          : 'bg-white text-zinc-600 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700'
                      }`}
                    >
                      <option value="">Todas las categorías</option>
                      {categoryFilter && !historyCategories.includes(categoryFilter.name) && (
                        <option value={categoryFilter.name}>{categoryFilter.name}</option>
                      )}
                      {historyCategories.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                  </div>
                  {categoryFilter && (
                    <button
                      type="button"
                      onClick={() => setCategoryFilter(null)}
                      className="flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
                    >
                      <X size={14} />
                      Quitar categoría
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-800/50 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500 transition-all duration-200 w-full sm:w-72">
                    <Search size={16} className="text-zinc-400 dark:text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Buscar por categoría o descripción"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="bg-transparent text-sm text-zinc-700 dark:text-zinc-300 outline-none w-full min-w-0"
                    />
                    {searchTerm && (
                      <button onClick={() => setSearchTerm('')} aria-label="Borrar búsqueda" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  {historyTransactions.length > 0 && (
                    <label className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedTransactionIds.length === historyTransactions.length && historyTransactions.length > 0}
                        onChange={toggleAllTransactionsSelection}
                        className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:checked:bg-zinc-100 cursor-pointer"
                      />
                      Seleccionar todos
                    </label>
                  )}
                  {selectedTransactionIds.length > 0 && (
                    <button
                      onClick={handleDeleteSelected}
                      className="text-sm flex items-center gap-1.5 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 px-3 py-1.5 rounded-lg hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors"
                    >
                      <Trash2 size={14} />
                      Eliminar ({selectedTransactionIds.length})
                    </button>
                  )}
                </div>
              </div>
              
              {historyTransactions.length === 0 ? (
                <div className="p-12 text-center flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400">
                  <div className="bg-zinc-50 dark:bg-zinc-800 p-4 rounded-full mb-4">
                    <Wallet size={32} className="text-zinc-300 dark:text-zinc-600" />
                  </div>
                  <p className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-1">No hay transacciones</p>
                  {categoryFilter || (expandedBox && expandedBox !== 'balance') || searchTerm ? (
                    <>
                      <p className="text-sm">No hay movimientos con estos filtros en este período.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter(null);
                          setExpandedBox(null);
                          setSearchTerm('');
                        }}
                        className="mt-4 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Quitar filtros
                      </button>
                    </>
                  ) : (
                    <p className="text-sm">No se encontraron registros para este período.</p>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 ">
                  {historyTransactions.map((t) => renderTransactionRow(t, true))}
                </div>
              )}
            </div>
          </>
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
          <>
            <div className="flex items-center justify-between gap-3 rounded-3xl border border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-5 py-3 sm:py-4">
              <div className="min-w-0">
                <p className="font-semibold text-emerald-900 dark:text-emerald-100">Resumen del mes</p>
                <p className="hidden sm:block text-sm text-emerald-800/80 dark:text-emerald-200/70">Una imagen o texto con lo principal, para mandar por WhatsApp.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowMonthSummary(true)}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white"
              >
                <Share2 size={16} />
                Compartir
              </button>
            </div>
            {filteredTransactions.length === 0 && (
              <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                <p className="font-medium text-zinc-900 dark:text-zinc-100 mb-1">No hay movimientos para analizar</p>
                <p>Probá con otro período o cargá algunos movimientos.</p>
              </div>
            )}
        {filteredTransactions.length > 0 && analysisData && (
          <AnalysisSummary
            current={analysisData.current}
            previous={analysisData.previous}
            compareLabel={analysisData.compareLabel}
          />
        )}

        {filteredTransactions.length > 0 && analysisData && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
                <div className="flex items-center gap-2">
                  <BarChart3 size={20} className="text-zinc-400 dark:text-zinc-500" />
                  <h2 className="text-lg font-semibold">Evolución mes a mes</h2>
                </div>
                <ul className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400" aria-label="Últimos 6 meses">
                  <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" />Ingresos</li>
                  <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-500" />Gastos</li>
                  <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-violet-500" />Ahorros</li>
                </ul>
              </div>
              <div className="h-[280px] w-full">
                <Suspense fallback={<ChartFallback />}>
                  <MonthlyEvolutionChart data={analysisData.months} isDarkMode={isDarkMode} compactNumber={compactNumber} formatCurrency={formatCurrency} />
                </Suspense>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-4">
                <PieChartIcon size={20} className="text-zinc-400 dark:text-zinc-500" />
                <h2 className="text-lg font-semibold">
                  {expandedBox === 'saving' ? 'Distribución de Ahorros' : 
                   expandedBox === 'income' ? 'Distribución de Ingresos' : 
                   expandedBox === 'expense' ? 'Distribución de Gastos' : 
                   expandedBox === 'refund' ? 'Distribución de Reembolsos' : 'Gastos y ahorros por categoría'}
                </h2>
              </div>
              {chartPieData.length > 0 && (
                <p className="-mt-2 mb-3 text-xs text-zinc-500 dark:text-zinc-400">Tocá una barra para ver sus movimientos.</p>
              )}
              {chartPieData.length > 0 ? (
                <div className="h-[280px] w-full">
                  <Suspense fallback={<ChartFallback />}>
                    <DistributionBarChart
                      data={chartPieData}
                      colors={COLORS}
                      isDarkMode={isDarkMode}
                      formatDisplayValue={formatDisplayValue}
                      onSelect={(name) => {
                        setCategoryFilter({
                          name,
                          types: expandedBox && expandedBox !== 'balance' ? [expandedBox] : ['expense', 'saving'],
                        });
                        goToTab('history');
                      }}
                    />
                  </Suspense>
                </div>
              ) : (
                <div className="h-[280px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 text-center">
                  No hay datos registrados para analizar en esta sección.
                </div>
              )}
            </div>
          </div>
        )}

        {filteredTransactions.length > 0 && (
          <LazySection quiet>
            <FinancialAnalysis 
              transactions={filteredTransactions} 
              balance={balance} 
              periodLabel={activePeriodLabel} 
              expandedBox={expandedBox}
            />
          </LazySection>
        )}
          </>
        )}
      </main>

      <nav aria-label="Secciones" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200/70 dark:border-zinc-800 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 max-w-lg mx-auto">
          {MOBILE_TABS.flatMap(({ id, label, icon: Icon }, index) => {
            const tab = (
              <button
                key={id}
                onClick={() => goToTab(id)}
                aria-current={activeTab === id ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors ${
                  activeTab === id ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <span className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors ${activeTab === id ? 'bg-emerald-100 dark:bg-emerald-900/40' : ''}`}>
                  <Icon size={20} />
                </span>
                {label}
              </button>
            );
            if (index !== 2) return [tab];
            // The "+" sits in the middle slot, raised a little above the bar.
            return [
              <div key="add" className="flex justify-center">
                <button
                  onClick={openAddSheet}
                  aria-label="Nuevo movimiento"
                  className="-mt-5 w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-900/25 ring-4 ring-white dark:ring-zinc-900 flex items-center justify-center active:scale-95 transition-transform"
                >
                  <Plus size={28} />
                </button>
              </div>,
              tab,
            ];
          })}
        </div>
      </nav>

      {showMonthSummary && (
        <Suspense fallback={null}>
          <ShareSummaryDialog
            transactions={transactions}
            limits={budgetLimits}
            onClose={() => setShowMonthSummary(false)}
            showToast={showToast}
          />
        </Suspense>
      )}

      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={closeAddSheet}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? 'Editar movimiento' : 'Nuevo movimiento'}
            onClick={(event) => event.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
          >
            <div className="sticky top-0 z-10 bg-white dark:bg-zinc-900 px-5 pt-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{editingId ? 'Editar movimiento' : 'Nuevo movimiento'}</h2>
                <button onClick={closeAddSheet} aria-label="Cerrar" className="p-2 -mr-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Type Selector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setType('expense')}
                    className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                      type === 'expense' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                    }`}
                  >
                    Gasto
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('income')}
                    className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                      type === 'income' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                    }`}
                  >
                    Ingreso
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('refund')}
                    className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                      type === 'refund' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                    }`}
                  >
                    Reembolso
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('saving')}
                    className={`py-2 text-sm font-medium rounded-lg transition-colors ${
                      type === 'saving' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300'
                    }`}
                  >
                    Ahorro
                  </button>
                </div>

                {/* Amount */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Monto</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <span className="text-zinc-500 dark:text-zinc-400 sm:text-sm">$</span>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="block w-full pl-7 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Moneda</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <DollarSign size={16} className="text-zinc-400 dark:text-zinc-500" />
                      </div>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as 'ARS' | 'USD')}
                        className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none appearance-none"
                      >
                        <option value="ARS">ARS (Pesos)</option>
                        <option value="USD">USD (Dólares)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {currency === 'USD' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setRateType('blue')}
                        className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold rounded-lg transition-all ${
                          rateType === 'blue' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        Blue
                      </button>
                      <button
                        type="button"
                        onClick={() => setRateType('mep')}
                        className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold rounded-lg transition-all ${
                          rateType === 'mep' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        MEP
                      </button>
                      <button
                        type="button"
                        onClick={() => setRateType('custom')}
                        className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider font-bold rounded-lg transition-all ${
                          rateType === 'custom' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        Propio
                      </button>
                    </div>

                    {rateType === 'custom' ? (
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <Edit2 size={14} className="text-zinc-400 dark:text-zinc-500" />
                        </div>
                        <input
                          type="number"
                          value={customRate}
                          onChange={(e) => setCustomRate(e.target.value)}
                          className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 outline-none text-sm"
                          placeholder="Tipo de cambio acordado"
                        />
                      </div>
                    ) : (
                      <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-xl border border-blue-100 dark:border-blue-800/50 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 text-sm">
                          <RefreshCw size={14} className={isFetchingRate ? 'animate-spin' : ''} />
                          <span>Cambio {rateType === 'blue' ? 'Blue' : 'MEP'}: <strong>{formatCurrency(exchangeRate)}</strong></span>
                        </div>
                        <div className="text-blue-700 dark:text-blue-300 text-sm font-medium">
                          Total: {formatCurrency(Number(amount) * exchangeRate)}
                        </div>
                      </div>
                    )}
                    
                    {rateType === 'custom' && Number(amount) > 0 && Number(customRate) > 0 && (
                      <div className="px-3 py-1 text-xs text-zinc-500 dark:text-zinc-400 flex justify-between bg-zinc-50 dark:bg-zinc-800/50 rounded-lg">
                        <span>Total convertido:</span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{formatCurrency(Number(amount) * Number(customRate))}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Category */}
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Categoría</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Tag size={16} className="text-zinc-400 dark:text-zinc-500" />
                    </div>
                    {isCustomCategory ? (
                      <div className="flex items-center">
                        <input
                          type="text"
                          required
                          value={customCategoryName}
                          onChange={(e) => setCustomCategoryName(e.target.value)}
                          className="block w-full pl-10 pr-10 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                          placeholder="Escribe tu categoría..."
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomCategory(false);
                            setCustomCategoryName('');
                            setCategory(DEFAULT_CATEGORIES[type][0]);
                          }}
                          className="absolute right-2 p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <select
                        value={category}
                        onChange={(e) => {
                          if (e.target.value === 'custom_new') {
                            setIsCustomCategory(true);
                          } else {
                            setCategory(e.target.value);
                          }
                        }}
                        className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none appearance-none"
                      >
                        {sortCategories([...DEFAULT_CATEGORIES[type], ...(customCategories[type] || [])]).map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        <option value="custom_new" className="font-semibold text-zinc-900 dark:text-zinc-100">
                          + Agregar personalizada...
                        </option>
                      </select>
                    )}
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Descripción (Opcional)</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <AlignLeft size={16} className="text-zinc-400 dark:text-zinc-500" />
                    </div>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                      placeholder="Ej. Cena con amigos"
                    />
                  </div>
                </div>

                {/* Date */}
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Fecha</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Calendar size={16} className="text-zinc-400 dark:text-zinc-500" />
                    </div>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 transition-all outline-none"
                    />
                  </div>
                </div>

                {!editingId && (
                  <div className="mt-2 space-y-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="recurring"
                        checked={isRecurring}
                        onChange={(e) => setIsRecurring(e.target.checked)}
                        className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:checked:bg-zinc-100"
                      />
                      <label htmlFor="recurring" className="text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                        Hacer recurrente (mensual)
                      </label>
                    </div>

                    {isRecurring && (
                      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 space-y-3">
                        <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg" role="radiogroup" aria-label="Duración">
                          <button
                            type="button"
                            role="radio"
                            aria-checked={recurringMode === 'forever'}
                            onClick={() => setRecurringMode('forever')}
                            className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                              recurringMode === 'forever' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            Todos los meses
                          </button>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={recurringMode === 'installments'}
                            onClick={() => setRecurringMode('installments')}
                            className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                              recurringMode === 'installments' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            En cuotas
                          </button>
                        </div>

                        {recurringMode === 'installments' && (
                          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                            Cantidad de cuotas
                            <input
                              type="number"
                              inputMode="numeric"
                              min={2}
                              max={120}
                              step={1}
                              value={installmentCount}
                              onChange={(e) => setInstallmentCount(e.target.value)}
                              className="mt-1 block w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
                            />
                          </label>
                        )}

                        <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          {recurringMode === 'installments'
                            ? parsedInstallments
                              ? `El monto es por cuota. Esta carga es la cuota 1 de ${parsedInstallments}; las otras ${parsedInstallments - 1} se agregan el día ${dayFromIsoDate(date) || '—'} de cada mes y después se termina sola. Si la fecha es de un mes anterior, también se cargan las cuotas que ya pasaron.`
                              : 'Poné entre 2 y 120 cuotas.'
                            : `Se agrega el día ${dayFromIsoDate(date) || '—'} de cada mes hasta que lo finalices.`}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 text-white py-3 px-4 rounded-xl hover:bg-emerald-700 transition-colors font-semibold mt-2"
                  >
                    {editingId ? <RefreshCw size={18} /> : <Plus size={18} />}
                    {editingId ? 'Guardar cambios' : 'Agregar'}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={closeAddSheet}
                      className="flex items-center justify-center gap-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 py-3 px-4 rounded-xl hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors font-medium mt-2"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      
      {showSheetsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 max-w-lg w-full shadow-xl border border-zinc-200 dark:border-zinc-800 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-4">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="text-emerald-600 dark:text-emerald-400" size={24} />
                <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Configurar Google Sheets</h3>
              </div>
              <button 
                onClick={() => setShowSheetsModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              {sheetConfig ? (
                <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-xl p-4 text-xs space-y-1.5">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">Planilla actualmente vinculada:</p>
                  <p className="text-zinc-600 dark:text-zinc-400 truncate">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">Enlace: </span>
                    <a href={sheetConfig.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-emerald-600">
                      {sheetConfig.url}
                    </a>
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">Pestaña activa: </span>
                    "{sheetConfig.customTabName || 'Control de Finanzas'}"
                  </p>
                  {sheetConfig.lastSynced && (
                    <p className="text-zinc-500 dark:text-zinc-400">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">Última sincronización: </span>
                      {sheetConfig.lastSynced}
                    </p>
                  )}
                </div>
              ) : (
                <div className="bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/60 dark:border-zinc-800 rounded-xl p-4 text-xs text-zinc-600 dark:text-zinc-400">
                  No hay ninguna planilla vinculada. Si dejas el enlace vacío, buscaremos o crearemos una planilla llamada <span className="font-semibold text-zinc-800 dark:text-zinc-200">"Mis Finanzas Personales"</span> de forma automática.
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Enlace o ID de tu planilla existente (opcional):
                </label>
                <input
                  type="text"
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  value={customSheetsUrlOrId}
                  onChange={(e) => setCustomSheetsUrlOrId(e.target.value)}
                  className="w-full text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-zinc-800 dark:text-zinc-100 placeholder-zinc-400"
                />
                <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                  Pega la URL de tu planilla de finanzas personal para vincular el sistema directamente a ella.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Nombre de la pestaña para exportar datos:
                </label>
                <input
                  type="text"
                  placeholder="Ej: Control de Finanzas"
                  value={customTabName}
                  onChange={(e) => setCustomTabName(e.target.value)}
                  className="w-full text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-zinc-800 dark:text-zinc-100 placeholder-zinc-400"
                />
                <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                  Se creará esta pestaña en tu planilla (si no existe) y se sincronizarán únicamente los registros en ella. El resto de las pestañas no se verán afectadas.
                </p>
              </div>

              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-900/40 rounded-xl p-3 text-[11px] text-amber-800 dark:text-amber-400 leading-relaxed">
                <span className="font-semibold block mb-0.5">⚠️ Nota importante sobre permisos de Google:</span>
                Como esta aplicación es de uso personal y se encuentra en desarrollo, la primera vez que intentes sincronizar verás una advertencia de Google ("Google no verificó esta app"). Haz clic en <span className="font-bold">Configuración Avanzada</span> y luego en <span className="font-bold">Ir a [Nombre de App] (no seguro)</span> para autorizar la sincronización de archivos.
              </div>

              {importProgress && (
                <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-3 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 animate-pulse">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-emerald-500 border-t-transparent" />
                  <span>{importProgress}</span>
                </div>
              )}

              {customSheetsUrlOrId && (
                <div className="border border-zinc-150 dark:border-zinc-800 rounded-xl p-4 space-y-3 bg-zinc-50/50 dark:bg-zinc-800/20">
                  <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">Recuperación e Importación de datos</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Si tienes transacciones guardadas en tu planilla y deseas recuperarlas en esta aplicación tras iniciar sesión, haz clic aquí. Se leerá el archivo y se cargarán los registros en la base de datos de Firebase instantáneamente.
                  </p>
                  <button
                    type="button"
                    onClick={importFromGoogleSheets}
                    disabled={isImportingSheets || isSyncingSheets || isSavingConfig}
                    className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                  >
                    <Download size={14} className={isImportingSheets ? "animate-spin" : ""} />
                    <span>{isImportingSheets ? 'Importando desde Sheets...' : 'Importar / Recuperar datos desde Sheets'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-zinc-100 dark:border-zinc-800 pt-4 mt-6">
              <div>
                {sheetConfig && (
                  <button
                    onClick={handleDisconnectSheets}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline font-medium"
                  >
                    Desvincular planilla
                  </button>
                )}
              </div>
              <div className="flex items-center justify-end gap-3 flex-wrap sm:flex-nowrap">
                <button
                  onClick={() => setShowSheetsModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors text-xs font-semibold"
                >
                  Cerrar
                </button>
                <button
                  onClick={saveSheetsConfigOnly}
                  disabled={isSavingConfig || isSyncingSheets || isImportingSheets}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-950 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-white transition-colors text-xs font-semibold disabled:opacity-50"
                  title="Guarda la ID de la planilla en tu base de datos Firebase sin sobrescribir ningún dato en Sheets"
                >
                  {isSavingConfig ? 'Vinculando...' : 'Vincular sin Sincronizar'}
                </button>
                <button
                  onClick={async () => {
                    if (filteredTransactions.length === 0) {
                      const keepGoing = await askConfirm({
                        title: 'Sincronizar con la lista vacía',
                        message: 'Tu lista actual de transacciones está vacía. Si sincronizás ahora, se borrarán los datos de la pestaña de Sheets para que coincidan. Si querés recuperar tus datos de Sheets, usá el botón «Importar / Recuperar datos desde Sheets» de más arriba.',
                        confirmLabel: 'Sincronizar vacía',
                      });
                      if (!keepGoing) {
                        return;
                      }
                    }
                    const ok = await syncToGoogleSheets(customSheetsUrlOrId, customTabName);
                    if (ok) {
                      setShowSheetsModal(false);
                    }
                  }}
                  disabled={isSyncingSheets || isSavingConfig || isImportingSheets}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                  title="Sobrescribe los datos de la hoja en Sheets con tus transacciones de Firebase"
                >
                  {isSyncingSheets ? (
                    <>
                      <FileSpreadsheet size={14} className="animate-spin" />
                      <span>Sincronizando...</span>
                    </>
                  ) : (
                    <span>Exportar y Sincronizar</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-md w-full shadow-xl border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-red-100 dark:bg-red-900/30 p-3 rounded-full text-red-600 dark:text-red-400">
                <Trash2 size={24} />
              </div>
              <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Eliminar Transacciones</h3>
            </div>
            
            <p className="text-zinc-600 dark:text-zinc-400 mb-6 leading-relaxed">
              ¿Estás seguro de que deseas eliminar las {selectedTransactionIds.length} transacciones seleccionadas? Esta acción no se puede deshacer.
            </p>

            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setShowDeleteConfirmModal(false)} 
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button 
                onClick={executeDeleteSelected} 
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-medium transition-colors"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDialog && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-md w-full shadow-xl border border-zinc-200 dark:border-zinc-800">
            <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-3">{confirmDialog.title}</h3>
            <p className="text-zinc-600 dark:text-zinc-400 mb-6 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => closeConfirm(false)}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => closeConfirm(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium transition-colors"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification HUD */}
      <div className="fixed bottom-[calc(9.5rem+env(safe-area-inset-bottom))] lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-full z-[60] flex flex-col gap-3 sm:max-w-sm pointer-events-none">
        {toasts.map(t => (
          <div
            key={t.id}
            className={`pointer-events-auto p-4 rounded-2xl shadow-lg border text-sm font-medium flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300 ${
              t.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 border-emerald-100 dark:border-emerald-900/50'
                : t.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200 border-rose-100 dark:border-rose-900/50'
                : 'bg-zinc-800/95 dark:bg-zinc-900/95 text-zinc-100 dark:text-zinc-200 border-zinc-700/50'
            }`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {t.type === 'success' && <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
              {t.type === 'error' && <div className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />}
              {t.type === 'info' && <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />}
              <span>{t.message}</span>
            </div>
            {t.action && (
              <button
                onClick={() => {
                  t.action?.onClick();
                  setToasts(prev => prev.filter(item => item.id !== t.id));
                }}
                className="font-semibold underline underline-offset-2 whitespace-nowrap"
              >
                {t.action.label}
              </button>
            )}
            <button
              onClick={() => setToasts(prev => prev.filter(item => item.id !== t.id))}
              className="text-zinc-400 hover:text-zinc-100 transition-colors"
              aria-label="Cerrar aviso"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>

    </div>
  );
}
