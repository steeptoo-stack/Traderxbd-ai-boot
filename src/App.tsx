import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  Ban,
  BarChart3,
  Cpu,
  History,
  LayoutDashboard,
  LogOut,
  Puzzle,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  formatFirebaseAuthError,
  googleAuthProvider,
  type FormattedAuthError,
} from './lib/firebase';
import { AccuracyPerformanceView } from './components/AccuracyPerformanceView';
import { AdminPanel } from './components/AdminPanel';
import { AuthPortal } from './components/AuthPortal';
import { EmailVerificationGate } from './components/EmailVerificationGate';
import { ExtensionView } from './components/ExtensionView';
import { LiveScannerCard } from './components/LiveScannerCard';
import { SettingsView, type UserProfileSummary } from './components/SettingsView';
import { SignalDetailPanel } from './components/SignalDetailPanel';
import { StrategyEngineView } from './components/StrategyEngineView';
import { TradingHistoryTable } from './components/TradingHistoryTable';
import { CmsBlocksBanner } from './components/CmsBlocksBanner';
import { useCms } from './context/CmsContext';
import type {
  BotSettings,
  ExtensionStatus,
  PerformanceStats,
  TradingSignal,
} from './types/trading';

type NavSection =
  | 'overview'
  | 'current'
  | 'strategies'
  | 'history'
  | 'performance'
  | 'extension'
  | 'settings';

const EMPTY_STATS: PerformanceStats = {
  totalAnalyzed: 0,
  callSignals: 0,
  putSignals: 0,
  waitSignals: 0,
  correctPredictions: 0,
  incorrectPredictions: 0,
  verifiedCount: 0,
  verifiedTakenCount: 0,
  avgAiConfidence: 0,
  historicalPredictionAccuracy: null,
  verifiedWinningPercentage: null,
  strategyPerformance: [],
  marketTypePerformance: [],
  timeframePerformance: [],
};

const DEFAULT_SETTINGS: BotSettings = {
  botEnabled: true,
  strictFilterMode: true,
  otcDedicatedMode: true,
  minConfidenceThreshold: 65,
  preferredTimeframeHint: 'AUTO',
};

