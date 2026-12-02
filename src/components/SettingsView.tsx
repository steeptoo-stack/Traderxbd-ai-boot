import { useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithPopup,
  type User,
} from 'firebase/auth';
import { CheckCircle2, KeyRound, Save, ShieldCheck, User as UserIcon } from 'lucide-react';
import { formatFirebaseAuthError, googleAuthProvider } from '../lib/firebase';
import type { BotSettings } from '../types/trading';
import { useCms } from '../context/CmsContext';

export interface UserProfileSummary {
  fullName: string;
  email: string;
  authProvider: string;
  emailVerified: boolean;
}

interface SettingsViewProps {
  settings: BotSettings;
  onSave: (updates: Partial<BotSettings>) => Promise<void>;
  firebaseUser: User;
  userProfile: UserProfileSummary | null;
  onProfileLinked?: () => Promise<void>;
}

export function SettingsView({
  settings,
  onSave,
  firebaseUser,
  userProfile,
  onProfileLinked,
}: SettingsViewProps) {
  const { t } = useCms();
  const [form, setForm] = useState<BotSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Optional application password linking for Google accounts (single password input)
  const [newAppPass, setNewAppPass] = useState('');
  const [linkingPass, setLinkingPass] = useState(false);
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [linkErr, setLinkErr] = useState<string | null>(null);

  const hasPasswordProvider = firebaseUser.providerData.some(
    (p) => p.providerId === 'password'
  );

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSave(form);
      setSavedMsg(t('notif.settingsSaved'));
      setTimeout(() => setSavedMsg(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleLinkAppPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkErr(null);
    setLinkMsg(null);

    if (!firebaseUser.email) {
      setLinkErr('Account email is unavailable.');
      return;
    }
    if (newAppPass.length < 8) {
      setLinkErr(t('notif.weakPassError'));
      return;
    }

    setLinkingPass(true);
    try {
      const cred = EmailAuthProvider.credential(firebaseUser.email, newAppPass);
      try {
        await linkWithCredential(firebaseUser, cred);
      } catch (innerErr: unknown) {
        const formatted = formatFirebaseAuthError(innerErr);
        if (formatted.code === 'auth/requires-recent-login') {
          await reauthenticateWithPopup(firebaseUser, googleAuthProvider);
          await linkWithCredential(firebaseUser, cred);
        } else {
          throw innerErr;
        }
      }
      await firebaseUser.getIdToken(true);
      if (onProfileLinked) {
        await onProfileLinked();
      }
      setNewAppPass('');
      setLinkMsg(t('notif.passLinked'));
    } catch (err: unknown) {
      setLinkErr(formatFirebaseAuthError(err).message);
    } finally {
      setLinkingPass(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-100">
            {t('profile.settingsHeading')}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {t('profile.settingsDesc')}
          </p>
        </div>

        <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-[#0B1120]">
          <div className="flex items-center justify-between gap-4 p-5">
            <div>
              <div className="text-sm font-semibold text-slate-100">
                {t('profile.botPowerTitle')}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {t('profile.botPowerDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, botEnabled: !p.botEnabled }))}
              className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                form.botEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {form.botEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-5">
            <div>
              <div className="text-sm font-semibold text-slate-100">
                {t('profile.strictFilterTitle')}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {t('profile.strictFilterDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((p) => ({ ...p, strictFilterMode: !p.strictFilterMode }))
              }
              className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                form.strictFilterMode
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              {form.strictFilterMode ? 'Enabled' : 'Relaxed'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-5">
            <div>
              <div className="text-sm font-semibold text-slate-100">
                {t('profile.otcModeTitle')}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {t('profile.otcModeDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((p) => ({ ...p, otcDedicatedMode: !p.otcDedicatedMode }))
              }
              className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                form.otcDedicatedMode
                  ? 'border-violet-500/40 bg-violet-500/15 text-violet-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              {form.otcDedicatedMode ? 'Dedicated OTC' : 'Standard'}
            </button>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between">
              <label htmlFor="minConf" className="text-sm font-semibold text-slate-100">
                {t('profile.confidenceLabel')}
              </label>
              <span className="font-mono text-sm font-bold text-sky-400">
                {form.minConfidenceThreshold}%
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {t('profile.confidenceDesc')}
            </p>
            <input
              id="minConf"
              type="range"
              min={50}
              max={85}
              step={1}
              value={form.minConfidenceThreshold}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  minConfidenceThreshold: Number(e.target.value),
                }))
              }
              className="mt-3 w-full accent-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <label htmlFor="tfHint" className="block text-sm font-semibold text-slate-100">
                {t('profile.timeframeLabel')}
              </label>
              <p className="mt-0.5 text-xs text-slate-400">
                {t('profile.timeframeDesc')}
              </p>
            </div>
            <select
              id="tfHint"
              value={form.preferredTimeframeHint}
              onChange={(e) =>
                setForm((p) => ({ ...p, preferredTimeframeHint: e.target.value }))
              }
              className="rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 font-mono text-xs text-slate-100"
            >
              <option value="AUTO">AUTO (Read from Chart)</option>
              <option value="5s">5s</option>
              <option value="15s">15s</option>
              <option value="30s">30s</option>
              <option value="1m">1m</option>
              <option value="5m">5m</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? t('profile.savingSettingsBtn') : t('profile.saveSettingsBtn')}
          </button>
          {savedMsg && <span className="text-xs font-medium text-emerald-400">{savedMsg}</span>}
        </div>
      </form>

      {/* Account Security Summary */}
      <div className="space-y-4 rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <UserIcon className="h-4 w-4 text-sky-400" />
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                {t('profile.accountSecTitle')}
              </h3>
              <p className="text-xs text-slate-400">
                {userProfile?.email || firebaseUser.email}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                UID: {firebaseUser.uid}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t('profile.verifiedBadge')}
          </span>
        </div>

        {!hasPasswordProvider ? (
          <form onSubmit={handleLinkAppPassword} className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <KeyRound className="h-4 w-4 text-violet-400" />
              <span>{t('profile.linkPassTitle')}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="password"
                minLength={8}
                required
                value={newAppPass}
                onChange={(e) => setNewAppPass(e.target.value)}
                placeholder={t('profile.linkPassPlaceholder')}
                className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#060913] px-3.5 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={linkingPass}
                className="rounded-xl border border-violet-500/40 bg-violet-500/15 px-4 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-60"
              >
                {linkingPass ? t('profile.linkingPassBtn') : t('profile.linkPassBtn')}
              </button>
            </div>
            {linkMsg && <p className="text-xs text-emerald-400">{linkMsg}</p>}
            {linkErr && <p className="text-xs text-rose-300">{linkErr}</p>}
          </form>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>
              Email &amp; Password authentication active ({userProfile?.authProvider || 'password'}).
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
