import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Only expose public client-side Firebase Web SDK properties
const publicFirebaseConfig = {
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
  projectId: firebaseConfig.projectId,
  storageBucket: firebaseConfig.storageBucket,
  messagingSenderId: firebaseConfig.messagingSenderId,
  appId: firebaseConfig.appId,
};

const app = getApps().length ? getApp() : initializeApp(publicFirebaseConfig);
export const auth = getAuth(app);
export const firebaseProjectId = firebaseConfig.projectId;

setPersistence(auth, browserLocalPersistence).catch(() => {
  setPersistence(auth, inMemoryPersistence).catch(() => {});
});

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({
  prompt: 'select_account',
});

export interface FormattedAuthError {
  code: string;
  message: string;
  unauthorizedDomain?: string;
}

export function formatFirebaseAuthError(err: unknown): FormattedAuthError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : 'auth/unknown';
  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : 'unknown-domain';

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      unauthorizedDomain: hostname,
      message: `Domain "${hostname}" is not yet authorized in Firebase Authentication for project "${firebaseConfig.projectId}". Add "${hostname}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      message:
        'Google Sign-In popup was blocked by your browser. Allow popups for this site and click Sign In again.',
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'Google Sign-In popup was closed before completing authentication.',
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Network error while contacting Google Authentication. Check your connection and retry.',
    };
  }

  return {
    code,
    message: err instanceof Error ? err.message : 'Google Sign-In failed.',
  };
}
