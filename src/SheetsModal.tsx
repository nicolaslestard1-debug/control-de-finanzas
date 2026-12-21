import { Download, FileSpreadsheet, X } from 'lucide-react';
import type { SheetConfig } from './useGoogleSheets';

// Window to link a Google Sheet, import from it and sync to it. Moved out of App.tsx as it was.
export function SheetsModal({
  sheetConfig,
  customSheetsUrlOrId,
  setCustomSheetsUrlOrId,
  customTabName,
  setCustomTabName,
  importProgress,
  isImportingSheets,
  isSyncingSheets,
  isSavingConfig,
  importFromGoogleSheets,
  handleDisconnectSheets,
  saveSheetsConfigOnly,
  syncToGoogleSheets,
  filteredCount,
  askConfirm,
  onClose,
}: {
  sheetConfig: SheetConfig | null;
  customSheetsUrlOrId: string;
  setCustomSheetsUrlOrId: (value: string) => void;
  customTabName: string;
  setCustomTabName: (value: string) => void;
  importProgress: string | null;
  isImportingSheets: boolean;
  isSyncingSheets: boolean;
  isSavingConfig: boolean;
  importFromGoogleSheets: () => Promise<void> | void;
  handleDisconnectSheets: () => Promise<void> | void;
  saveSheetsConfigOnly: () => Promise<void> | void;
  syncToGoogleSheets: (spreadsheetId?: string, tabName?: string) => Promise<boolean>;
  /** How many movements are on screen (what would be synced). */
  filteredCount: number;
  askConfirm: (options: { title: string; message: string; confirmLabel: string }) => Promise<boolean>;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto overflow-x-hidden shadow-xl border border-zinc-200 dark:border-zinc-800 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="text-emerald-600 dark:text-emerald-400" size={24} />
            <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Configurar Google Sheets</h3>
          </div>
          <button 
            onClick={() => onClose()}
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
              onClick={() => onClose()}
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
                if (filteredCount === 0) {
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
                  onClose();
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
  );
}
