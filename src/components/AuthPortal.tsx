import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  type User,
} from 'firebase/auth';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import {
  auth,
  firebaseProjectId,
  formatFirebaseAuthError,
  type FormattedAuthError,
} from '../lib/firebase';
import { useCms } from '../context/CmsContext';

export type AuthMode = 'login' | 'register' | 'forgot';

interface AuthPortalProps {
  onGoogleSignIn: () => Promise<void>;
  signingInGoogle: boolean;
  externalError: FormattedAuthError | null;
  onClearExternalError: () => void;
  onUserAuthenticated: (user: User) => Promise<void>;
}

export function AuthPortal({
  onGoogleSignIn,
  signingInGoogle,
  externalError,
  onClearExternalError,
  onUserAuthenticated,
}: AuthPortalProps) {
  const { t } = useCms();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<FormattedAuthError | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const activeError = localError || externalError;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    setInfoMessage(null);
    onClearExternalError();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setLocalError(null);
    setInfoMessage(null);
    onClearExternalError();

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError({
        code: 'form/invalid-email',
        message: t('notif.invalidEmailError'),
      });
      return;
    }
    if (!password) {
      setLocalError({
        code: 'form/missing-password',
        message: t('notif.missingPassError'),
      });
      return;
    }

    setSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await cred.user.reload();
      await onUserAuthenticated(cred.user);
    } catch (err: unknown) {
      setLocalError(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setLocalError(null);
    setInfoMessage(null);
    onClearExternalError();

    const cleanEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError({
        code: 'form/invalid-email',
        message: t('notif.invalidEmailError'),
      });
      return;
    }
    if (password.length < 8) {
      setLocalError({
        code: 'form/weak-password',
        message: t('notif.weakPassError'),
      });
      return;
    }

    setSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await sendEmailVerification(cred.user);
      await onUserAuthenticated(cred.user);
    } catch (err: unknown) {
      setLocalError(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setLocalError(null);
    setInfoMessage(null);
    onClearExternalError();

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError({
        code: 'form/invalid-email',
        message: t('notif.invalidEmailError'),
      });
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMessage(t('notif.resetEmailSent'));
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      if (formatted.code === 'auth/user-not-found') {
        setInfoMessage(t('notif.resetEmailSent'));
      } else {
        setLocalError(formatted);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6 shadow-2xl">
      <div className="mb-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <img
            src="/src/assets/images/traderxbd_ai_logo_1796213654163.jpg"
            alt="TraderXBD AI BOT"
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-lg border border-sky-500/40 object-cover"
          />
          <div>
            <div className="font-display text-sm font-bold text-white">
              {t('auth.card.title')}
            </div>
            <div className="text-[11px] text-sky-400">
              {t('auth.card.subtitle')}
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-[#060913] p-1 text-xs font-semibold">
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`rounded-lg py-2 transition-colors ${
            mode === 'login'
              ? 'bg-sky-500/20 text-sky-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('auth.tab.login')}
        </button>
        <button
          type="button"
          onClick={() => switchMode('register')}
          className={`rounded-lg py-2 transition-colors ${
            mode === 'register'
              ? 'bg-sky-500/20 text-sky-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('auth.tab.register')}
        </button>
        <button
          type="button"
          onClick={() => switchMode('forgot')}
          className={`rounded-lg py-2 transition-colors ${
            mode === 'forgot'
              ? 'bg-sky-500/20 text-sky-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('auth.tab.forgot')}
        </button>
      </div>

      {mode === 'login' && (
        <form onSubmit={handleLogin} className="space-y-3.5">
          <div>
            <label htmlFor="loginEmail" className="mb-1 block text-xs font-medium text-slate-300">
              {t('auth.login.emailLabel')}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                id="loginEmail"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.login.emailPlaceholder')}
                className="w-full rounded-xl border border-slate-700/90 bg-[#060913] py-2.5 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="loginPassword" className="text-xs font-medium text-slate-300">
                {t('auth.login.passwordLabel')}
              </label>
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-[11px] font-medium text-sky-400 hover:text-sky-300"
              >
                {t('auth.login.forgotLink')}
              </button>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                id="loginPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.login.passwordPlaceholder')}
                className="w-full rounded-xl border border-slate-700/90 bg-[#060913] py-2.5 pl-9 pr-9 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || signingInGoogle}
            className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? t('auth.login.submittingBtn') : t('auth.login.submitBtn')}
          </button>
        </form>
      )}

      {mode === 'register' && (
        <form onSubmit={handleRegister} className="space-y-3.5">
          <div>
            <label htmlFor="regEmail" className="mb-1 block text-xs font-medium text-slate-300">
              {t('auth.register.emailLabel')}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                id="regEmail"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.register.emailPlaceholder')}
                className="w-full rounded-xl border border-slate-700/90 bg-[#060913] py-2.5 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="regPassword" className="mb-1 block text-xs font-medium text-slate-300">
              {t('auth.register.passwordLabel')}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                id="regPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.register.passwordPlaceholder')}
                className="w-full rounded-xl border border-slate-700/90 bg-[#060913] py-2.5 pl-9 pr-9 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || signingInGoogle}
            className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? t('auth.register.submittingBtn') : t('auth.register.submitBtn')}
          </button>
        </form>
      )}

      {mode === 'forgot' && (
        <form onSubmit={handleForgotPassword} className="space-y-3.5">
          <p className="text-xs text-slate-400">
            {t('auth.forgot.description')}
          </p>
          <div>
            <label htmlFor="resetEmail" className="mb-1 block text-xs font-medium text-slate-300">
              {t('auth.forgot.emailLabel')}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                id="resetEmail"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.forgot.emailPlaceholder')}
                className="w-full rounded-xl border border-slate-700/90 bg-[#060913] py-2.5 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? t('auth.forgot.submittingBtn') : t('auth.forgot.submitBtn')}
          </button>
        </form>
      )}

      {/* Optional Google Sign-In Alternative */}
      <div className="my-4 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-800" />
        <span className="text-[10px] font-semibold tracking-wider text-slate-500">
          {t('auth.google.divider')}
        </span>
        <div className="h-px flex-1 bg-slate-800" />
      </div>

      <button
        type="button"
        disabled={signingInGoogle || submitting}
        onClick={onGoogleSignIn}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#060913] py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-500/40 disabled:opacity-60"
      >
        <span>
          {signingInGoogle ? t('auth.google.connectingBtn') : t('auth.google.continueBtn')}
        </span>
      </button>

      {infoMessage && (
        <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {infoMessage}
        </div>
      )}

      {activeError && (
        <div className="mt-4 space-y-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <p className="font-semibold text-rose-300">{activeError.message}</p>
          {activeError.unauthorizedDomain && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(activeError.unauthorizedDomain!)}
                className="rounded-md border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 font-mono text-[11px] text-rose-200 hover:bg-rose-500/25"
              >
                {t('notif.copyDomainBtn', { domain: activeError.unauthorizedDomain })}
              </button>
              <a
                href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`}
                target="_blank"
                rel="noreferrer"
                className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/40"
              >
                {t('notif.openFirebaseBtn')}
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
