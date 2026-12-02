import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import type { BotSettings } from '../types/trading';

interface SettingsViewProps {
  settings: BotSettings;
  onSave: (updates: Partial<BotSettings>) => Promise<void>;
}

export function SettingsView({ settings, onSave }: SettingsViewProps) {
  const [form, setForm] = useState<BotSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSave(form);
      setSavedMsg('Settings saved to PostgreSQL.');
      setTimeout(() => setSavedMsg(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-100">
          TraderXBD AI BOT Configuration
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Control strict trade filtering, dedicated OTC market handling, and minimum confluence thresholds. No manual market override is permitted.
        </p>
      </div>

      <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-[#0B1120]">
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              AI Bot Master Power
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Enable or pause live chart analysis across both the Web Terminal and connected Chrome Extension.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setForm((p) => ({ ...p, botEnabled: !p.botEnabled }))}
            className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              form.botEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {form.botEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              Strict Trade Filter Mode
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Automatically forces WAIT when strategies conflict, sideways compression lacks clear rejection, or confluence falls below threshold.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setForm((p) => ({ ...p, strictFilterMode: !p.strictFilterMode }))
            }
            className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              form.strictFilterMode
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            {form.strictFilterMode ? 'Enabled' : 'Relaxed'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              Dedicated OTC Market Analysis Mode
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Treats OTC charts separately from regular Forex, focusing strictly on visible OTC liquidity sweeps and warning about synthetic feed limitations.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setForm((p) => ({ ...p, otcDedicatedMode: !p.otcDedicatedMode }))
            }
            className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              form.otcDedicatedMode
                ? 'border-violet-500/40 bg-violet-500/15 text-violet-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            {form.otcDedicatedMode ? 'Dedicated OTC' : 'Standard'}
          </button>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between">
            <label htmlFor="minConf" className="text-sm font-semibold text-slate-100">
              Minimum Confidence Threshold for CALL / PUT
            </label>
            <span className="font-mono text-sm font-bold text-sky-400">
              {form.minConfidenceThreshold}%
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Any setup scoring below this threshold is downgraded to WAIT.
          </p>
          <input
            id="minConf"
            type="range"
            min={50}
            max={85}
            step={1}
            value={form.minConfidenceThreshold}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                minConfidenceThreshold: Number(e.target.value),
              }))
            }
            className="mt-3 w-full accent-sky-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <label htmlFor="tfHint" className="block text-sm font-semibold text-slate-100">
              Timeframe Detection Hint
            </label>
            <p className="mt-0.5 text-xs text-slate-400">
              Keep on AUTO to detect directly from the visible Quotex chart.
            </p>
          </div>
          <select
            id="tfHint"
            value={form.preferredTimeframeHint}
            onChange={(e) =>
              setForm((p) => ({ ...p, preferredTimeframeHint: e.target.value }))
            }
            className="rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 font-mono text-xs text-slate-100"
          >
            <option value="AUTO">AUTO (Read from Chart)</option>
            <option value="5s">5s</option>
            <option value="15s">15s</option>
            <option value="30s">30s</option>
            <option value="1m">1m</option>
            <option value="5m">5m</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
        {savedMsg && <span className="text-xs font-medium text-emerald-400">{savedMsg}</span>}
      </div>
    </form>
  );
}
