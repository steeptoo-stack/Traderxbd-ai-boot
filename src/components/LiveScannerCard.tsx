import { useEffect, useRef, useState } from 'react';
import { Monitor, Power, Sparkles, Upload } from 'lucide-react';
import type { BotSettings, ExtensionStatus } from '../types/trading';

interface LiveScannerCardProps {
  settings: BotSettings;
  extensionStatus: ExtensionStatus | null;
  analyzing: boolean;
  onAnalyzeImage: (
    imageBase64: string,
    mimeType: string,
    source: 'screen_capture' | 'screenshot_upload'
  ) => Promise<void>;
  onToggleBot: (enabled: boolean) => Promise<void>;
}

export function LiveScannerCard({
  settings,
  extensionStatus,
  analyzing,
  onAnalyzeImage,
  onToggleBot,
}: LiveScannerCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const readBlobAsDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image data.'));
      reader.readAsDataURL(blob);
    });

  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            setCaptureError(null);
            const dataUrl = await readBlobAsDataUrl(blob);
            await onAnalyzeImage(dataUrl, item.type, 'screenshot_upload');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onAnalyzeImage]);

  const handleCaptureOpenTab = async () => {
    setCaptureError(null);
    if (!settings.botEnabled) {
      setCaptureError('Turn TraderXBD AI BOT ON before scanning a chart.');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureError(
        'Screen capture is not supported in this browser context. Use the Chrome Extension or upload/paste a fresh chart screenshot.'
      );
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser' } as MediaTrackConstraints,
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      await new Promise((r) => setTimeout(r, 180));

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to initialize frame capture canvas.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/png');
      stream.getTracks().forEach((t) => t.stop());
      stream = null;

      await onAnalyzeImage(dataUrl, 'image/png', 'screen_capture');
    } catch (err: unknown) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      const msg = err instanceof Error ? err.message : 'Screen capture cancelled.';
      if (!msg.toLowerCase().includes('cancel') && !msg.toLowerCase().includes('denied')) {
        setCaptureError(msg);
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCaptureError(null);
    try {
      const dataUrl = await readBlobAsDataUrl(file);
      await onAnalyzeImage(dataUrl, file.type || 'image/png', 'screenshot_upload');
    } catch (err: unknown) {
      setCaptureError(err instanceof Error ? err.message : 'Failed to load screenshot.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 rounded-xl border border-slate-800/90 bg-[#0B1120] p-6 lg:grid-cols-12 lg:items-center">
      <div className="flex items-start gap-5 lg:col-span-7">
        <button
          type="button"
          onClick={handleCaptureOpenTab}
          disabled={analyzing}
          aria-label="Analyze currently open Quotex chart"
          className={`group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-sky-400 ${
            settings.botEnabled
              ? 'bot-glow border-sky-400/50 bg-[#060913]'
              : 'border-slate-700 bg-slate-900 opacity-60'
          }`}
        >
          {!logoFailed ? (
            <img
              src="/src/assets/images/traderxbd_ai_logo_1796213654163.jpg"
              alt="TraderXBD AI BOT"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-sky-500/20 to-violet-600/30">
              <Sparkles className="h-8 w-8 text-sky-400" />
            </div>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-sky-400">Automatic Chart Detection</span>
            <span aria-hidden="true">·</span>
            <span>No Manual Market Selector</span>
            <span aria-hidden="true">·</span>
            <span>{settings.otcDedicatedMode ? 'OTC Mode Active' : 'Standard Mode'}</span>
          </div>

          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-50">
            Analyze Your Currently Open Quotex Chart
          </h2>

          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-400">
            Click the glowing AI BOT emblem or capture your open Quotex browser tab. TraderXBD automatically identifies the active asset, OTC status, timeframe, closed candles, and live forming candle before filtering across 20 strategies.
          </p>

          {extensionStatus && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="text-emerald-400">Extension Synced</span>
              <span aria-hidden="true">·</span>
              <span>Last Chart: {extensionStatus.lastAsset || 'Detected'}</span>
              <span aria-hidden="true">·</span>
              <span>{extensionStatus.lastMarketType || 'AUTO'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{extensionStatus.lastTimeframe || '-'}</span>
            </div>
          )}

          {captureError && (
            <p className="mt-3 text-xs font-medium text-amber-400">{captureError}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:col-span-5">
        <button
          type="button"
          disabled={analyzing || !settings.botEnabled}
          onClick={handleCaptureOpenTab}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
        >
          <Monitor className="h-4 w-4" />
          {analyzing ? 'Scanning Visible Chart & 20 Strategies...' : 'Capture Open Quotex Tab'}
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={analyzing || !settings.botEnabled}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-500/40 hover:text-white disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload / Paste Chart
          </button>

          <button
            type="button"
            onClick={() => onToggleBot(!settings.botEnabled)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              settings.botEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {settings.botEnabled ? 'AI Bot: ON' : 'AI Bot: OFF'}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
        <p className="text-center text-[11px] text-slate-500">
          Tip: You can also press Ctrl+V anywhere to analyze a copied chart frame.
        </p>
      </div>
    </div>
  );
}
