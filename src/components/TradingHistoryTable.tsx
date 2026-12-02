import { useMemo, useState } from 'react';
import { CheckCircle2, Search, Trash2, XCircle } from 'lucide-react';
import type { TradingSignal } from '../types/trading';

interface TradingHistoryTableProps {
  signals: TradingSignal[];
  selectedSignalId: number | null;
  onSelectSignal: (signal: TradingSignal) => void;
  onVerify: (
    signalId: number,
    payload: {
      tradeTaken?: 'TAKEN' | 'NOT_TAKEN';
      actualOutcome?: 'CORRECT' | 'INCORRECT';
    }
  ) => Promise<void>;
  onDelete: (signalId: number) => Promise<void>;
}

export function TradingHistoryTable({
  signals,
  selectedSignalId,
  onSelectSignal,
  onVerify,
  onDelete,
}: TradingHistoryTableProps) {
  const [filter, setFilter] = useState<'ALL' | 'CALL' | 'PUT' | 'WAIT' | 'OTC' | 'VERIFIED'>('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return signals.filter((s) => {
      if (filter === 'CALL' && s.recommendation !== 'CALL') return false;
      if (filter === 'PUT' && s.recommendation !== 'PUT') return false;
      if (filter === 'WAIT' && s.recommendation !== 'WAIT') return false;
      if (filter === 'OTC' && s.marketType !== 'OTC') return false;
      if (filter === 'VERIFIED' && !s.verified) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          s.detectedAsset.toLowerCase().includes(q) ||
          s.selectedStrategy.toLowerCase().includes(q) ||
          s.reason.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [signals, filter, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B1120] p-1">
          {(['ALL', 'CALL', 'PUT', 'WAIT', 'OTC', 'VERIFIED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab === 'ALL' ? 'All Signals' : tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter detected asset or strategy"
            className="w-full rounded-lg border border-slate-800 bg-[#0B1120] py-2 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 focus:border-sky-500/50 focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-[#0B1120] p-10 text-center">
          <p className="text-sm font-medium text-slate-300">
            No matching analysis records found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Every Quotex chart scan is permanently recorded in PostgreSQL with full strategy breakdown and verification controls.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800/90 bg-[#0B1120]">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Date & Time</th>
                <th className="px-4 py-3 font-medium">Detected Market</th>
                <th className="px-4 py-3 font-medium">Type / TF</th>
                <th className="px-4 py-3 font-medium">Strategy</th>
                <th className="px-4 py-3 font-medium">Signal</th>
                <th className="px-4 py-3 font-medium text-right">Confidence</th>
                <th className="px-4 py-3 font-medium">Trade Status</th>
                <th className="px-4 py-3 font-medium">Verified Outcome</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((row) => {
                const isSelected = row.id === selectedSignalId;
                const sigColor =
                  row.recommendation === 'CALL'
                    ? 'text-emerald-400'
                    : row.recommendation === 'PUT'
                      ? 'text-rose-400'
                      : 'text-amber-400';

                return (
                  <tr
                    key={row.id}
                    onClick={() => onSelectSignal(row)}
                    className={`cursor-pointer transition-colors hover:bg-slate-800/35 ${
                      isSelected ? 'bg-sky-500/10' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-slate-400 whitespace-nowrap">
                      {new Date(row.createdAt).toLocaleString([], {
                        month: 'short',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-100">
                      {row.detectedAsset}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <span>{row.marketType}</span>
                      <span className="mx-1 text-slate-600">·</span>
                      <span className="font-mono">{row.timeframe}</span>
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-slate-300">
                      {row.selectedStrategy}
                    </td>
                    <td className={`px-4 py-3 font-bold ${sigColor}`}>
                      {row.recommendation}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">
                      {row.aiConfidence}%
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {row.tradeTaken}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          row.actualOutcome === 'CORRECT'
                            ? 'font-semibold text-emerald-400'
                            : row.actualOutcome === 'INCORRECT'
                              ? 'font-semibold text-rose-400'
                              : 'text-slate-500'
                        }
                      >
                        {row.verified ? row.actualOutcome : 'Unverified'}
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Mark Prediction Correct"
                          onClick={() =>
                            onVerify(row.id, { actualOutcome: 'CORRECT' })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-emerald-500/20 hover:text-emerald-400"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Mark Prediction Incorrect"
                          onClick={() =>
                            onVerify(row.id, { actualOutcome: 'INCORRECT' })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete record"
                          onClick={() => onDelete(row.id)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
