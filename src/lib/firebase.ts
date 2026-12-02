import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  EmailAuthProvider,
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
export { EmailAuthProvider };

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
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      message:
        'Email/Password Sign-In is not yet enabled in Firebase Console. Enable Email/Password under Firebase Console -> Authentication -> Sign-in method.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      code,
      message:
        'An account with this email address already exists (registered via Email/Password or Google Sign-In). Please sign in instead, or use Forgot Password if needed.',
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      code,
      message:
        'Invalid email or TraderXBD application password. Note: if you previously signed up with Google, use "Continue with Google" below.',
    };
  }
  if (code === 'auth/weak-password') {
    return {
      code,
      message:
        'Please choose a stronger application password (at least 8 characters with letters and numbers).',
    };
  }
  if (code === 'auth/invalid-email') {
    return {
      code,
      message: 'Please enter a valid email address.',
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      code,
      message:
        'Too many attempts detected. Please wait a few minutes before trying again.',
    };
  }
  if (code === 'auth/requires-recent-login') {
    return {
      code,
      message:
        'For security, please re-verify your current session before updating credentials.',
    };
  }
  if (code === 'auth/provider-already-linked') {
    return {
      code,
      message: 'An application password is already linked to this account.',
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      message:
        'Google Sign-In popup was blocked by your browser. Allow popups for this site and try again.',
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
      message: 'Network error while contacting authentication service. Check your connection and retry.',
    };
  }

  return {
    code,
    message: err instanceof Error ? err.message : 'Authentication failed.',
  };
}
