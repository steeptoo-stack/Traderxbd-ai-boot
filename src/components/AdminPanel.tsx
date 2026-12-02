import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  History,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { AdminCmsManager } from './AdminCmsManager';

interface AdminStatusResponse {
  configured: boolean;
  mode: 'env' | 'db' | 'unconfigured';
  dbAvailable?: boolean;
}

interface AdminUserRow {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  authProvider: string;
  emailVerified: boolean;
  isSuspended: boolean;
  suspendedReason: string;
  activityStatus: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string;
  lastLoginAt: string;
  stats: {
    totalAnalyses: number;
    callCount: number;
    putCount: number;
    waitCount: number;
    verifiedCount: number;
    correctCount: number;
    lastAnalysisAt: string | null;
  };
}

interface AdminSignalRow {
  id: number;
  userId?: number;
  userFullName?: string;
  userEmail?: string;
  source: string;
  detectedAsset: string;
  marketType: string;
  timeframe: string;
  recommendation: string;
  aiConfidence: number;
  selectedStrategy: string;
  tradeTaken?: string;
  actualOutcome: string;
  createdAt: string;
}

interface AdminOverviewData {
  kpis: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    suspendedUsers: number;
    verifiedUsers: number;
    totalAnalyses: number;
    totalCallSignals: number;
    totalPutSignals: number;
    totalWaitSignals: number;
  };
  users: AdminUserRow[];
  recentSignals: AdminSignalRow[];
}

interface UserActivityDetail {
  user: {
    id: number;
    uid: string;
    fullName: string;
    email: string;
    authProvider: string;
    emailVerified: boolean;
    isSuspended: boolean;
    suspendedReason: string;
    createdAt: string;
    lastLoginAt: string;
  };
  signals: AdminSignalRow[];
}

