import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { TradingSignal } from '../types/trading';
import { CandlestickChart } from './CandlestickChart';
import { useCms } from '../context/CmsContext';

interface SignalDetailPanelProps {
  signal: TradingSignal | null;
  onVerify: (
    signalId: number,
    payload: {
      tradeTaken?: 'TAKEN' | 'NOT_TAKEN';
      actualOutcome?: 'CORRECT' | 'INCORRECT';
    }
  ) => Promise<void>;
  verifyingId: number | null;
}

export function SignalDetailPanel({
  signal,
  onVerify,
  verifyingId,
}: SignalDetailPanelProps) {
  const { t } = useCms();
  if (!signal) {
    return (
      <div className="rounded-xl border border-slate-800/80 bg-[#0B1120] p-10 text-center">
        <p className="font-display text-lg font-semibold text-slate-100">
          {t('signals.emptyTitle')}
        </p>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          {t('signals.emptyDesc')}
        </p>
      </div>
    );
  }

  const isCall = signal.recommendation === 'CALL';
  const isPut = signal.recommendation === 'PUT';

  const signalStyle = isCall
    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
    : isPut
      ? 'border-rose-500/40 bg-rose-500/10 text-rose-400'
      : 'border-amber-500/40 bg-amber-500/10 text-amber-400';

  const predColor =
    signal.nextCandlePrediction === 'UP'
      ? 'text-emerald-400'
      : signal.nextCandlePrediction === 'DOWN'
        ? 'text-rose-400'
        : 'text-amber-400';

  const bullishCount = (signal.strategyBreakdown || []).filter(
    (s) => s.signal === 'BULLISH'
  ).length;
  const bearishCount = (signal.strategyBreakdown || []).filter(
    (s) => s.signal === 'BEARISH'
  ).length;
  const neutralCount = (signal.strategyBreakdown || []).length - bullishCount - bearishCount;

  return (
    <div className="space-y-6">
      {signal.marketType === 'OTC' && (
        <div className="flex items-start gap-3 rounded-xl border border-violet-500/35 bg-violet-500/10 p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-violet-400" />
          <div className="text-sm text-violet-100">
            <span className="font-semibold text-violet-300">
              {t('signals.otcBannerTitle')}
            </span>{' '}
            {signal.otcNotes || t('signals.otcDefaultNote')}
          </div>
        </div>
      )}

      {signal.validityStatus !== 'VALID' && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="text-sm text-amber-100">
            <span className="font-semibold text-amber-300">
              {signal.validityStatus === 'LOW_CLARITY_WARNING'
                ? t('signals.warningClarityTitle')
                : t('signals.warningFilterTitle')}
            </span>{' '}
            {t('signals.warningBody')}
          </div>
        </div>
      )}

      {/* Primary Trade Recommendation Header */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div
          className={`flex flex-col justify-between rounded-xl border p-6 lg:col-span-5 ${signalStyle}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium tracking-wide text-slate-300">
              {t('signals.headerLabel')}
            </span>
            <span className="font-mono text-xs text-slate-300">
              {signal.validityStatus}
            </span>
          </div>

          <div className="my-5 flex items-baseline justify-between">
            <div className="flex items-center gap-3">
              {isCall && <ArrowUpRight className="h-9 w-9 text-emerald-400" />}
              {isPut && <ArrowDownRight className="h-9 w-9 text-rose-400" />}
              {!isCall && !isPut && <Clock className="h-9 w-9 text-amber-400" />}
              <span className="font-display text-4xl font-bold tracking-tight">
                {signal.recommendation}
              </span>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">{t('signals.confidenceLabel')}</div>
              <div className="font-mono text-3xl font-bold text-slate-100">
                {signal.aiConfidence}%
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-300">
            <span>
              {t('signals.nextCandleLabel')}{' '}
              <strong className={`font-semibold ${predColor}`}>
                {signal.nextCandlePrediction}
              </strong>
            </span>
            <span>
              {t('signals.confluenceLabel')}{' '}
              <span className="font-mono">{bullishCount}B / {bearishCount}S / {neutralCount}N</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800/80 bg-[#0B1120] p-5 sm:grid-cols-3 lg:col-span-7">
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.currentChart')}</div>
            <div className="mt-1 font-display text-base font-semibold text-slate-100">
              {signal.detectedAsset}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.marketType')}</div>
            <div className="mt-1 text-base font-semibold text-violet-300">
              {signal.marketType}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.timeframe')}</div>
            <div className="mt-1 font-mono text-base font-semibold text-sky-300">
              {signal.timeframe}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.marketTrend')}</div>
            <div className="mt-1 text-sm font-semibold text-slate-100">
              {signal.marketTrend} · {signal.trendStrength}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.momentum')}</div>
            <div className="mt-1 text-sm font-semibold text-slate-100">
              {signal.momentum}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.selectedStrategy')}</div>
            <div className="mt-1 text-sm font-semibold text-sky-400">
              {signal.selectedStrategy}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.supportLevel')}</div>
            <div className="mt-1 font-mono text-sm font-semibold text-emerald-400">
              {signal.supportLevel}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.resistanceLevel')}</div>
            <div className="mt-1 font-mono text-sm font-semibold text-rose-400">
              {signal.resistanceLevel}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">{t('signals.meta.captureSource')}</div>
            <div className="mt-1 text-sm font-medium text-slate-300">
              {signal.source === 'extension'
                ? 'Chrome Extension'
                : signal.source === 'screen_capture'
                  ? 'Live Tab Capture'
                  : 'Screenshot Scan'}
            </div>
          </div>
        </div>
      </div>

      {/* Candlestick Visualization */}
      <CandlestickChart
        chartMeta={signal.chartMeta}
        detectedAsset={signal.detectedAsset}
        marketType={signal.marketType}
        timeframe={signal.timeframe}
        recommendation={signal.recommendation}
      />

      {/* Completed vs Forming Candle + Reason & Risk */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-800/80 bg-[#0B1120] p-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              {t('signals.reasonTitle')}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              {signal.reason}
            </p>
          </div>
          <div className="border-t border-slate-800/80 pt-3">
            <h4 className="text-xs font-semibold text-slate-400">
              {t('signals.completedCandlesTitle')}
            </h4>
            <p className="mt-1 text-sm text-slate-300">
              {signal.completedCandlesSummary}
            </p>
          </div>
          <div className="border-t border-slate-800/80 pt-3">
            <h4 className="text-xs font-semibold text-sky-400">
              {t('signals.formingCandleTitle')}
            </h4>
            <p className="mt-1 text-sm text-slate-300">
              {signal.formingCandleState}
            </p>
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-800/80 bg-[#0B1120] p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <TrendingUp className="h-3.5 w-3.5" />
                {t('signals.bullishTitle')}
              </h4>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                {signal.bullishEvidence.length > 0 ? (
                  signal.bullishEvidence.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))
                ) : (
                  <li className="text-slate-500">{t('signals.bullishEmpty')}</li>
                )}
              </ul>
            </div>
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
                <TrendingDown className="h-3.5 w-3.5" />
                {t('signals.bearishTitle')}
              </h4>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                {signal.bearishEvidence.length > 0 ? (
                  signal.bearishEvidence.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))
                ) : (
                  <li className="text-slate-500">{t('signals.bearishEmpty')}</li>
                )}
              </ul>
            </div>
          </div>

          <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3.5">
            <div className="text-xs font-semibold text-amber-300">
              {t('signals.riskWarningTitle')}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
              {signal.riskWarning}
            </p>
          </div>

          {/* Manual Trade Confirmation */}
          <div className="border-t border-slate-800/80 pt-3">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>{t('signals.confirmLabel')}</span>
              <span>
                Status: {signal.tradeTaken} · {signal.actualOutcome}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                disabled={verifyingId === signal.id}
                onClick={() => onVerify(signal.id, { tradeTaken: 'TAKEN' })}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  signal.tradeTaken === 'TAKEN'
                    ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                }`}
              >
                {t('signals.btnTaken')}
              </button>
              <button
                type="button"
                disabled={verifyingId === signal.id}
                onClick={() => onVerify(signal.id, { tradeTaken: 'NOT_TAKEN' })}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  signal.tradeTaken === 'NOT_TAKEN'
                    ? 'border-slate-500 bg-slate-700/40 text-slate-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                }`}
              >
                {t('signals.btnNotTaken')}
              </button>
              <button
                type="button"
                disabled={verifyingId === signal.id}
                onClick={() => onVerify(signal.id, { actualOutcome: 'CORRECT' })}
                className={`flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  signal.actualOutcome === 'CORRECT'
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('signals.btnCorrect')}
              </button>
              <button
                type="button"
                disabled={verifyingId === signal.id}
                onClick={() => onVerify(signal.id, { actualOutcome: 'INCORRECT' })}
                className={`flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  signal.actualOutcome === 'INCORRECT'
                    ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-500/50'
                }`}
              >
                <XCircle className="h-3.5 w-3.5" />
                {t('signals.btnIncorrect')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
