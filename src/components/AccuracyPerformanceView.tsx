import type { PerformanceStats } from '../types/trading';

interface AccuracyPerformanceViewProps {
  stats: PerformanceStats;
}

export function AccuracyPerformanceView({ stats }: AccuracyPerformanceViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-100">
          Verified Accuracy & Performance Analytics
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Strict statistical separation between AI model confidence estimates, historically verified directional predictions, and user-confirmed taken trades. Unverified scans are never counted as wins.
        </p>
      </div>

      {/* Three distinct accuracy metrics */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="text-xs text-slate-400">1. Average AI Confidence</div>
          <div className="mt-2 font-mono text-3xl font-bold text-sky-400">
            {stats.totalAnalyzed > 0 ? `${stats.avgAiConfidence}%` : '—'}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Evidence-based pre-close confidence score across {stats.totalAnalyzed} chart scans. Capped realistically; never hardcoded to 95%–100%.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="text-xs text-slate-400">
            2. Historically Measured Prediction Accuracy
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-violet-400">
            {stats.historicalPredictionAccuracy !== null
              ? `${stats.historicalPredictionAccuracy}%`
              : 'No Verified Data'}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {stats.correctPredictions} correct / {stats.incorrectPredictions} incorrect across {stats.verifiedCount} candle-closed verified predictions.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="text-xs text-slate-400">
            3. Actual Verified Winning Percentage
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-400">
            {stats.verifiedWinningPercentage !== null
              ? `${stats.verifiedWinningPercentage}%`
              : 'No Taken Trades'}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Strictly calculated over {stats.verifiedTakenCount} verified trades marked as Trade Taken.
          </p>
        </div>
      </div>

      {/* Breakdown by Market Type and Timeframe */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Performance by Market Type (OTC vs Regular)
          </h3>
          {stats.marketTypePerformance.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              Analyze charts to populate OTC vs Regular breakdown.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="pb-2 font-medium">Market Type</th>
                    <th className="pb-2 text-right font-medium">Total Scans</th>
                    <th className="pb-2 text-right font-medium">Verified</th>
                    <th className="pb-2 text-right font-medium">Correct</th>
                    <th className="pb-2 text-right font-medium">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {stats.marketTypePerformance.map((m) => (
                    <tr key={m.marketType}>
                      <td className="py-2.5 font-semibold text-slate-200">
                        {m.marketType}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-300">
                        {m.total}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-400">
                        {m.verified}
                      </td>
                      <td className="py-2.5 text-right font-mono text-emerald-400">
                        {m.correct}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-100">
                        {m.accuracy !== null ? `${m.accuracy}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Performance by Detected Timeframe
          </h3>
          {stats.timeframePerformance.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              Analyze charts to populate timeframe-specific metrics.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="pb-2 font-medium">Timeframe</th>
                    <th className="pb-2 text-right font-medium">Total Scans</th>
                    <th className="pb-2 text-right font-medium">Verified</th>
                    <th className="pb-2 text-right font-medium">Correct</th>
                    <th className="pb-2 text-right font-medium">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {stats.timeframePerformance.map((t) => (
                    <tr key={t.timeframe}>
                      <td className="py-2.5 font-mono font-semibold text-sky-300">
                        {t.timeframe}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-300">
                        {t.total}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-400">
                        {t.verified}
                      </td>
                      <td className="py-2.5 text-right font-mono text-emerald-400">
                        {t.correct}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-100">
                        {t.accuracy !== null ? `${t.accuracy}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Strategy Performance Table */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
        <h3 className="text-sm font-semibold text-slate-100">
          Verified Accuracy by Selected Strategy
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Strategy Name</th>
                <th className="pb-2 text-right font-medium">Signals Selected</th>
                <th className="pb-2 text-right font-medium">Verified</th>
                <th className="pb-2 text-right font-medium">Correct</th>
                <th className="pb-2 text-right font-medium">Incorrect</th>
                <th className="pb-2 text-right font-medium">Verified Win Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {stats.strategyPerformance.map((s) => (
                <tr key={s.strategy}>
                  <td className="py-2.5 font-medium text-slate-200">
                    {s.strategy}
                  </td>
                  <td className="py-2.5 text-right font-mono text-slate-300">
                    {s.total}
                  </td>
                  <td className="py-2.5 text-right font-mono text-slate-400">
                    {s.verified}
                  </td>
                  <td className="py-2.5 text-right font-mono text-emerald-400">
                    {s.correct}
                  </td>
                  <td className="py-2.5 text-right font-mono text-rose-400">
                    {s.incorrect}
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold text-slate-100">
                    {s.accuracy !== null ? `${s.accuracy}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