interface AdminPanelProps {
  onNavigateHome: () => void;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function SignalBadge({ rec }: { rec: string }) {
  if (rec === 'CALL') {
    return (
      <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
        CALL
      </span>
    );
  }
  if (rec === 'PUT') {
    return (
      <span className="rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-300">
        PUT
      </span>
    );
  }
  return (
    <span className="rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
      WAIT
    </span>
  );
}

export function AdminPanel({ onNavigateHome }: AdminPanelProps) {
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState('');

  // Login / First-run setup form
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Monitoring Dashboard state
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'signals' | 'cms'>('users');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Individual user inspector & actions
  const [selectedActivity, setSelectedActivity] = useState<UserActivityDetail | null>(null);
  const [loadingActivityId, setLoadingActivityId] = useState<number | null>(null);
  const [suspendPromptUser, setSuspendPromptUser] = useState<AdminUserRow | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status', { cache: 'no-store' });
      const json = (await res.json()) as AdminStatusResponse;
      setAdminStatus(json);
    } catch {
      setAdminStatus({ configured: true, mode: 'env' });
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const adminFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      if (!adminToken) throw new Error('Super Admin session required.');
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
          Authorization: `Bearer ${adminToken}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setAdminToken(null);
        setOverview(null);
        throw new Error(json.error || 'Super Admin session expired. Please sign in again.');
      }
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [adminToken]
  );

  const loadOverview = useCallback(async () => {
    if (!adminToken) return;
    setLoadingOverview(true);
    setDashboardError(null);
    try {
      const data = (await adminFetch('/api/admin/overview')) as AdminOverviewData;
      setOverview(data);
    } catch (err: unknown) {
      setDashboardError(
        err instanceof Error ? err.message : 'Unable to load monitoring metrics.'
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [adminToken, adminFetch]);

  useEffect(() => {
    if (adminToken) {
      loadOverview();
    }
  }, [adminToken, loadOverview]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Invalid Super Admin credentials.');
      }
      setAdminToken(json.token);
      setAdminUsername(json.username);
      setPasswordInput('');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Admin login failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;
    setAuthError(null);

    if (passwordInput.length < 10) {
      setAuthError('Super Admin password must be at least 10 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to configure Super Admin account.');
      }
      setAdminToken(json.token);
      setAdminUsername(json.username);
      setPasswordInput('');
      setConfirmPasswordInput('');
      await loadStatus();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleInspectUser = async (userId: number) => {
    setLoadingActivityId(userId);
    setDashboardError(null);
    try {
      const data = (await adminFetch(
        `/api/admin/users/${userId}/activity`
      )) as UserActivityDetail;
      setSelectedActivity(data);
    } catch (err: unknown) {
      setDashboardError(
        err instanceof Error ? err.message : 'Failed to load user activity.'
      );
    } finally {
      setLoadingActivityId(null);
    }
  };

  const handleToggleSuspension = async (
    userId: number,
    suspended: boolean,
    reason = ''
  ) => {
    setActionBusyId(userId);
    setDashboardError(null);
    try {
      await adminFetch(`/api/admin/users/${userId}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify({ suspended, reason }),
      });
      setSuspendPromptUser(null);
      setSuspendReason('');
      await loadOverview();
      if (selectedActivity?.user.id === userId) {
        await handleInspectUser(userId);
      }
    } catch (err: unknown) {
      setDashboardError(
        err instanceof Error ? err.message : 'Failed to update suspension status.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteUser = async (userId: number) => {
    setActionBusyId(userId);
    setDashboardError(null);
    try {
      await adminFetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId(null);
      if (selectedActivity?.user.id === userId) {
        setSelectedActivity(null);
      }
      await loadOverview();
    } catch (err: unknown) {
      setDashboardError(
        err instanceof Error ? err.message : 'Failed to delete user account.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const list = overview?.users || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((u) => {
      if (statusFilter !== 'ALL' && u.activityStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [overview, statusFilter, searchQuery]);

  if (!adminToken) {
    const needsBootstrap = adminStatus !== null && !adminStatus.configured;

    return (
      <div className="flex min-h-screen flex-col bg-[#060913] text-slate-100">
        <header className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-violet-400" />
            <span className="font-display text-base font-bold text-white">
              TraderXBD · Super Admin
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-500/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to TraderXBD</span>
          </button>
        </header>

        <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
          <div className="w-full space-y-5 rounded-2xl border border-slate-800/90 bg-[#0B1120] p-7 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/40 bg-violet-500/15 text-violet-300">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-white">
                  {needsBootstrap ? 'Initialize Super Admin' : 'Super Admin Sign In'}
                </h1>
                <p className="text-xs text-slate-400">
                  {needsBootstrap
                    ? 'Claim initial server-side Super Admin access (hashed via scrypt)'
                    : 'Isolated administrative control plane for TraderXBD'}
                </p>
              </div>
            </div>

            {needsBootstrap && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-[11px] leading-relaxed text-sky-200">
                No <code>ADMIN_USERNAME</code> / <code>ADMIN_PASSWORD_HASH</code> environment variables are configured yet. Create your initial Super Admin account now (or set those variables in your server environment).
              </div>
            )}

            <form
              onSubmit={needsBootstrap ? handleAdminBootstrap : handleAdminLogin}
              className="space-y-4"
            >
              <div>
                <label htmlFor="adminUser" className="mb-1 block text-xs font-medium text-slate-300">
                  Super Admin Username
                </label>
                <input
                  id="adminUser"
                  type="text"
                  autoComplete="username"
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="superadmin"
                  className="w-full rounded-xl border border-slate-700 bg-[#060913] px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adminPass" className="mb-1 block text-xs font-medium text-slate-300">
                  Super Admin Password
                </label>
                <div className="relative">
                  <input
                    id="adminPass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={
                      needsBootstrap ? 'Minimum 10 characters' : 'Enter Super Admin password'
                    }
                    className="w-full rounded-xl border border-slate-700 bg-[#060913] py-2.5 pl-3.5 pr-9 text-xs text-slate-100 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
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

              {needsBootstrap && (
                <div>
                  <label htmlFor="adminPassConfirm" className="mb-1 block text-xs font-medium text-slate-300">
                    Confirm Super Admin Password
                  </label>
                  <input
                    id="adminPassConfirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter Super Admin password"
                    className="w-full rounded-xl border border-slate-700 bg-[#060913] px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              )}

              {authError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {authSubmitting
                  ? 'Verifying...'
                  : needsBootstrap
                    ? 'Claim Super Admin & Enter Dashboard'
                    : 'Authenticate Super Admin'}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  const adminSidebarItems = [
    {
      id: 'users' as const,
      label: `User Monitoring (${overview?.users.length ?? 0})`,
      icon: Users,
    },
    {
      id: 'signals' as const,
      label: `Global Signal History (${overview?.recentSignals.length ?? 0})`,
      icon: History,
    },
    {
      id: 'cms' as const,
      label: 'Website Content Management',
      icon: FileText,
    },
  ];

  return (
    <div className="flex min-h-screen bg-[#060913] text-slate-100">
      {/* Super Admin Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[#070B16] p-4 lg:flex">
        <div>
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-violet-500/40 bg-violet-500/15 text-violet-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold text-white">
                TraderXBD Admin
              </div>
              <div className="truncate text-[11px] text-violet-300">
                {adminUsername}
              </div>
            </div>
          </div>

          <nav className="mt-6 space-y-1">
            {adminSidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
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

        <div className="space-y-2 border-t border-slate-800/80 pt-4">
          <button
            type="button"
            onClick={onNavigateHome}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-300 hover:border-sky-500/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>User Terminal</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminToken(null);
              setOverview(null);
              setSelectedActivity(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Admin Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 bg-[#070B16]/80 px-6 py-4">
          <div>
            <div className="font-display text-base font-bold text-white">
              {activeTab === 'cms'
                ? 'TraderXBD · Website Content Management'
                : 'TraderXBD · Super Admin Monitoring'}
            </div>
            <div className="text-[11px] text-slate-400">
              Signed in as <span className="font-semibold text-violet-300">{adminUsername}</span> · Protected Control Plane
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadOverview}
              disabled={loadingOverview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-500/40 lg:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>User Terminal</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminToken(null);
                setOverview(null);
                setSelectedActivity(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 lg:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Mobile Admin Navigation */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-[#070B16] px-4 py-2 lg:hidden">
          {adminSidebarItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                activeTab === item.id
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="mx-auto w-full max-w-[1400px] flex-1 space-y-6 p-6">
          {dashboardError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
              {dashboardError}
            </div>
          )}

          {activeTab === 'cms' && <AdminCmsManager adminFetch={adminFetch} />}

          {/* KPI Cards (shown on Monitoring tabs) */}
          {activeTab !== 'cms' && overview && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Registered Users</span>
                  <Users className="h-4 w-4 text-sky-400" />
                </div>
                <div className="mt-1.5 font-mono text-2xl font-bold text-white">
                  {overview.kpis.totalUsers}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {overview.kpis.verifiedUsers} verified emails
                </div>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Active vs Inactive</span>
                  <UserCheck className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-400">
                  {overview.kpis.activeUsers}{' '}
                  <span className="text-sm font-normal text-slate-500">
                    / {overview.kpis.inactiveUsers} inactive
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Active within last 7 days
                </div>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Suspended Accounts</span>
                  <Ban className="h-4 w-4 text-rose-400" />
                </div>
                <div className="mt-1.5 font-mono text-2xl font-bold text-rose-400">
                  {overview.kpis.suspendedUsers}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Blocked from API &amp; Extension
                </div>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Total AI Chart Analyses</span>
                  <Activity className="h-4 w-4 text-violet-400" />
                </div>
                <div className="mt-1.5 font-mono text-2xl font-bold text-sky-300">
                  {overview.kpis.totalAnalyses}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Across all monitored traders
                </div>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-4">
                <div className="text-xs text-slate-400">Signal Breakdown</div>
                <div className="mt-2 flex items-center gap-3 font-mono text-sm font-bold">
                  <span className="text-emerald-400">
                    {overview.kpis.totalCallSignals} CALL
                  </span>
                  <span className="text-rose-400">
                    {overview.kpis.totalPutSignals} PUT
                  </span>
                  <span className="text-amber-400">
                    {overview.kpis.totalWaitSignals} WAIT
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Strict confluence filtering active
                </div>
              </div>
            </div>
          )}

          {/* User Filter Controls */}
          {activeTab === 'users' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs font-semibold text-slate-300">
                Registered Traders &amp; Activity ({filteredUsers.length})
              </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-1 rounded-xl border border-slate-800 bg-[#0B1120] p-1 text-[11px] font-semibold">
                {(['ALL', 'ACTIVE', 'INACTIVE', 'SUSPENDED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 ${
                      statusFilter === st
                        ? 'bg-violet-500/25 text-violet-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name or email..."
                  className="w-56 rounded-xl border border-slate-700 bg-[#0B1120] py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
            </div>
          )}

        {/* Suspension Reason Modal/Bar */}
        {suspendPromptUser && (
          <div className="rounded-xl border border-amber-500/40 bg-[#0B1120] p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-amber-300">
                  Suspend Account: {suspendPromptUser.fullName} ({suspendPromptUser.email})
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Blocks dashboard, API, WebSocket, and Chrome Extension access immediately.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Optional suspension reason..."
                  className="w-64 rounded-lg border border-slate-700 bg-[#060913] px-3 py-1.5 text-xs text-slate-100"
                />
                <button
                  type="button"
                  disabled={actionBusyId === suspendPromptUser.id}
                  onClick={() =>
                    handleToggleSuspension(suspendPromptUser.id, true, suspendReason)
                  }
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  Confirm Suspend
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSuspendPromptUser(null);
                    setSuspendReason('');
                  }}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* User Monitoring Table */}
        {activeTab === 'users' && (
          <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0B1120]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#070B16] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Email &amp; Firebase UID</th>
                    <th className="px-4 py-3">Auth &amp; Verification</th>
                    <th className="px-4 py-3">Registered</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">AI Scans (C / P / W)</th>
                    <th className="px-4 py-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        {loadingOverview ? 'Loading user accounts...' : 'No matching user accounts found.'}
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-900/40">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-100">{u.email}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                            UID: {u.uid}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-[11px] text-slate-300">{u.authProvider}</div>
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px]">
                            {u.emailVerified ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" /> Verified
                              </span>
                            ) : (
                              <span className="text-amber-400">Pending Email Verification</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
                          {formatDateTime(u.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
                          {formatDateTime(u.lastLoginAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          {u.activityStatus === 'ACTIVE' && (
                            <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              ACTIVE
                            </span>
                          )}
                          {u.activityStatus === 'INACTIVE' && (
                            <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                              INACTIVE
                            </span>
                          )}
                          {u.activityStatus === 'SUSPENDED' && (
                            <span className="rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                              SUSPENDED
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px]">
                          <div className="font-bold text-slate-100">
                            {u.stats.totalAnalyses} scans
                          </div>
                          <div className="text-slate-400">
                            <span className="text-emerald-400">{u.stats.callCount}C</span>
                            {' · '}
                            <span className="text-rose-400">{u.stats.putCount}P</span>
                            {' · '}
                            <span className="text-amber-400">{u.stats.waitCount}W</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={loadingActivityId === u.id}
                              onClick={() => handleInspectUser(u.id)}
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/40"
                            >
                              {loadingActivityId === u.id ? 'Loading...' : 'Activity'}
                            </button>

                            {u.isSuspended ? (
                              <button
                                type="button"
                                disabled={actionBusyId === u.id}
                                onClick={() => handleToggleSuspension(u.id, false)}
                                className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                              >
                                Reactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={actionBusyId === u.id}
                                onClick={() => {
                                  setSuspendPromptUser(u);
                                  setSuspendReason('');
                                }}
                                className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20"
                              >
                                Suspend
                              </button>
                            )}

                            {confirmDeleteId === u.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={actionBusyId === u.id}
                                  onClick={() => handleDeleteUser(u.id)}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Delete ${u.email}`}
                                onClick={() => setConfirmDeleteId(u.id)}
                                className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Individual User Activity Panel */}
        {activeTab !== 'cms' && selectedActivity && (
          <div className="space-y-4 rounded-xl border border-sky-500/35 bg-[#0B1120] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Individual User Activity: {selectedActivity.user.email}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-400">
                  UID: {selectedActivity.user.uid} · Registered{' '}
                  {formatDateTime(selectedActivity.user.createdAt)} · Last Login{' '}
                  {formatDateTime(selectedActivity.user.lastLoginAt)}
                </p>
                {selectedActivity.user.isSuspended && selectedActivity.user.suspendedReason && (
                  <p className="mt-1 text-xs text-rose-300">
                    Suspension reason: {selectedActivity.user.suspendedReason}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedActivity(null)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-slate-500"
              >
                Close Inspector
              </button>
            </div>

            {selectedActivity.signals.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                This user has not run any AI chart analyses yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-4">Time</th>
                      <th className="py-2 pr-4">Asset &amp; Market</th>
                      <th className="py-2 pr-4">TF</th>
                      <th className="py-2 pr-4">Signal</th>
                      <th className="py-2 pr-4">Confidence</th>
                      <th className="py-2 pr-4">Primary Strategy</th>
                      <th className="py-2">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {selectedActivity.signals.map((sig) => (
                      <tr key={sig.id}>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-400">
                          {formatDateTime(sig.createdAt)}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-slate-200">
                          {sig.detectedAsset}{' '}
                          <span className="text-[11px] text-slate-500">({sig.marketType})</span>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-slate-300">{sig.timeframe}</td>
                        <td className="py-2.5 pr-4">
                          <SignalBadge rec={sig.recommendation} />
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-sky-300">
                          {sig.aiConfidence}%
                        </td>
                        <td className="py-2.5 pr-4 text-slate-300">{sig.selectedStrategy}</td>
                        <td className="py-2.5 font-mono text-[11px] text-slate-400">
                          {sig.actualOutcome}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Global Signal History */}
        {activeTab === 'signals' && overview && (
          <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0B1120]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#070B16] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Trader</th>
                    <th className="px-4 py-3">Asset &amp; Market</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Signal</th>
                    <th className="px-4 py-3">Confidence</th>
                    <th className="px-4 py-3">Strategy</th>
                    <th className="px-4 py-3">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {overview.recentSignals.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                        No chart analyses recorded yet.
                      </td>
                    </tr>
                  ) : (
                    overview.recentSignals.map((sig) => (
                      <tr key={sig.id} className="hover:bg-slate-900/40">
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                          {formatDateTime(sig.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-200">{sig.userFullName}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {sig.userEmail}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-200">
                          {sig.detectedAsset}{' '}
                          <span className="text-[11px] text-slate-500">
                            ({sig.marketType} · {sig.timeframe})
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                          {sig.source}
                        </td>
                        <td className="px-4 py-3">
                          <SignalBadge rec={sig.recommendation} />
                        </td>
                        <td className="px-4 py-3 font-mono text-sky-300">
                          {sig.aiConfidence}%
                        </td>
                        <td className="px-4 py-3 text-slate-300">{sig.selectedStrategy}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                          {sig.actualOutcome}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </main>
      </div>
    </div>
  );
}
