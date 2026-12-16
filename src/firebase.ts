import { initializeApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
const isMobileBrowser = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// On phones, the auth helper must live on this site. Safari blocks the
// cross-site hop to *.firebaseapp.com (blank page, then back with no session).
// /__/auth is proxied to Firebase from vercel.json.
const authDomain = !isLocalHost && isMobileBrowser ? hostname : firebaseConfig.authDomain;

const app = initializeApp({
  ...firebaseConfig,
  authDomain,
});
const config = firebaseConfig as { firestoreDatabaseId?: string };

// The on-device cache keeps data readable offline and queues writes until the
// connection is back. Private browsing or old browsers can't open IndexedDB,
// so those fall back to the default in-memory cache.
function createDb(): Firestore {
  try {
    const settings = { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) };
    return config.firestoreDatabaseId
      ? initializeFirestore(app, settings, config.firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    return config.firestoreDatabaseId ? getFirestore(app, config.firestoreDatabaseId) : getFirestore(app);
  }
}

export const db = createDb();

function createAuth() {
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createAuth();
export const googleProvider = new GoogleAuthProvider();
