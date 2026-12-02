import type { PerformanceStats } from '../types/trading';
import { useCms } from '../context/CmsContext';

interface AccuracyPerformanceViewProps {
  stats: PerformanceStats;
}

export function AccuracyPerformanceView({ stats }: AccuracyPerformanceViewProps) {
  const { t } = useCms();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-100">
          {t('dashboard.accuracy.heading')}
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          {t('dashboard.accuracy.description')}
        </p>
      </div>

      {/* Three distinct accuracy metrics */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="text-xs text-slate-400">{t('dashboard.accuracy.card1Title')}</div>
          <div className="mt-2 font-mono text-3xl font-bold text-sky-400">
            {stats.totalAnalyzed > 0 ? `${stats.avgAiConfidence}%` : '—'}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {t('dashboard.accuracy.card1Desc', { count: stats.totalAnalyzed })}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="text-xs text-slate-400">
            {t('dashboard.accuracy.card2Title')}
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-violet-400">
            {stats.historicalPredictionAccuracy !== null
              ? `${stats.historicalPredictionAccuracy}%`
              : t('dashboard.accuracy.card2Empty')}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {t('dashboard.accuracy.card2Desc', {
              correct: stats.correctPredictions,
              incorrect: stats.incorrectPredictions,
              verified: stats.verifiedCount,
            })}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="text-xs text-slate-400">
            {t('dashboard.accuracy.card3Title')}
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-400">
            {stats.verifiedWinningPercentage !== null
              ? `${stats.verifiedWinningPercentage}%`
              : t('dashboard.accuracy.card3Empty')}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {t('dashboard.accuracy.card3Desc', { taken: stats.verifiedTakenCount })}
          </p>
        </div>
      </div>

      {/* Breakdown by Market Type and Timeframe */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B1120] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            {t('dashboard.accuracy.marketTableTitle')}
          </h3>
          {stats.marketTypePerformance.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              {t('dashboard.accuracy.marketEmpty')}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="pb-2 font-medium">{t('other.accuracyColMarket')}</th>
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
            {t('dashboard.accuracy.tfTableTitle')}
          </h3>
          {stats.timeframePerformance.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              {t('dashboard.accuracy.tfEmpty')}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="pb-2 font-medium">{t('other.accuracyColTimeframe')}</th>
                    <th className="pb-2 text-right font-medium">Total Scans</th>
                    <th className="pb-2 text-right font-medium">Verified</th>
                    <th className="pb-2 text-right font-medium">Correct</th>
                    <th className="pb-2 text-right font-medium">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {stats.timeframePerformance.map((tf) => (
                    <tr key={tf.timeframe}>
                      <td className="py-2.5 font-mono font-semibold text-sky-300">
                        {tf.timeframe}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-300">
                        {tf.total}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-400">
                        {tf.verified}
                      </td>
                      <td className="py-2.5 text-right font-mono text-emerald-400">
                        {tf.correct}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-100">
                        {tf.accuracy !== null ? `${tf.accuracy}%` : '—'}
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
          {t('dashboard.accuracy.strategyTableTitle')}
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="pb-2 font-medium">{t('other.accuracyColStrategy')}</th>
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