export default function App() {
  const { t, refreshCms } = useCms();
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((nextPath: '/' | '/admin') => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
      if (nextPath === '/') {
        refreshCms();
      }
    }
  }, [refreshCms]);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<FormattedAuthError | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [downloadingExtension, setDownloadingExtension] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfileSummary | null>(null);
  const [suspendedError, setSuspendedError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [signals, setSignals] = useState<TradingSignal[]>([]);
  const [selectedSignalId, setSelectedSignalId] = useState<number | null>(null);
  const [stats, setStats] = useState<PerformanceStats>(EMPTY_STATS);
  const [settings, setSettings] = useState<BotSettings>(DEFAULT_SETTINGS);
  const [extensionToken, setExtensionToken] = useState('');
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus | null>(null);
  const [extensionBridgeDetected, setExtensionBridgeDetected] = useState(false);
  const [extensionBridgePaired, setExtensionBridgePaired] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);

  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  const syncUserProfile = useCallback(async (user: User, fullName?: string) => {
    try {
      const token = await user.getIdToken();
      await fetch('/api/auth/sync-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: fullName || user.displayName || '',
        }),
      });
    } catch {
      // non-fatal during background profile sync
    }
  }, []);

  const authedFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      if (!firebaseUser) throw new Error('Not signed in');
      const token = await firebaseUser.getIdToken();
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.code === 'auth/account-suspended') {
          setSuspendedError(
            json.error || 'Your account has been suspended by an administrator.'
          );
        }
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [firebaseUser]
  );

  const loadWorkspaceData = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    setLoadingData(true);
    setBannerError(null);
    setSuspendedError(null);
    try {
      const [meData, sigData] = await Promise.all([
        authedFetch('/api/auth/me'),
        authedFetch('/api/signals'),
      ]);
      if (meData.user) {
        setUserProfile({
          fullName: meData.user.fullName || firebaseUser.displayName || 'Trader',
          email: meData.user.email || firebaseUser.email || '',
          authProvider: meData.user.authProvider || 'password',
          emailVerified: Boolean(meData.user.emailVerified),
        });
        if (meData.user.extensionToken) {
          setExtensionToken(meData.user.extensionToken);
        }
      }
      if (meData.settings) setSettings(meData.settings);
      if (meData.extensionStatus) setExtensionStatus(meData.extensionStatus);

      const list: TradingSignal[] = sigData.signals || [];
      setSignals(list);
      if (sigData.stats) setStats(sigData.stats);
      if (sigData.extensionStatus) setExtensionStatus(sigData.extensionStatus);
      setSelectedSignalId((prev) => prev ?? (list[0]?.id ?? null));
    } catch (err: unknown) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to load dashboard data.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, authedFetch]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setUserProfile(null);
        setSuspendedError(null);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (isAdminRoute) return;
    if (firebaseUser && firebaseUser.emailVerified) {
      loadWorkspaceData();
    } else if (firebaseUser && !firebaseUser.emailVerified) {
      syncUserProfile(firebaseUser);
    } else {
      setSignals([]);
      setSelectedSignalId(null);
      setStats(EMPTY_STATS);
      setExtensionToken('');
    }
  }, [firebaseUser, isAdminRoute, loadWorkspaceData, syncUserProfile]);

  // Real-time WebSocket sync for Extension <-> Dashboard updates
  useEffect(() => {
    if (isAdminRoute || !firebaseUser || !firebaseUser.emailVerified || suspendedError) {
      return;
    }
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      try {
        const token = await firebaseUser.getIdToken();
        if (!active) return;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'AUTH', token }));
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'AUTH_OK') {
              setWsConnected(true);
              if (msg.extensionStatus) setExtensionStatus(msg.extensionStatus);
            } else if (msg.type === 'SIGNAL_CREATED' && msg.signal) {
              const incoming: TradingSignal = msg.signal;
              setSignals((prev) => {
                if (prev.some((s) => s.id === incoming.id)) return prev;
                return [incoming, ...prev];
              });
              setSelectedSignalId(incoming.id);
              authedFetch('/api/signals')
                .then((d) => {
                  if (d.stats) setStats(d.stats);
                })
                .catch(() => {});
            } else if (msg.type === 'SIGNAL_UPDATED' && msg.signal) {
              const updated: TradingSignal = msg.signal;
              setSignals((prev) =>
                prev.map((s) => (s.id === updated.id ? updated : s))
              );
              authedFetch('/api/signals')
                .then((d) => {
                  if (d.stats) setStats(d.stats);
                })
                .catch(() => {});
            } else if (msg.type === 'EXTENSION_STATUS' && msg.extensionStatus) {
              setExtensionStatus(msg.extensionStatus);
            } else if (msg.type === 'SETTINGS_UPDATED' && msg.settings) {
              setSettings(msg.settings);
            } else if (msg.type === 'CMS_UPDATED') {
              refreshCms();
            }
          } catch {
            // ignore malformed socket frame
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (active) {
            reconnectTimer = setTimeout(connect, 4000);
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();
    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [firebaseUser, isAdminRoute, suspendedError, authedFetch, refreshCms]);

  // Website <-> Chrome Extension messaging bridge
  useEffect(() => {
    if (isAdminRoute) return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || msg.source !== 'traderxbd-extension') return;
      if (msg.type === 'TRADERXBD_PONG_EXTENSION') {
        setExtensionBridgeDetected(true);
        setExtensionBridgePaired(Boolean(msg.paired));
      }
    };
    window.addEventListener('message', onMessage);
    window.postMessage(
      { source: 'traderxbd-web', type: 'TRADERXBD_PING_EXTENSION' },
      window.location.origin
    );
    return () => window.removeEventListener('message', onMessage);
  }, [isAdminRoute]);

  const handleGoogleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await syncUserProfile(cred.user);
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setSuspendedError(null);
    await signOut(auth);
  };

  const handleDownloadExtension = async () => {
    if (downloadingExtension) return;
    setDownloadingExtension(true);
    setBannerError(null);
    try {
      const res = await fetch('/api/extension/download', { cache: 'no-store' });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Extension download failed (${res.status})`);
      }
      const blob = await res.blob();
      if (blob.size < 100) {
        throw new Error('Downloaded extension archive appears empty.');
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'traderxbd-ai-bot-extension.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to download extension ZIP.';
      if (firebaseUser) {
        setBannerError(msg);
      } else {
        setAuthError({ code: 'download/error', message: msg });
      }
    } finally {
      setDownloadingExtension(false);
    }
  };

  const handlePairExtension = async () => {
    if (!extensionBridgeDetected) {
      throw new Error('Chrome Extension bridge not detected on this tab.');
    }
    if (!extensionToken) {
      throw new Error('Extension Sync Key is not loaded yet.');
    }
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        window.removeEventListener('message', handleReply);
        reject(new Error('Extension pairing timed out. Reload the extension and refresh this page.'));
      }, 6000);

      function handleReply(event: MessageEvent) {
        if (event.source !== window || event.origin !== window.location.origin) return;
        const msg = event.data;
        if (msg?.source === 'traderxbd-extension' && msg?.type === 'TRADERXBD_PAIR_RESULT') {
          clearTimeout(timeout);
          window.removeEventListener('message', handleReply);
          if (msg.ok) {
            setExtensionBridgePaired(true);
            resolve();
          } else {
            reject(new Error(msg.error || 'Extension pairing rejected.'));
          }
        }
      }

      window.addEventListener('message', handleReply);
      window.postMessage(
        {
          source: 'traderxbd-web',
          type: 'TRADERXBD_PAIR_EXTENSION',
          backendUrl: window.location.origin,
          extensionKey: extensionToken,
          botEnabled: settings.botEnabled,
        },
        window.location.origin
      );
    });
  };

  const handleAnalyzeImage = useCallback(
    async (
      imageBase64: string,
      mimeType: string,
      source: 'screen_capture' | 'screenshot_upload'
    ) => {
      setAnalyzing(true);
      setBannerError(null);
      try {
        const data = await authedFetch('/api/analyze', {
          method: 'POST',
          body: JSON.stringify({ imageBase64, mimeType, source }),
        });
        const newSig: TradingSignal = data.signal;
        setSignals((prev) => {
          if (prev.some((s) => s.id === newSig.id)) return prev;
          return [newSig, ...prev];
        });
        setSelectedSignalId(newSig.id);
        setActiveSection('current');

        const refreshed = await authedFetch('/api/signals');
        if (refreshed.stats) setStats(refreshed.stats);
      } catch (err: unknown) {
        setBannerError(
          err instanceof Error ? err.message : 'Chart analysis failed.'
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [authedFetch]
  );

  const handleVerifySignal = async (
    signalId: number,
    payload: {
      tradeTaken?: 'TAKEN' | 'NOT_TAKEN';
      actualOutcome?: 'CORRECT' | 'INCORRECT';
    }
  ) => {
    setVerifyingId(signalId);
    setBannerError(null);
    try {
      const data = await authedFetch(`/api/signals/${signalId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (data.signal) {
        setSignals((prev) =>
          prev.map((s) => (s.id === data.signal.id ? data.signal : s))
        );
      }
      if (data.stats) setStats(data.stats);
    } catch (err: unknown) {
      setBannerError(
        err instanceof Error ? err.message : 'Verification failed.'
      );
    } finally {
      setVerifyingId(null);
    }
  };

  const handleDeleteSignal = async (signalId: number) => {
    try {
      await authedFetch(`/api/signals/${signalId}`, { method: 'DELETE' });
      const remaining = signals.filter((s) => s.id !== signalId);
      setSignals(remaining);
      if (selectedSignalId === signalId) {
        setSelectedSignalId(remaining[0]?.id ?? null);
      }
      const refreshed = await authedFetch('/api/signals');
      if (refreshed.stats) setStats(refreshed.stats);
    } catch (err: unknown) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to delete signal.'
      );
    }
  };

  const handleUpdateSettings = async (updates: Partial<BotSettings>) => {
    const data = await authedFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    if (data.settings) {
      setSettings(data.settings);
      window.postMessage(
        {
          source: 'traderxbd-web',
          type: 'TRADERXBD_SYNC_BOT_STATE',
          botEnabled: data.settings.botEnabled,
        },
        window.location.origin
      );
    }
  };

  const handleRegenerateKey = async () => {
    const data = await authedFetch('/api/auth/regenerate-key', {
      method: 'POST',
    });
    if (data.extensionToken) setExtensionToken(data.extensionToken);
  };

  // Dedicated isolated Super Admin route at /admin
  if (isAdminRoute) {
    return <AdminPanel onNavigateHome={() => navigateTo('/')} />;
  }

  const selectedSignal =
    signals.find((s) => s.id === selectedSignalId) ?? signals[0] ?? null;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060913] text-slate-300">
        <div className="text-sm font-medium">{t('dashboard.initText')}</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="flex min-h-screen flex-col bg-[#060913] text-slate-100">
        {/* Clean 3-zone Top Bar */}
        <header className="flex items-center justify-between gap-8 border-b border-slate-800/80 px-6 py-4">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            {t('brand.name')}
          </span>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-400 md:flex">
            <span className="whitespace-nowrap">{t('home.topNav.vision')}</span>
            <span className="whitespace-nowrap">{t('home.topNav.strategies')}</span>
            <span className="whitespace-nowrap">{t('home.topNav.otc')}</span>
            <span className="whitespace-nowrap">{t('home.topNav.extension')}</span>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('/admin')}
              className="rounded-lg border border-slate-800 bg-[#0B1120] px-3 py-2 text-xs font-medium text-slate-400 hover:border-violet-500/40 hover:text-violet-300 whitespace-nowrap"
            >
              {t('home.topNav.adminBtn')}
            </button>
            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="rounded-lg bg-gradient-to-r from-sky-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
            >
              {signingIn ? t('home.topNav.googleConnecting') : t('home.topNav.googleBtn')}
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-8 px-6 py-10">
          <CmsBlocksBanner page="Homepage" />

          <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="text-xs font-semibold tracking-wide text-sky-400">
                {t('home.hero.badge')}
              </div>
              <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl [text-wrap:balance]">
                {t('home.hero.heading')}
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-400">
                {t('home.hero.description')}
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={downloadingExtension}
                  onClick={handleDownloadExtension}
                  className="rounded-xl border border-slate-700 bg-[#0B1120] px-5 py-3 text-sm font-semibold text-slate-200 transition-colors hover:border-sky-500/40 disabled:opacity-60 whitespace-nowrap"
                >
                  {downloadingExtension
                    ? t('home.hero.downloadingExtBtn')
                    : t('home.hero.downloadExtBtn')}
                </button>
              </div>

              <div className="grid max-w-xl grid-cols-1 gap-2 rounded-xl border border-slate-800/80 bg-[#0B1120]/70 p-4 text-xs text-slate-400 sm:grid-cols-3">
                <div>
                  <div className="text-[11px] text-slate-500">{t('home.hero.cap1Label')}</div>
                  <div className="mt-0.5 font-semibold text-slate-200">
                    {t('home.hero.cap1Value')}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">{t('home.hero.cap2Label')}</div>
                  <div className="mt-0.5 font-semibold text-sky-400">
                    {t('home.hero.cap2Value')}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">{t('home.hero.cap3Label')}</div>
                  <div className="mt-0.5 font-semibold text-amber-400">
                    {t('home.hero.cap3Value')}
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                {t('home.hero.desktopNote')}
              </p>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{t('home.hero.securityNote')}</span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <AuthPortal
                onGoogleSignIn={handleGoogleSignIn}
                signingInGoogle={signingIn}
                externalError={authError}
                onClearExternalError={() => setAuthError(null)}
                onUserAuthenticated={async (user) => {
                  await syncUserProfile(user);
                  if (user.emailVerified) {
                    await loadWorkspaceData();
                  }
                }}
              />
            </div>
          </div>
        </main>

        <footer className="border-t border-slate-800/80 bg-[#070B16]/80 px-6 py-5 text-xs text-slate-500">
          <div className="mx-auto max-w-6xl space-y-3">
            <CmsBlocksBanner page="Footer" />
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <p className="max-w-3xl leading-relaxed">{t('footer.disclaimerText')}</p>
              <span className="shrink-0 font-medium text-slate-400">
                {t('footer.copyrightText')}
              </span>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // Enforce email verification before granting full access to AI BOT
  if (!firebaseUser.emailVerified) {
    return (
      <EmailVerificationGate
        user={firebaseUser}
        onVerified={async () => {
          await syncUserProfile(firebaseUser);
          setFirebaseUser(auth.currentUser);
          await loadWorkspaceData();
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  // Block suspended accounts immediately
  if (suspendedError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060913] px-4 text-slate-100">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-500/40 bg-[#0B1120] p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
            <Ban className="h-6 w-6" />
          </div>
          <h1 className="font-display text-lg font-bold text-white">
            {t('profile.suspendedTitle')}
          </h1>
          <p className="text-xs leading-relaxed text-rose-200">{suspendedError}</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full rounded-xl border border-slate-700 bg-[#060913] py-2.5 text-xs font-semibold text-slate-200 hover:border-rose-500/40"
          >
            {t('profile.signOutBtn')}
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: t('nav.overview'), icon: LayoutDashboard },
    { id: 'current', label: t('nav.current'), icon: Activity },
    { id: 'strategies', label: t('nav.strategies'), icon: Cpu },
    { id: 'history', label: t('nav.history'), icon: History },
    { id: 'performance', label: t('nav.performance'), icon: BarChart3 },
    { id: 'extension', label: t('nav.extension'), icon: Puzzle },
    { id: 'settings', label: t('nav.settings'), icon: Settings },
  ];

  const displayEmail = userProfile?.email || firebaseUser.email || '';

  return (
    <div className="flex min-h-screen bg-[#060913] text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[#070B16] p-4 lg:flex">
        <div>
          <div className="flex items-center gap-3 px-2 py-2">
            <img
              src="/src/assets/images/traderxbd_ai_logo_1796213654163.jpg"
              alt={t('brand.name')}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg border border-sky-500/40 object-cover"
            />
            <div>
              <div className="font-display text-base font-bold leading-none text-white">
                {t('brand.name')}
              </div>
              <div className="mt-1 text-[10px] font-semibold tracking-wider text-sky-400">
                {t('brand.subtitle')}
              </div>
            </div>
          </div>

          <nav className="mt-6 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-500/15 text-sky-300'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-800/80 pt-4">
          <div className="px-2 text-[11px] text-slate-400">
            <div className="truncate font-medium text-slate-200">{displayEmail}</div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  wsConnected ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              <span>{wsConnected ? t('nav.syncConnected') : t('nav.syncConnecting')}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-900 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t('profile.signOutBtn')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract */}
        <header className="flex items-center justify-between gap-8 border-b border-slate-800/80 bg-[#070B16]/80 px-6 py-3.5">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="font-display text-sm font-bold text-white lg:hidden">
              {t('brand.name')}
            </span>
            <span className="hidden font-medium text-slate-200 lg:inline">
              {navItems.find((n) => n.id === activeSection)?.label}
            </span>
            {selectedSignal && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[220px]">
                  {t('nav.topBarActiveChartPrefix')} {selectedSignal.detectedAsset} ({selectedSignal.marketType})
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-3 py-1.5 text-xs text-slate-300 hover:border-sky-500/40 sm:inline-flex"
            >
              <span className="max-w-[180px] truncate font-medium text-white">
                {displayEmail}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('extension')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500/40 whitespace-nowrap shrink-0"
            >
              {t('nav.topBarExtBtn')}
            </button>
          </div>
        </header>

        {/* Mobile Navigation Bar */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-800/80 bg-[#070B16] px-4 py-2 lg:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeSection === item.id
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="mx-auto w-full max-w-[1380px] flex-1 space-y-6 p-6">
          {bannerError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
              {bannerError}
            </div>
          )}

          {activeSection === 'overview' && (
            <div className="space-y-6">
              <CmsBlocksBanner page="AI Dashboard" />

              <LiveScannerCard
                settings={settings}
                extensionStatus={extensionStatus}
                analyzing={analyzing}
                onAnalyzeImage={handleAnalyzeImage}
                onToggleBot={(enabled) =>
                  handleUpdateSettings({ botEnabled: enabled })
                }
              />

              {/* 4-Column KPI Row */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
                  <div className="text-xs text-slate-400">
                    {t('dashboard.kpi.scansTitle')}
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-slate-100">
                    {stats.totalAnalyzed}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {stats.callSignals} CALL · {stats.putSignals} PUT · {stats.waitSignals} WAIT
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
                  <div className="text-xs text-slate-400">
                    {t('dashboard.kpi.accuracyTitle')}
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-400">
                    {stats.historicalPredictionAccuracy !== null
                      ? `${stats.historicalPredictionAccuracy}%`
                      : '—'}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {stats.correctPredictions}W / {stats.incorrectPredictions}L ({stats.verifiedCount} verified)
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
                  <div className="text-xs text-slate-400">
                    {t('dashboard.kpi.confidenceTitle')}
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-sky-400">
                    {stats.totalAnalyzed > 0 ? `${stats.avgAiConfidence}%` : '—'}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {t('dashboard.kpi.thresholdPrefix', {
                      threshold: settings.minConfidenceThreshold,
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
                  <div className="text-xs text-slate-400">
                    {t('dashboard.kpi.extStatusTitle')}
                  </div>
                  <div className="mt-1.5 text-lg font-bold text-violet-300">
                    {extensionStatus ? t('dashboard.kpi.extActive') : t('dashboard.kpi.extReady')}
                  </div>
                  <div className="mt-1 truncate text-xs text-slate-500">
                    {extensionStatus
                      ? `${t('dashboard.kpi.extLastPrefix')} ${extensionStatus.lastAsset}`
                      : t('dashboard.kpi.extPrompt')}
                  </div>
                </div>
              </div>

              {/* Latest Signal Preview */}
              {loadingData ? (
                <div className="rounded-xl border border-slate-800/80 bg-[#0B1120] p-8 text-center text-xs text-slate-400">
                  {t('dashboard.loadingText')}
                </div>
              ) : (
                <SignalDetailPanel
                  signal={selectedSignal}
                  onVerify={handleVerifySignal}
                  verifyingId={verifyingId}
                />
              )}
            </div>
          )}

          {activeSection === 'current' && (
            <div className="space-y-6">
              <LiveScannerCard
                settings={settings}
                extensionStatus={extensionStatus}
                analyzing={analyzing}
                onAnalyzeImage={handleAnalyzeImage}
                onToggleBot={(enabled) =>
                  handleUpdateSettings({ botEnabled: enabled })
                }
              />
              <SignalDetailPanel
                signal={selectedSignal}
                onVerify={handleVerifySignal}
                verifyingId={verifyingId}
              />
            </div>
          )}

          {activeSection === 'strategies' && (
            <StrategyEngineView
              activeBreakdown={selectedSignal?.strategyBreakdown ?? null}
              strategyPerformance={stats.strategyPerformance}
              selectedStrategy={selectedSignal?.selectedStrategy ?? null}
            />
          )}

          {activeSection === 'history' && (
            <TradingHistoryTable
              signals={signals}
              selectedSignalId={selectedSignalId}
              onSelectSignal={(sig) => {
                setSelectedSignalId(sig.id);
                setActiveSection('current');
              }}
              onVerify={handleVerifySignal}
              onDelete={handleDeleteSignal}
            />
          )}

          {activeSection === 'performance' && (
            <AccuracyPerformanceView stats={stats} />
          )}

          {activeSection === 'extension' && (
            <ExtensionView
              extensionToken={extensionToken}
              extensionStatus={extensionStatus}
              extensionBridgeDetected={extensionBridgeDetected}
              extensionBridgePaired={extensionBridgePaired}
              onRegenerateKey={handleRegenerateKey}
              onPairExtension={handlePairExtension}
              onDownloadExtension={handleDownloadExtension}
              downloadingExtension={downloadingExtension}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={settings}
              onSave={handleUpdateSettings}
              firebaseUser={firebaseUser}
              userProfile={userProfile}
              onProfileLinked={loadWorkspaceData}
            />
          )}
        </main>

        <footer className="border-t border-slate-800/80 bg-[#070B16]/70 px-6 py-4 text-xs text-slate-500">
          <div className="mx-auto max-w-[1380px] space-y-2.5">
            <CmsBlocksBanner page="Footer" />
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <p className="max-w-3xl leading-relaxed">{t('footer.disclaimerText')}</p>
              <span className="shrink-0 font-medium text-slate-400">
                {t('footer.copyrightText')}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
