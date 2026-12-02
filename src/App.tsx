import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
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
  firebaseProjectId,
  formatFirebaseAuthError,
  googleAuthProvider,
  type FormattedAuthError,
} from './lib/firebase';
import { AccuracyPerformanceView } from './components/AccuracyPerformanceView';
import { ExtensionView } from './components/ExtensionView';
import { LiveScannerCard } from './components/LiveScannerCard';
import { SettingsView } from './components/SettingsView';
import { SignalDetailPanel } from './components/SignalDetailPanel';
import { StrategyEngineView } from './components/StrategyEngineView';
import { TradingHistoryTable } from './components/TradingHistoryTable';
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
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<FormattedAuthError | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [downloadingExtension, setDownloadingExtension] = useState(false);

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
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [firebaseUser]
  );

  const loadWorkspaceData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingData(true);
    setBannerError(null);
    try {
      const [meData, sigData] = await Promise.all([
        authedFetch('/api/auth/me'),
        authedFetch('/api/signals'),
      ]);
      if (meData.user?.extensionToken) setExtensionToken(meData.user.extensionToken);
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
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (firebaseUser) {
      loadWorkspaceData();
    } else {
      setSignals([]);
      setSelectedSignalId(null);
      setStats(EMPTY_STATS);
      setExtensionToken('');
    }
  }, [firebaseUser, loadWorkspaceData]);

  // Real-time WebSocket sync for Extension <-> Dashboard updates
  useEffect(() => {
    if (!firebaseUser) return;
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
              // Refresh computed stats from backend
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
  }, [firebaseUser, authedFetch]);

  // Website <-> Chrome Extension messaging bridge
  useEffect(() => {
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
  }, []);

  const handleGoogleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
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

  const selectedSignal =
    signals.find((s) => s.id === selectedSignalId) ?? signals[0] ?? null;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060913] text-slate-300">
        <div className="text-sm font-medium">Initializing TraderXBD Terminal...</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="flex min-h-screen flex-col bg-[#060913] text-slate-100">
        {/* Clean 3-zone Top Bar */}
        <header className="flex items-center justify-between gap-8 border-b border-slate-800/80 px-6 py-4">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            TraderXBD
          </span>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-400 md:flex">
            <span className="whitespace-nowrap">Auto Chart Vision</span>
            <span className="whitespace-nowrap">20-Strategy Engine</span>
            <span className="whitespace-nowrap">OTC Dedicated Mode</span>
            <span className="whitespace-nowrap">Chrome Extension</span>
          </nav>
          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="rounded-lg bg-gradient-to-r from-sky-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing In...' : 'Sign In with Google'}
          </button>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-12">
          <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="text-xs font-semibold tracking-wide text-sky-400">
                TraderXBD · AI BOT
              </div>
              <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl [text-wrap:balance]">
                Institutional Chart Analysis for Your Open Quotex Screen
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-400">
                No manual pair selection. Click the floating TraderXBD AI BOT logo directly on Quotex to capture your active chart, separate OTC from regular markets, evaluate 20 technical strategies, and receive strict CALL, PUT, or WAIT signals backed by PostgreSQL performance tracking.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleGoogleSignIn}
                  className="rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
                >
                  {signingIn ? 'Connecting to Google...' : 'Launch AI Terminal with Google'}
                </button>
                <button
                  type="button"
                  disabled={downloadingExtension}
                  onClick={handleDownloadExtension}
                  className="rounded-xl border border-slate-700 bg-[#0B1120] px-5 py-3 text-sm font-semibold text-slate-200 transition-colors hover:border-sky-500/40 disabled:opacity-60 whitespace-nowrap"
                >
                  {downloadingExtension ? 'Packaging ZIP...' : 'Download Chrome Extension'}
                </button>
              </div>

              <p className="text-xs text-slate-500">
                Desktop Chrome / Brave / Edge required for the extension. Standard Android Chrome does not support desktop extensions; mobile users can sign in and scan chart screenshots directly in the Web Terminal.
              </p>

              {authError && (
                <div className="space-y-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
                  <p className="font-semibold text-rose-300">{authError.message}</p>
                  {authError.unauthorizedDomain && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          navigator.clipboard.writeText(authError.unauthorizedDomain!)
                        }
                        className="rounded-md border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 font-mono text-[11px] text-rose-200 hover:bg-rose-500/25"
                      >
                        Copy Domain: {authError.unauthorizedDomain}
                      </button>
                      <a
                        href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/40"
                      >
                        Open Firebase Authorized Domains
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 pt-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>
                  Never collects Quotex passwords or financial credentials. All trade execution remains 100% under your manual control.
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6">
                <div className="mx-auto aspect-square w-56 overflow-hidden rounded-2xl border border-sky-500/40 bot-glow">
                  <img
                    src="/src/assets/images/traderxbd_ai_logo_1796213654163.jpg"
                    alt="TraderXBD AI BOT"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="mt-6 space-y-2 border-t border-slate-800 pt-4 text-xs text-slate-400">
                  <div className="flex justify-between">
                    <span>Chart Detection</span>
                    <span className="font-semibold text-slate-200">Automatic Visible Tab</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Strategy Engine</span>
                    <span className="font-semibold text-sky-400">20 Independent Confluence</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Filter Policy</span>
                    <span className="font-semibold text-amber-400">Strict WAIT on Conflict</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const navItems: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'current', label: 'Current Analysis', icon: Activity },
    { id: 'strategies', label: 'Strategy Engine', icon: Cpu },
    { id: 'history', label: 'Trading History', icon: History },
    { id: 'performance', label: 'Accuracy Stats', icon: BarChart3 },
    { id: 'extension', label: 'Chrome Extension', icon: Puzzle },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="flex min-h-screen bg-[#060913] text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[#070B16] p-4 lg:flex">
        <div>
          <div className="flex items-center gap-3 px-2 py-2">
            <img
              src="/src/assets/images/traderxbd_ai_logo_1796213654163.jpg"
              alt="TraderXBD"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg border border-sky-500/40 object-cover"
            />
            <div>
              <div className="font-display text-base font-bold leading-none text-white">
                TraderXBD
              </div>
              <div className="mt-1 text-[10px] font-semibold tracking-wider text-sky-400">
                AI BOT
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
            <div className="truncate font-medium text-slate-200">
              {firebaseUser.email}
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  wsConnected ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              <span>{wsConnected ? 'Live Sync Connected' : 'Connecting Sync...'}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-900 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract */}
        <header className="flex items-center justify-between gap-8 border-b border-slate-800/80 bg-[#070B16]/80 px-6 py-3.5">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="font-display text-sm font-bold text-white lg:hidden">
              TraderXBD
            </span>
            <span className="hidden font-medium text-slate-200 lg:inline">
              {navItems.find((n) => n.id === activeSection)?.label}
            </span>
            {selectedSignal && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[220px]">
                  Active Chart: {selectedSignal.detectedAsset} ({selectedSignal.marketType})
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSection('extension')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500/40 whitespace-nowrap shrink-0"
            >
              Extension Setup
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
                  <div className="text-xs text-slate-400">Total Chart Scans</div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-slate-100">
                    {stats.totalAnalyzed}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {stats.callSignals} CALL · {stats.putSignals} PUT · {stats.waitSignals} WAIT
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
                  <div className="text-xs text-slate-400">
                    Verified Prediction Accuracy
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
                    Average AI Confidence
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-sky-400">
                    {stats.totalAnalyzed > 0 ? `${stats.avgAiConfidence}%` : '—'}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Strict Filter Threshold: {settings.minConfidenceThreshold}%
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
                  <div className="text-xs text-slate-400">
                    Floating Extension Status
                  </div>
                  <div className="mt-1.5 text-lg font-bold text-violet-300">
                    {extensionStatus ? 'Active Sync' : 'Ready to Pair'}
                  </div>
                  <div className="mt-1 truncate text-xs text-slate-500">
                    {extensionStatus
                      ? `Last: ${extensionStatus.lastAsset}`
                      : 'Install extension to scan Quotex directly'}
                  </div>
                </div>
              </div>

              {/* Latest Signal Preview */}
              {loadingData ? (
                <div className="rounded-xl border border-slate-800/80 bg-[#0B1120] p-8 text-center text-xs text-slate-400">
                  Loading PostgreSQL trading history...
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
            <SettingsView settings={settings} onSave={handleUpdateSettings} />
          )}
        </main>
      </div>
    </div>
  );
}
