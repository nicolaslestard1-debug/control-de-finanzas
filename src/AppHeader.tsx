import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArchiveRestore, ChevronDown, CircleHelp, CreditCard, Download, ExternalLink, FileSpreadsheet, House, LogOut, Moon, PieChart as PieChartIcon, Plus, ReceiptText, RefreshCw, Repeat, Settings, Sun, Users, Wallet, WifiOff } from 'lucide-react';
import type { User } from 'firebase/auth';
import { PeriodFilter, type CycleControls } from './PeriodFilter';
import { isLocalUser } from './localStore';
import { formatPeriodLabel, type TimeFilter } from './periodFilter';
import type { SheetConfig } from './useGoogleSheets';

export type AppTab = 'home' | 'history' | 'fixed' | 'groups' | 'analysis';

export const APP_TABS: { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Inicio', icon: House },
  { id: 'history', label: 'Historial', icon: ReceiptText },
  { id: 'fixed', label: 'Fijos', icon: Repeat },
  { id: 'groups', label: 'Grupos', icon: Users },
  { id: 'analysis', label: 'Análisis', icon: PieChartIcon },
];

export interface AppHeaderProps {
  user: User;
  accessUrls: string[];
  activeTab: AppTab;
  goToTab: (tab: AppTab) => void;
  isDarkMode: boolean;
  setIsDarkMode: (v: boolean) => void;
  timeFilter: TimeFilter;
  setTimeFilter: (v: TimeFilter) => void;
  cycle: CycleControls;
  startDate: string;
  setStartDate: (v: string) => void;
  endDate: string;
  setEndDate: (v: string) => void;
  rangeInvalid: boolean;
  isPinned: boolean;
  pinnedPeriod: any;
  pinPeriod: () => void;
  unpinPeriod: () => void;
  restorePinnedPeriod: () => void;
  openAddSheet: () => void;
  showExportDropdown: boolean;
  setShowExportDropdown: (v: boolean) => void;
  exportToCSV: () => void;
  exportToExcel: () => void | Promise<void>;
  exportBackup: () => void | Promise<void>;
  openRestore: () => void;
  openWelcome: () => void;
  sheetConfig: SheetConfig | null;
  isSyncingSheets: boolean;
  syncToGoogleSheets: () => unknown;
  setShowSheetsModal: (v: boolean) => void;
  handleLogin: () => void | Promise<void>;
  handleLogout: () => void | Promise<void>;
  isOnline: boolean;
  showSyncing: boolean;
}

export function AppHeader({
  user, accessUrls, activeTab, goToTab, isDarkMode, setIsDarkMode, timeFilter, setTimeFilter, cycle,
  startDate, setStartDate, endDate, setEndDate, rangeInvalid, isPinned, pinnedPeriod, pinPeriod,
  unpinPeriod, restorePinnedPeriod, openAddSheet, showExportDropdown, setShowExportDropdown,
  exportToCSV, exportToExcel, exportBackup, openRestore, openWelcome, sheetConfig, isSyncingSheets, syncToGoogleSheets,
  setShowSheetsModal, handleLogin, handleLogout, isOnline, showSyncing,
}: AppHeaderProps) {
  return (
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
              cycle={cycle}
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
                    <button
                      onClick={() => {
                        openRestore();
                        setShowExportDropdown(false);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <ArchiveRestore size={14} />
                      <span>Restaurar copia…</span>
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
                onClick={openWelcome}
                aria-label="Ver bienvenida"
                title="Ver la bienvenida"
                className="p-2 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition-colors"
              >
                <CircleHelp size={18} />
              </button>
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
  );
}
