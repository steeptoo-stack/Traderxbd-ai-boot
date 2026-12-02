import { useEffect, useState } from 'react';
import { sendEmailVerification, type User } from 'firebase/auth';
import { CheckCircle2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { formatFirebaseAuthError } from '../lib/firebase';
import { useCms } from '../context/CmsContext';

interface EmailVerificationGateProps {
  user: User;
  onVerified: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function EmailVerificationGate({
  user,
  onVerified,
  onSignOut,
}: EmailVerificationGateProps) {
  const { t } = useCms();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldownSec]);

  const handleCheckVerified = async () => {
    setChecking(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await user.reload();
      if (user.emailVerified) {
        await user.getIdToken(true);
        await onVerified();
      } else {
        setStatusMsg(t('notif.verifyPending'));
      }
    } catch (err: unknown) {
      setErrorMsg(formatFirebaseAuthError(err).message);
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (cooldownSec > 0 || resending) return;
    setResending(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await sendEmailVerification(user);
      setCooldownSec(60);
      setStatusMsg(t('notif.verifyEmailSent'));
    } catch (err: unknown) {
      setErrorMsg(formatFirebaseAuthError(err).message);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#060913] px-4 py-12 text-slate-100">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-800/90 bg-[#0B1120] p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-sky-500/35 bg-sky-500/15 text-sky-400">
            <MailCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-white">
              {t('auth.verify.title')}
            </h1>
            <p className="text-xs text-slate-400">
              {t('auth.verify.subtitle')}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#060913] p-4 text-xs text-slate-300 space-y-1">
          <div>
            <span className="text-slate-500">{t('auth.verify.emailLabel')} </span>
            <span className="font-mono text-sky-300">{user.email}</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-400">
          {t('auth.verify.description')}
        </p>

        {statusMsg && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200">
            {statusMsg}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheckVerified}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {checking ? t('auth.verify.checkingBtn') : t('auth.verify.checkBtn')}
            </span>
          </button>

          <button
            type="button"
            disabled={resending || cooldownSec > 0}
            onClick={handleResend}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#060913] py-2.5 text-xs font-semibold text-slate-200 hover:border-sky-500/40 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>
              {cooldownSec > 0
                ? t('auth.verify.cooldownLabel', { seconds: cooldownSec })
                : resending
                  ? t('auth.verify.sendingBtn')
                  : t('auth.verify.resendBtn')}
            </span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2 text-xs font-medium text-slate-400 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t('auth.verify.signOutBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
