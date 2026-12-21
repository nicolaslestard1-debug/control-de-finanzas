import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { localIsoDate } from './dates';
import type { Transaction, TransactionType } from './categories';

export type SheetConfig = { id: string; url: string; lastSynced: string | null; customTabName?: string };

// Everything about the Google Sheets link: the saved settings, the pop-up to connect,
// importing from a sheet and syncing to it. Moved out of App.tsx as it was.
export function useGoogleSheets({
  user,
  transactions,
  getFilteredTransactions,
  googleAccessToken,
  setGoogleAccessToken,
  showToast,
  askConfirm,
}: {
  user: User | null;
  transactions: Transaction[];
  /** The movements of the period on screen (what gets sent to the sheet). Read when syncing. */
  getFilteredTransactions: () => Transaction[];
  googleAccessToken: string | null;
  setGoogleAccessToken: (token: string | null) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  askConfirm: (options: { title: string; message: string; confirmLabel: string }) => Promise<boolean>;
}) {
  const [sheetConfig, setSheetConfig] = useState<SheetConfig | null>(null);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isImportingSheets, setIsImportingSheets] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [sheetsSyncError, setSheetsSyncError] = useState<string | null>(null);
  const [showSheetsModal, setShowSheetsModal] = useState(false);
  const [customSheetsUrlOrId, setCustomSheetsUrlOrId] = useState('');
  const [customTabName, setCustomTabName] = useState('Control de Finanzas');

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
        // La planilla no trae los dólares: si el ahorro ya los tenía anotados, se conservan.
        const dollars = txType === 'saving' ? transactions.find((t) => t.id === txId)?.usd : undefined;
        await setDoc(doc(db, txPath), {
          ...(dollars ? { usd: dollars } : {}),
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
      const sortedTransactions = [...getFilteredTransactions()].sort((a, b) => {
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

  return {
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
  };
}
