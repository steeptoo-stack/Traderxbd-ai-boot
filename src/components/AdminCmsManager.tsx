import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  History,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  CMS_BLOCK_PAGES,
  CMS_PAGES,
  type CmsBlockPage,
} from '../lib/cms-catalog';
import { useCms } from '../context/CmsContext';

interface AdminCmsItem {
  contentId: string;
  contentKey: string;
  page: string;
  section: string;
  label: string;
  multiline: boolean;
  defaultValue: string;
  draftText: string;
  publishedText: string;
  hasUnpublishedChanges: boolean;
  updatedBy: string;
  updatedAt: string | null;
  publishedAt: string | null;
}

interface AdminCmsBlock {
  id: number;
  title: string;
  body: string;
  page: string;
  tone: string;
  isPublished: boolean;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

interface AdminCmsAuditLog {
  id: number;
  adminUsername: string;
  action: string;
  contentKey: string;
  previousValue: string;
  newValue: string;
  createdAt: string;
}

interface AdminCmsState {
  items: AdminCmsItem[];
  pendingCount: number;
  blocks: AdminCmsBlock[];
  auditLogs: AdminCmsAuditLog[];
}

interface CmsVersionRow {
  id: number;
  contentKey: string;
  page: string;
  section: string;
  textValue: string;
  versionKind: string;
  createdBy: string;
  createdAt: string;
}

interface AdminCmsManagerProps {
  adminFetch: (url: string, options?: RequestInit) => Promise<any>;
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

export function AdminCmsManager({ adminFetch }: AdminCmsManagerProps) {
  const { refreshCms } = useCms();

  const [state, setState] = useState<AdminCmsState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<'editor' | 'blocks' | 'audit'>('editor');
  const [selectedPage, setSelectedPage] = useState<string>('ALL');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [onlyCustomized, setOnlyCustomized] = useState(false);

  // Local editable buffer keyed by contentKey
  const [localEdits, setLocalEdits] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Preview Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPage, setPreviewPage] = useState<'Homepage' | 'Login & Registration' | 'AI Dashboard' | 'Footer'>('Homepage');

