import { useState } from 'react';
import { Check, Copy, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import type { ExtensionStatus } from '../types/trading';

interface ExtensionViewProps {
  extensionToken: string;
  extensionStatus: ExtensionStatus | null;
  onRegenerateKey: () => Promise<void>;
}

export function ExtensionView({
  extensionToken,
  extensionStatus,
  onRegenerateKey,
}: ExtensionViewProps) {
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-100">
            Manifest V3 Floating Chrome Extension
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Install the TraderXBD AI BOT floating assistant directly onto your Quotex trading tabs. Click the draggable glowing logo anytime to capture and analyze the currently open chart.
          </p>
        </div>

        <a
          href="/api/extension/download"
          download="traderxbd-ai-bot-extension.zip"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          Download Extension (.zip)
        </a>
      </div>

      {/* Extension Status & Credentials */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Extension Connection Credentials
          </h3>

          <div>
            <label className="block text-xs text-slate-400">
              1. Backend URL (paste into Extension Popup)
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
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUrl ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400">
              2. Personal Extension Sync Key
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
                {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                disabled={regenerating}
                onClick={handleRegen}
                title="Regenerate Extension Sync Key"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                Rotate
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#060913] p-4">
            <div className="text-xs font-semibold text-slate-200">
              Floating Extension Telemetry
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
                Awaiting first chart scan from your installed Chrome Extension. Once clicked on Quotex, live detections sync here automatically via WebSocket.
              </p>
            )}
          </div>
        </div>

        {/* Installation & Security */}
        <div className="space-y-4 rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Chrome Load Unpacked Installation Guide
          </h3>
          <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>
              <span className="font-semibold text-sky-400">01.</span> Click{' '}
              <strong>Download Extension (.zip)</strong> above and extract the folder to your computer.
            </li>
            <li>
              <span className="font-semibold text-sky-400">02.</span> Open Chrome and navigate to{' '}
              <code className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">
                chrome://extensions
              </code>
              .
            </li>
            <li>
              <span className="font-semibold text-sky-400">03.</span> Enable{' '}
              <strong>Developer mode</strong> in the top-right corner, click{' '}
              <strong>Load unpacked</strong>, and select the extracted extension folder.
            </li>
            <li>
              <span className="font-semibold text-sky-400">04.</span> Click the{' '}
              <strong>TraderXBD – AI BOT</strong> extension icon in Chrome, paste the Backend URL and your Extension Sync Key, and click Save.
            </li>
            <li>
              <span className="font-semibold text-sky-400">05.</span> Open your live Quotex trading chart. Drag the glowing TraderXBD logo anywhere on screen and click it to analyze the current chart in one click.
            </li>
          </ol>

          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div className="text-xs leading-relaxed text-emerald-100/90">
              <strong>Security Safeguard:</strong> The extension never collects Quotex login credentials, passwords, or payment details, never bypasses browser permissions, and never auto-clicks trade buttons. Screen capture runs only when you explicitly click the floating logo.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
