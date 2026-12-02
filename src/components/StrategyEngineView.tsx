import type { StrategyEvaluation, StrategyStat } from '../types/trading';

const ALL_20_STRATEGIES = [
  'Support and Resistance',
  'Supply and Demand Zones',
  'Breakout and Retest',
  'False Breakout Detection',
  'Trend Following',
  'Price Action',
  'Candlestick Pattern Recognition',
  'Bullish and Bearish Engulfing',
  'Pin Bar Reversal',
  'Hammer and Shooting Star',
  'Doji Analysis',
  'Inside Bar',
  'Liquidity Sweep Detection',
  'EMA 9 / EMA 21 / EMA 50',
  'RSI',
  'MACD',
  'Bollinger Bands',
  'Multi-Timeframe Confirmation',
  'Momentum Analysis',
  'Combined AI Confluence Strategy',
];

interface StrategyEngineViewProps {
  activeBreakdown: StrategyEvaluation[] | null;
  strategyPerformance: StrategyStat[];
  selectedStrategy: string | null;
}

export function StrategyEngineView({
  activeBreakdown,
  strategyPerformance,
  selectedStrategy,
}: StrategyEngineViewProps) {
  const breakdownMap = new Map<string, StrategyEvaluation>();
  for (const item of activeBreakdown || []) {
    breakdownMap.set(item.name.toLowerCase(), item);
  }

  const statMap = new Map<string, StrategyStat>();
  for (const st of strategyPerformance) {
    statMap.set(st.strategy.toLowerCase(), st);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-100">
            20-Strategy Quantitative Confluence Engine
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Independent evaluation across price action, candle patterns, market structure, and oscillators. Conflicting strategies trigger the Strict WAIT Filter.
          </p>
        </div>
        {selectedStrategy && (
          <div className="text-xs text-slate-400">
            Best Active Match:{' '}
            <span className="font-semibold text-sky-400">{selectedStrategy}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {ALL_20_STRATEGIES.map((name, idx) => {
          const active = breakdownMap.get(name.toLowerCase());
          const stat = statMap.get(name.toLowerCase());
          const isBest =
            selectedStrategy?.toLowerCase() === name.toLowerCase();

          const sigColor =
            active?.signal === 'BULLISH'
              ? 'text-emerald-400'
              : active?.signal === 'BEARISH'
                ? 'text-rose-400'
                : 'text-slate-400';

          const barColor =
            active?.signal === 'BULLISH'
              ? 'bg-emerald-500'
              : active?.signal === 'BEARISH'
                ? 'bg-rose-500'
                : 'bg-slate-600';

          return (
            <div
              key={name}
              className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                isBest
                  ? 'border-sky-500/50 bg-[#0F172A]'
                  : 'border-slate-800/80 bg-[#0B1120]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-mono text-slate-500">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className={`text-xs font-semibold ${sigColor}`}>
                    {active ? active.signal : 'STANDBY'}
                  </span>
                </div>

                <h3 className="mt-1.5 text-sm font-semibold text-slate-100">
                  {name}
                </h3>

                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {active
                    ? active.notes
                    : 'Scan an open Quotex chart to evaluate this strategy against visible price action.'}
                </p>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-800/70 pt-3">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Signal Strength</span>
                  <span className="font-mono text-slate-200">
                    {active ? `${active.strength}/10` : '—'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{
                      width: `${active ? active.strength * 10 : 0}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Verified Record</span>
                  <span className="font-mono">
                    {stat && stat.verified > 0
                      ? `${stat.correct}/${stat.verified} (${stat.accuracy}%)`
                      : `${stat?.total ?? 0} scans`}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