  // Version History Modal
  const [historyItem, setHistoryItem] = useState<AdminCmsItem | null>(null);
  const [versions, setVersions] = useState<CmsVersionRow[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  // Optional Content Blocks Form
  const [newBlockTitle, setNewBlockTitle] = useState('');
  const [newBlockBody, setNewBlockBody] = useState('');
  const [newBlockPage, setNewBlockPage] = useState<CmsBlockPage>('Homepage');
  const [newBlockTone, setNewBlockTone] = useState<'info' | 'success' | 'warning'>('info');
  const [newBlockPublish, setNewBlockPublish] = useState(true);
  const [blockBusy, setBlockBusy] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState<number | null>(null);
  const [editBlockTitle, setEditBlockTitle] = useState('');
  const [editBlockBody, setEditBlockBody] = useState('');
  const [editBlockPage, setEditBlockPage] = useState<CmsBlockPage>('Homepage');
  const [editBlockTone, setEditBlockTone] = useState<'info' | 'success' | 'warning'>('info');

  const notifyLiveCms = useCallback(async () => {
    await refreshCms();
    window.dispatchEvent(new Event('traderxbd:cms-updated'));
  }, [refreshCms]);

  const loadCmsState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = (await adminFetch('/api/admin/cms')) as AdminCmsState;
      setState(data);
      const nextBuffer: Record<string, string> = {};
      for (const item of data.items) {
        nextBuffer[item.contentKey] = item.draftText;
      }
      setLocalEdits(nextBuffer);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load CMS content.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    loadCmsState();
  }, [loadCmsState]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 4000);
  };

  // Sections available for the selected page filter
  const availableSections = useMemo(() => {
    if (!state) return [];
    const set = new Set<string>();
    for (const item of state.items) {
      if (selectedPage === 'ALL' || item.page === selectedPage) {
        set.add(item.section);
      }
    }
    return Array.from(set);
  }, [state, selectedPage]);

  useEffect(() => {
    if (selectedSection !== 'ALL' && !availableSections.includes(selectedSection)) {
      setSelectedSection('ALL');
    }
  }, [availableSections, selectedSection]);

  const unsavedDirtyItems = useMemo(() => {
    if (!state) return [];
    return state.items.filter((item) => {
      const current = localEdits[item.contentKey];
      return typeof current === 'string' && current !== item.draftText;
    });
  }, [state, localEdits]);

  const filteredItems = useMemo(() => {
    if (!state) return [];
    const q = searchQuery.trim().toLowerCase();
    return state.items.filter((item) => {
      if (selectedPage !== 'ALL' && item.page !== selectedPage) return false;
      if (selectedSection !== 'ALL' && item.section !== selectedSection) return false;

      const currentVal = localEdits[item.contentKey] ?? item.draftText;
      const isUnsaved = currentVal !== item.draftText;
      if (onlyPending && !item.hasUnpublishedChanges && !isUnsaved) return false;
      if (
        onlyCustomized &&
        currentVal === item.defaultValue &&
        item.publishedText === item.defaultValue
      ) {
        return false;
      }

      if (!q) return true;
      return (
        item.contentId.toLowerCase().includes(q) ||
        item.contentKey.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        item.page.toLowerCase().includes(q) ||
        currentVal.toLowerCase().includes(q) ||
        item.publishedText.toLowerCase().includes(q)
      );
    });
  }, [
    state,
    selectedPage,
    selectedSection,
    searchQuery,
    onlyPending,
    onlyCustomized,
    localEdits,
  ]);

  // Helper map for live Preview Drafts modal
  const previewValueMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (!state) return map;
    for (const item of state.items) {
      map[item.contentKey] = localEdits[item.contentKey] ?? item.draftText;
    }
    return map;
  }, [state, localEdits]);

  const handleSaveSingle = async (item: AdminCmsItem, publishNow: boolean) => {
    const nextText = localEdits[item.contentKey] ?? item.draftText;
    setBusyKey(item.contentKey);
    setError(null);
    try {
      await adminFetch('/api/admin/cms/item', {
        method: 'PUT',
        body: JSON.stringify({
          contentKey: item.contentKey,
          draftText: nextText,
          publishNow,
        }),
      });
      await loadCmsState();
      if (publishNow) {
        await notifyLiveCms();
        showToast(`${item.contentId} (${item.label}) saved and published live.`);
      } else {
        showToast(`${item.contentId} saved as draft. Click Publish when ready.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkSave = async (publishNow: boolean) => {
    if (!state) return;
    setBulkBusy(true);
    setError(null);
    try {
      if (unsavedDirtyItems.length > 0) {
        const entries = unsavedDirtyItems.map((it) => ({
          contentKey: it.contentKey,
          draftText: localEdits[it.contentKey] ?? it.draftText,
        }));
        await adminFetch('/api/admin/cms/bulk', {
          method: 'PUT',
          body: JSON.stringify({ items: entries, publishNow }),
        });
      }
      if (publishNow) {
        await adminFetch('/api/admin/cms/publish', {
          method: 'POST',
          body: JSON.stringify({}),
        });
        await notifyLiveCms();
        showToast('All pending drafts and edits have been published to the live website.');
      } else {
        showToast(`Saved ${unsavedDirtyItems.length} draft change(s).`);
      }
      await loadCmsState();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handlePublishAllPending = async () => {
    setBulkBusy(true);
    setError(null);
    try {
      if (unsavedDirtyItems.length > 0) {
        await adminFetch('/api/admin/cms/bulk', {
          method: 'PUT',
          body: JSON.stringify({
            items: unsavedDirtyItems.map((it) => ({
              contentKey: it.contentKey,
              draftText: localEdits[it.contentKey] ?? it.draftText,
            })),
            publishNow: true,
          }),
        });
      }
      const res = await adminFetch('/api/admin/cms/publish', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadCmsState();
      await notifyLiveCms();
      showToast(
        `Published ${res.publishedCount + unsavedDirtyItems.length} change(s) to live site.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to publish changes.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleResetItem = async (item: AdminCmsItem) => {
    setBusyKey(item.contentKey);
    setError(null);
    try {
      await adminFetch('/api/admin/cms/reset', {
        method: 'POST',
        body: JSON.stringify({ contentKey: item.contentKey, publishNow: true }),
      });
      await loadCmsState();
      await notifyLiveCms();
      showToast(`${item.contentId} reset to original default text.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reset content item.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleOpenHistory = async (item: AdminCmsItem) => {
    setHistoryItem(item);
    setVersions([]);
    setLoadingVersions(true);
    try {
      const data = await adminFetch(
        `/api/admin/cms/versions/${encodeURIComponent(item.contentKey)}`
      );
      setVersions(data.versions || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load version history.');
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleRestoreVersion = async (versionId: number, publishNow: boolean) => {
    setRestoringId(versionId);
    setError(null);
    try {
      await adminFetch('/api/admin/cms/restore', {
        method: 'POST',
        body: JSON.stringify({ versionId, publishNow }),
      });
      await loadCmsState();
      if (publishNow) {
        await notifyLiveCms();
      }
      if (historyItem) {
        const refreshed = await adminFetch(
          `/api/admin/cms/versions/${encodeURIComponent(historyItem.contentKey)}`
        );
        setVersions(refreshed.versions || []);
      }
      showToast(
        publishNow
          ? 'Version restored and published live.'
          : 'Version restored to draft.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to restore version.');
    } finally {
      setRestoringId(null);
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockBusy) return;
    setBlockBusy(true);
    setError(null);
    try {
      await adminFetch('/api/admin/cms/blocks', {
        method: 'POST',
        body: JSON.stringify({
          title: newBlockTitle,
          body: newBlockBody,
          page: newBlockPage,
          tone: newBlockTone,
          isPublished: newBlockPublish,
        }),
      });
      setNewBlockTitle('');
      setNewBlockBody('');
      await loadCmsState();
      if (newBlockPublish) await notifyLiveCms();
      showToast('Custom content block created.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create block.');
    } finally {
      setBlockBusy(false);
    }
  };

  const handleToggleBlockPublish = async (block: AdminCmsBlock) => {
    setBlockBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/cms/blocks/${block.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !block.isPublished }),
      });
      await loadCmsState();
      await notifyLiveCms();
      showToast(
        !block.isPublished
          ? `Block "${block.title}" published live.`
          : `Block "${block.title}" moved to draft.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to toggle block.');
    } finally {
      setBlockBusy(false);
    }
  };

  const handleSaveBlockEdit = async (blockId: number) => {
    setBlockBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/cms/blocks/${blockId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editBlockTitle,
          body: editBlockBody,
          page: editBlockPage,
          tone: editBlockTone,
        }),
      });
      setEditingBlockId(null);
      await loadCmsState();
      await notifyLiveCms();
      showToast('Content block updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update block.');
    } finally {
      setBlockBusy(false);
    }
  };

  const handleDeleteBlock = async (blockId: number) => {
    setBlockBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/cms/blocks/${blockId}`, { method: 'DELETE' });
      await loadCmsState();
      await notifyLiveCms();
      showToast('Content block removed.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete block.');
    } finally {
      setBlockBusy(false);
    }
  };

  const pageCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: state?.items.length ?? 0 };
    for (const item of state?.items || []) {
      counts[item.page] = (counts[item.page] || 0) + 1;
    }
    return counts;
  }, [state]);

  return (
    <div className="space-y-6">
      {/* Header & Top Publishing Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-300">
            <FileText className="h-4 w-4" />
            <span>Website Content Management System (CMS)</span>
          </div>
          <h2 className="mt-1 font-display text-xl font-bold text-white">
            Live Website Text, Sections &amp; Optional Blocks
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
            Edit headings, descriptions, form labels, placeholders, buttons, menus, alerts, and footer copy without touching code. Save drafts first to preview changes, or publish directly to update the live site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview Drafts</span>
          </button>

          {unsavedDirtyItems.length > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkSave(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save All Drafts ({unsavedDirtyItems.length})</span>
            </button>
          )}

          <button
            type="button"
            disabled={bulkBusy || ((state?.pendingCount ?? 0) === 0 && unsavedDirtyItems.length === 0)}
            onClick={handlePublishAllPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              Publish All ({(state?.pendingCount ?? 0) + unsavedDirtyItems.length})
            </span>
          </button>

          <button
            type="button"
            onClick={loadCmsState}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:border-sky-500/40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Reload</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* CMS Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-xl border border-slate-800 bg-[#0B1120] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab('editor')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 ${
              subTab === 'editor'
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Editable Content ({state?.items.length ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('blocks')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 ${
              subTab === 'blocks'
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Optional Content Blocks ({state?.blocks.length ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 ${
              subTab === 'audit'
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>CMS Audit Log ({state?.auditLogs.length ?? 0})</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span>
            Unpublished DB Drafts:{' '}
            <strong className="font-mono text-amber-300">{state?.pendingCount ?? 0}</strong>
          </span>
          <span>·</span>
          <span>
            Unsaved Local Edits:{' '}
            <strong className="font-mono text-sky-300">{unsavedDirtyItems.length}</strong>
          </span>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SUBTAB 1: TEXT & CONTENT EDITOR */}
      {/* ===================================================================== */}
      {subTab === 'editor' && (
        <div className="space-y-4">
          {/* Page Category Pills */}
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800/80 bg-[#0B1120] p-2">
            <button
              type="button"
              onClick={() => setSelectedPage('ALL')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedPage === 'ALL'
                  ? 'bg-violet-500/25 text-violet-200'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              All Pages ({pageCounts.ALL ?? 0})
            </button>
            {CMS_PAGES.map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setSelectedPage(page)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedPage === page
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                {page} ({pageCounts[page] ?? 0})
              </button>
            ))}
          </div>

          {/* Search & Section Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0B1120] p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, key, label, or text..."
                  className="w-72 rounded-lg border border-slate-700 bg-[#060913] py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
              >
                <option value="ALL">All Sections ({availableSections.length})</option>
                {availableSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
                <input
                  type="checkbox"
                  checked={onlyPending}
                  onChange={(e) => setOnlyPending(e.target.checked)}
                  className="accent-sky-500"
                />
                <span>Pending Changes Only</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
                <input
                  type="checkbox"
                  checked={onlyCustomized}
                  onChange={(e) => setOnlyCustomized(e.target.checked)}
                  className="accent-violet-500"
                />
                <span>Modified From Default</span>
              </label>
              <span className="font-mono text-[11px] text-slate-500">
                Showing {filteredItems.length} item(s)
              </span>
            </div>
          </div>

          {/* Editable Items List */}
          {loading && !state ? (
            <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-10 text-center text-xs text-slate-400">
              Loading website content catalog...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-10 text-center text-xs text-slate-500">
              No CMS entries match the selected filters.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => {
                const currentValue = localEdits[item.contentKey] ?? item.draftText;
                const isLocallyModified = currentValue !== item.draftText;
                const isModifiedFromDefault =
                  currentValue !== item.defaultValue ||
                  item.publishedText !== item.defaultValue;
                const isBusy = busyKey === item.contentKey || bulkBusy;

                return (
                  <div
                    key={item.contentKey}
                    className={`rounded-xl border p-4 transition-colors ${
                      isLocallyModified
                        ? 'border-sky-500/50 bg-[#0F172A]'
                        : item.hasUnpublishedChanges
                          ? 'border-amber-500/40 bg-[#0B1120]'
                          : 'border-slate-800/90 bg-[#0B1120]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                            {item.contentId}
                          </span>
                          <span className="text-xs font-semibold text-white">
                            {item.label}
                          </span>
                          <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400">
                            {item.page} · {item.section}
                          </span>
                          {isLocallyModified ? (
                            <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                              UNSAVED EDIT
                            </span>
                          ) : item.hasUnpublishedChanges ? (
                            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                              DRAFT PENDING PUBLISH
                            </span>
                          ) : (
                            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              LIVE
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Key: {item.contentKey}
                          {item.updatedAt && (
                            <>
                              {' · '}Updated {formatDateTime(item.updatedAt)} by {item.updatedBy}
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy || !isLocallyModified}
                          onClick={() => handleSaveSingle(item, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-sky-500/40 disabled:opacity-40"
                        >
                          <Save className="h-3 w-3" />
                          <span>Save Draft</span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            isBusy || (!isLocallyModified && !item.hasUnpublishedChanges)
                          }
                          onClick={() => handleSaveSingle(item, true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
                        >
                          <Send className="h-3 w-3" />
                          <span>Publish</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenHistory(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-violet-500/40 hover:text-violet-200"
                        >
                          <History className="h-3 w-3" />
                          <span>Versions</span>
                        </button>

                        {isModifiedFromDefault && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleResetItem(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reset Default</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3">
                      {item.multiline ? (
                        <textarea
                          rows={3}
                          value={currentValue}
                          onChange={(e) =>
                            setLocalEdits((prev) => ({
                              ...prev,
                              [item.contentKey]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-sky-500 focus:outline-none"
                        />
                      ) : (
                        <input
                          type="text"
                          value={currentValue}
                          onChange={(e) =>
                            setLocalEdits((prev) => ({
                              ...prev,
                              [item.contentKey]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                        />
                      )}
                    </div>

                    {(item.hasUnpublishedChanges || isLocallyModified) && (
                      <div className="mt-2 rounded-lg border border-slate-800 bg-[#060913] px-3 py-2 text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-300">Currently Live: </span>
                        <span>{item.publishedText}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBTAB 2: OPTIONAL CONTENT BLOCKS */}
      {/* ===================================================================== */}
      {subTab === 'blocks' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateBlock}
            className="space-y-4 rounded-xl border border-slate-800/90 bg-[#0B1120] p-5 lg:col-span-5"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Plus className="h-4 w-4 text-sky-400" />
              <span>Add Optional Content Block</span>
            </div>
            <p className="text-xs text-slate-400">
              Publish custom announcement banners, trading notices, or help blocks directly onto supported pages without modifying code.
            </p>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Target Page
              </label>
              <select
                value={newBlockPage}
                onChange={(e) => setNewBlockPage(e.target.value as CmsBlockPage)}
                className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-xs text-slate-100"
              >
                {CMS_BLOCK_PAGES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Block Style / Tone
              </label>
              <select
                value={newBlockTone}
                onChange={(e) =>
                  setNewBlockTone(e.target.value as 'info' | 'success' | 'warning')
                }
                className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-xs text-slate-100"
              >
                <option value="info">Information (Electric Blue)</option>
                <option value="success">Positive / Update (Emerald)</option>
                <option value="warning">Notice / Caution (Amber)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Block Heading
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={newBlockTitle}
                onChange={(e) => setNewBlockTitle(e.target.value)}
                placeholder="e.g., Quotex Session Notice"
                className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-xs text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Block Content
              </label>
              <textarea
                rows={4}
                required
                minLength={2}
                maxLength={1000}
                value={newBlockBody}
                onChange={(e) => setNewBlockBody(e.target.value)}
                placeholder="Enter custom notice or description..."
                className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-xs text-slate-100"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={newBlockPublish}
                onChange={(e) => setNewBlockPublish(e.target.checked)}
                className="accent-sky-500"
              />
              <span>Publish immediately to live website</span>
            </label>

            <button
              type="submit"
              disabled={blockBusy}
              className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              {blockBusy ? 'Saving Block...' : 'Add Content Block'}
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {(state?.blocks || []).length === 0 ? (
              <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-10 text-center text-xs text-slate-500">
                No custom content blocks added yet. Use the form on the left to add an optional block.
              </div>
            ) : (
              (state?.blocks || []).map((block) => (
                <div
                  key={block.id}
                  className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-4 space-y-3"
                >
                  {editingBlockId === block.id ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={editBlockPage}
                          onChange={(e) => setEditBlockPage(e.target.value as CmsBlockPage)}
                          className="rounded-lg border border-slate-700 bg-[#060913] px-2.5 py-1.5 text-xs text-slate-100"
                        >
                          {CMS_BLOCK_PAGES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <select
                          value={editBlockTone}
                          onChange={(e) =>
                            setEditBlockTone(
                              e.target.value as 'info' | 'success' | 'warning'
                            )
                          }
                          className="rounded-lg border border-slate-700 bg-[#060913] px-2.5 py-1.5 text-xs text-slate-100"
                        >
                          <option value="info">Info</option>
                          <option value="success">Success</option>
                          <option value="warning">Warning</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={editBlockTitle}
                        onChange={(e) => setEditBlockTitle(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-1.5 text-xs text-slate-100"
                      />
                      <textarea
                        rows={3}
                        value={editBlockBody}
                        onChange={(e) => setEditBlockBody(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-1.5 text-xs text-slate-100"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={blockBusy}
                          onClick={() => handleSaveBlockEdit(block.id)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Save Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBlockId(null)}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                              {block.page}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                block.isPublished
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {block.isPublished ? 'PUBLISHED' : 'DRAFT'}
                            </span>
                            <span className="text-[10px] uppercase text-slate-500">
                              {block.tone}
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-sm font-semibold text-white">
                            {block.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={blockBusy}
                            onClick={() => handleToggleBlockPublish(block)}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/40"
                          >
                            {block.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBlockId(block.id);
                              setEditBlockTitle(block.title);
                              setEditBlockBody(block.body);
                              setEditBlockPage(block.page as CmsBlockPage);
                              setEditBlockTone(
                                (block.tone as 'info' | 'success' | 'warning') || 'info'
                              );
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={blockBusy}
                            onClick={() => handleDeleteBlock(block.id)}
                            aria-label={`Delete ${block.title}`}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                        {block.body}
                      </p>
                      <div className="text-[11px] text-slate-500">
                        Updated {formatDateTime(block.updatedAt)} by {block.updatedBy}
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBTAB 3: CMS AUDIT LOG */}
      {/* ===================================================================== */}
      {subTab === 'audit' && (
        <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0B1120]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#070B16] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Super Admin</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Content Key</th>
                  <th className="px-4 py-3">Previous Value</th>
                  <th className="px-4 py-3">New Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(state?.auditLogs || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No CMS modifications recorded yet.
                    </td>
                  </tr>
                ) : (
                  (state?.auditLogs || []).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-violet-300">
                        {log.adminUsername}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-200">
                        {log.contentKey}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-400">
                        {log.previousValue || '—'}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-200">
                        {log.newValue || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: VERSION HISTORY & RESTORE */}
      {/* ===================================================================== */}
      {historyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-700 bg-[#0B1120] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <div className="text-xs font-mono text-sky-300">
                  {historyItem.contentId} · {historyItem.contentKey}
                </div>
                <h3 className="text-base font-bold text-white">
                  Version History: {historyItem.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryItem(null)}
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              <div className="rounded-xl border border-slate-800 bg-[#060913] p-3 text-xs">
                <div className="font-semibold text-slate-300">Original Default Value</div>
                <div className="mt-1 text-slate-400">{historyItem.defaultValue}</div>
              </div>

              {loadingVersions ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Loading saved versions...
                </div>
              ) : versions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No previous edit versions saved for this field yet.
                </div>
              ) : (
                versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="rounded-xl border border-slate-800 bg-[#070B16] p-3.5 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <Clock className="h-3.5 w-3.5 text-sky-400" />
                        <span className="font-mono">{formatDateTime(ver.createdAt)}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                          {ver.versionKind}
                        </span>
                        <span>by {ver.createdBy}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={restoringId === ver.id}
                          onClick={() => handleRestoreVersion(ver.id, false)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500/40"
                        >
                          Restore Draft
                        </button>
                        <button
                          type="button"
                          disabled={restoringId === ver.id}
                          onClick={() => handleRestoreVersion(ver.id, true)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                        >
                          Restore &amp; Publish
                        </button>
                      </div>
                    </div>
                    <p className="rounded-lg border border-slate-800/80 bg-[#060913] p-2.5 text-slate-200">
                      {ver.textValue}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: LIVE DRAFT PREVIEW BEFORE PUBLISHING */}
      {/* ===================================================================== */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-700 bg-[#060913] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#070B16] px-5 py-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Pre-Publish Draft Preview
                </div>
                <h3 className="text-base font-bold text-white">
                  Live Rendering With Current Unsaved &amp; Draft Edits
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {(['Homepage', 'Login & Registration', 'AI Dashboard', 'Footer'] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setPreviewPage(tab)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        previewPage === tab
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab}
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="ml-2 rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {previewPage === 'Homepage' && (
                <div className="space-y-6 rounded-xl border border-slate-800 bg-[#060913] p-6">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3 text-xs">
                    <span className="font-display text-base font-bold text-white">
                      {previewValueMap['brand.name']}
                    </span>
                    <div className="flex gap-4 text-slate-400">
                      <span>{previewValueMap['home.topNav.vision']}</span>
                      <span>{previewValueMap['home.topNav.strategies']}</span>
                      <span>{previewValueMap['home.topNav.otc']}</span>
                      <span>{previewValueMap['home.topNav.extension']}</span>
                    </div>
                    <div className="flex gap-2">
                      <span className="rounded border border-slate-700 px-2 py-1 text-slate-300">
                        {previewValueMap['home.topNav.adminBtn']}
                      </span>
                      <span className="rounded bg-gradient-to-r from-sky-500 to-violet-600 px-3 py-1 font-semibold text-white">
                        {previewValueMap['home.topNav.googleBtn']}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-sky-400">
                      {previewValueMap['home.hero.badge']}
                    </div>
                    <h1 className="font-display text-2xl font-bold text-white">
                      {previewValueMap['home.hero.heading']}
                    </h1>
                    <p className="text-sm text-slate-400">
                      {previewValueMap['home.hero.description']}
                    </p>
                    <div className="pt-1">
                      <span className="inline-block rounded-xl border border-slate-700 bg-[#0B1120] px-4 py-2 text-xs font-semibold text-slate-200">
                        {previewValueMap['home.hero.downloadExtBtn']}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {previewValueMap['home.hero.desktopNote']}
                    </p>
                    <p className="text-xs text-emerald-400/90">
                      {previewValueMap['home.hero.securityNote']}
                    </p>
                  </div>
                </div>
              )}

              {previewPage === 'Login & Registration' && (
                <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-800 bg-[#0B1120] p-6">
                  <div>
                    <div className="font-display text-sm font-bold text-white">
                      {previewValueMap['auth.card.title']}
                    </div>
                    <div className="text-[11px] text-sky-400">
                      {previewValueMap['auth.card.subtitle']}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-[#060913] p-1 text-center text-xs font-semibold">
                    <span className="rounded-lg bg-sky-500/20 py-1.5 text-sky-300">
                      {previewValueMap['auth.tab.login']}
                    </span>
                    <span className="py-1.5 text-slate-400">
                      {previewValueMap['auth.tab.register']}
                    </span>
                    <span className="py-1.5 text-slate-400">
                      {previewValueMap['auth.tab.forgot']}
                    </span>
                  </div>
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="mb-1 text-slate-300">
                        {previewValueMap['auth.login.emailLabel']}
                      </div>
                      <div className="rounded-xl border border-slate-700 bg-[#060913] px-3 py-2 text-slate-500">
                        {previewValueMap['auth.login.emailPlaceholder']}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-slate-300">
                        <span>{previewValueMap['auth.login.passwordLabel']}</span>
                        <span className="text-sky-400">
                          {previewValueMap['auth.login.forgotLink']}
                        </span>
                      </div>
                      <div className="rounded-xl border border-slate-700 bg-[#060913] px-3 py-2 text-slate-500">
                        {previewValueMap['auth.login.passwordPlaceholder']}
                      </div>
                    </div>
                    <div className="rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 py-2 text-center font-semibold text-white">
                      {previewValueMap['auth.login.submitBtn']}
                    </div>
                    <div className="rounded-xl border border-slate-700 bg-[#060913] py-2 text-center font-semibold text-slate-200">
                      {previewValueMap['auth.google.continueBtn']}
                    </div>
                  </div>
                </div>
              )}

              {previewPage === 'AI Dashboard' && (
                <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1120] p-5">
                  <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3 text-xs text-slate-300">
                    <span className="rounded bg-sky-500/15 px-2.5 py-1 text-sky-300">
                      {previewValueMap['nav.overview']}
                    </span>
                    <span className="px-2.5 py-1">{previewValueMap['nav.current']}</span>
                    <span className="px-2.5 py-1">{previewValueMap['nav.strategies']}</span>
                    <span className="px-2.5 py-1">{previewValueMap['nav.history']}</span>
                    <span className="px-2.5 py-1">{previewValueMap['nav.performance']}</span>
                    <span className="px-2.5 py-1">{previewValueMap['nav.extension']}</span>
                    <span className="px-2.5 py-1">{previewValueMap['nav.settings']}</span>
                  </div>
                  <div>
                    <h4 className="font-display text-lg font-bold text-white">
                      {previewValueMap['scanner.heading']}
                    </h4>
                    <p className="mt-1 text-xs text-slate-400">
                      {previewValueMap['scanner.description']}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                    <div className="rounded-lg border border-slate-800 bg-[#060913] p-3">
                      {previewValueMap['dashboard.kpi.scansTitle']}
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#060913] p-3">
                      {previewValueMap['dashboard.kpi.accuracyTitle']}
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#060913] p-3">
                      {previewValueMap['dashboard.kpi.confidenceTitle']}
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#060913] p-3">
                      {previewValueMap['dashboard.kpi.extStatusTitle']}
                    </div>
                  </div>
                </div>
              )}

              {previewPage === 'Footer' && (
                <div className="space-y-3 rounded-xl border border-slate-800 bg-[#070B16] p-6 text-xs text-slate-400">
                  <p>{previewValueMap['footer.disclaimerText']}</p>
                  <p className="font-semibold text-slate-300">
                    {previewValueMap['footer.copyrightText']}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
