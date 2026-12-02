import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Link2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { ExtensionStatus } from '../types/trading';
import { useCms } from '../context/CmsContext';
import { CmsBlocksBanner } from './CmsBlocksBanner';

interface ExtensionViewProps {
  extensionToken: string;
  extensionStatus: ExtensionStatus | null;
  extensionBridgeDetected: boolean;
  extensionBridgePaired: boolean;
  onRegenerateKey: () => Promise<void>;
  onPairExtension: () => Promise<void>;
  onDownloadExtension: () => Promise<void>;
  downloadingExtension: boolean;
}

export function ExtensionView({
  extensionToken,
  extensionStatus,
  extensionBridgeDetected,
  extensionBridgePaired,
  onRegenerateKey,
  onPairExtension,
  onDownloadExtension,
  downloadingExtension,
}: ExtensionViewProps) {
  const { t } = useCms();
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [pairFeedback, setPairFeedback] = useState<string | null>(null);
  const [pairError, setPairError] = useState<string | null>(null);

  const backendUrl =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const copyText = async (text: string, which: 'key' | 'url') => {
    await navigator.clipboard.writeText(text);
    if (which === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  const handleRegen = async () => {
    setRegenerating(true);
    try {
      await onRegenerateKey();
    } finally {
      setRegenerating(false);
    }
  };

  const handleOneClickPair = async () => {
    setPairing(true);
    setPairFeedback(null);
    setPairError(null);
    try {
      await onPairExtension();
      setPairFeedback(t('notif.extPaired'));
    } catch (err: unknown) {
      setPairError(
        err instanceof Error ? err.message : 'Unable to pair extension.'
      );
    } finally {
      setPairing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-100">
            {t('ext.heading')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            {t('ext.description')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {extensionBridgeDetected && (
            <button
              type="button"
              disabled={pairing}
              onClick={handleOneClickPair}
              className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/25 disabled:opacity-60 whitespace-nowrap"
            >
              <Link2 className="h-4 w-4" />
              {pairing
                ? t('ext.pairingBtn')
                : extensionBridgePaired
                  ? t('ext.resyncBtn')
                  : t('ext.pairBtn')}
            </button>
          )}

          <button
            type="button"
            disabled={downloadingExtension}
            onClick={onDownloadExtension}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {downloadingExtension
              ? t('ext.downloadingBtn')
              : t('ext.downloadBtn')}
          </button>
        </div>
      </div>

      <CmsBlocksBanner page="Chrome Extension" />

      {pairFeedback && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
          {pairFeedback}
        </div>
      )}
      {pairError && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
          {pairError}
        </div>
      )}

      {/* Desktop-Only Compatibility Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="text-xs leading-relaxed text-amber-100/90">
          <strong className="text-amber-300">{t('ext.desktopReqTitle')}</strong>{' '}
          {t('ext.desktopReqBody')}
        </div>
      </div>

      {/* Extension Status & Credentials */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              {t('ext.credTitle')}
            </h3>
            <span
              className={`text-xs font-semibold ${
                extensionBridgePaired
                  ? 'text-emerald-400'
                  : extensionBridgeDetected
                    ? 'text-sky-400'
                    : 'text-slate-500'
              }`}
            >
              {extensionBridgePaired
                ? t('ext.statusPaired')
                : extensionBridgeDetected
                  ? t('ext.statusDetected')
                  : t('ext.statusNotDetected')}
            </span>
          </div>

          <div>
            <label className="block text-xs text-slate-400">
              {t('ext.backendUrlLabel')}
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                readOnly
                value={backendUrl}
                className="w-full rounded-lg border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-xs text-sky-300"
              />
              <button
                type="button"
                onClick={() => copyText(backendUrl, 'url')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-500/40 whitespace-nowrap"
              >
                {copiedUrl ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedUrl ? t('ext.copiedBtn') : t('ext.copyBtn')}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400">
              {t('ext.syncKeyLabel')}
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                readOnly
                value={extensionToken}
                className="w-full rounded-lg border border-slate-800 bg-[#060913] px-3 py-2 font-mono text-xs text-violet-300"
              />
              <button
                type="button"
                onClick={() => copyText(extensionToken, 'key')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-500/40 whitespace-nowrap"
              >
                {copiedKey ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey ? t('ext.copiedBtn') : t('ext.copyBtn')}
              </button>
              <button
                type="button"
                disabled={regenerating}
                onClick={handleRegen}
                title="Regenerate Extension Sync Key"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`}
                />
                {t('ext.rotateBtn')}
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#060913] p-4">
            <div className="text-xs font-semibold text-slate-200">
              {t('ext.telemetryTitle')}
            </div>
            {extensionStatus ? (
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-400">
                <div>
                  Last Scan:{' '}
                  <span className="font-mono text-slate-200">
                    {new Date(extensionStatus.lastSeenAt).toLocaleTimeString()}
                  </span>
                </div>
                <div>
                  Detected Market:{' '}
                  <span className="font-semibold text-sky-300">
                    {extensionStatus.lastAsset || 'Unknown'}
                  </span>
                </div>
                <div>
                  Market Type:{' '}
                  <span className="text-violet-300">
                    {extensionStatus.lastMarketType || 'AUTO'}
                  </span>
                </div>
                <div>
                  Timeframe:{' '}
                  <span className="font-mono text-slate-200">
                    {extensionStatus.lastTimeframe || 'Unknown'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                {t('ext.telemetryEmpty')}
              </p>
            )}
          </div>
        </div>

        {/* Installation & Security */}
        <div className="space-y-4 rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            {t('ext.guideTitle')}
          </h3>
          <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>
              <span className="font-semibold text-sky-400">01.</span> {t('ext.guideStep1')}
            </li>
            <li>
              <span className="font-semibold text-sky-400">02.</span> {t('ext.guideStep2')}
            </li>
            <li>
              <span className="font-semibold text-sky-400">03.</span> {t('ext.guideStep3')}
            </li>
            <li>
              <span className="font-semibold text-sky-400">04.</span> {t('ext.guideStep4')}
            </li>
            <li>
              <span className="font-semibold text-sky-400">05.</span> {t('ext.guideStep5')}
            </li>
          </ol>

          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div className="text-xs leading-relaxed text-emerald-100/90">
              <strong>{t('ext.safeguardTitle')}</strong> {t('ext.safeguardBody')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
