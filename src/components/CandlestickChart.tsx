import { useState } from 'react';
import type { CandlePoint, ChartVisualMeta } from '../types/trading';

interface CandlestickChartProps {
  chartMeta: ChartVisualMeta | null;
  detectedAsset: string;
  marketType: string;
  timeframe: string;
  recommendation: string;
}

export function CandlestickChart({
  chartMeta,
  detectedAsset,
  marketType,
  timeframe,
  recommendation,
}: CandlestickChartProps) {
  const [hovered, setHovered] = useState<CandlePoint | null>(null);

  const candles = chartMeta?.candles ?? [];
  if (candles.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-slate-800/80 bg-[#070B16] p-6 text-center">
        <div>
          <p className="text-sm font-medium text-slate-300">
            Visual Candle Structure Unavailable
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Capture or upload a clear Quotex candlestick chart to render extracted price levels and candle geometry.
          </p>
        </div>
      </div>
    );
  }

  const width = 760;
  const height = 270;
  const padLeft = 18;
  const padRight = 68;
  const padTop = 20;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  if (typeof chartMeta?.resistancePrice === 'number') highs.push(chartMeta.resistancePrice);
  if (typeof chartMeta?.supportPrice === 'number') lows.push(chartMeta.supportPrice);

  const maxP = Math.max(...highs);
  const minP = Math.min(...lows);
  const span = maxP - minP || 1;
  const yPad = span * 0.08;
  const topPrice = maxP + yPad;
  const botPrice = minP - yPad;
  const totalSpan = topPrice - botPrice || 1;

  const toY = (price: number) =>
    padTop + ((topPrice - price) / totalSpan) * plotH;

  const slotW = plotW / candles.length;
  const bodyW = Math.max(6, Math.min(18, slotW * 0.58));

  const gridPrices = [0, 0.25, 0.5, 0.75, 1].map(
    (ratio) => topPrice - ratio * totalSpan
  );

  const formatPrice = (p: number) => {
    if (p >= 100) return p.toFixed(2);
    if (p >= 1) return p.toFixed(4);
    return p.toFixed(5);
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#070B16] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-100">{detectedAsset}</span>
          <span aria-hidden="true">·</span>
          <span>{marketType}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{timeframe}</span>
          <span aria-hidden="true">·</span>
          <span>Extracted Visible Structure</span>
        </div>

        <div className="flex items-center gap-4 font-mono text-[11px] text-slate-400">
          {hovered ? (
            <>
              <span>O: {formatPrice(hovered.open)}</span>
              <span>H: {formatPrice(hovered.high)}</span>
              <span>L: {formatPrice(hovered.low)}</span>
              <span>C: {formatPrice(hovered.close)}</span>
              {hovered.isForming && (
                <span className="text-sky-400">Forming Candle</span>
              )}
            </>
          ) : (
            <span>Hover candles for extracted OHLC</span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-64 w-full min-w-[540px]"
          role="img"
          aria-label={`Candlestick structure for ${detectedAsset}`}
        >
          {gridPrices.map((gp, idx) => {
            const y = toY(gp);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(148,163,184,0.08)"
                  strokeWidth="1"
                />
                <text
                  x={width - padRight + 6}
                  y={y + 3}
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatPrice(gp)}
                </text>
              </g>
            );
          })}

          {typeof chartMeta?.resistancePrice === 'number' && (
            <g>
              <line
                x1={padLeft}
                y1={toY(chartMeta.resistancePrice)}
                x2={width - padRight}
                y2={toY(chartMeta.resistancePrice)}
                stroke="#ef4444"
                strokeOpacity="0.65"
                strokeDasharray="5 4"
                strokeWidth="1.2"
              />
              <text
                x={padLeft + 4}
                y={toY(chartMeta.resistancePrice) - 5}
                fill="#f87171"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                RES {formatPrice(chartMeta.resistancePrice)}
              </text>
            </g>
          )}

          {typeof chartMeta?.supportPrice === 'number' && (
            <g>
              <line
                x1={padLeft}
                y1={toY(chartMeta.supportPrice)}
                x2={width - padRight}
                y2={toY(chartMeta.supportPrice)}
                stroke="#10b981"
                strokeOpacity="0.65"
                strokeDasharray="5 4"
                strokeWidth="1.2"
              />
              <text
                x={padLeft + 4}
                y={toY(chartMeta.supportPrice) + 12}
                fill="#34d399"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                SUP {formatPrice(chartMeta.supportPrice)}
              </text>
            </g>
          )}

          {candles.map((c, idx) => {
            const cx = padLeft + idx * slotW + slotW / 2;
            const isBull = c.close >= c.open;
            const color = isBull ? '#10b981' : '#ef4444';
            const yHigh = toY(c.high);
            const yLow = toY(c.low);
            const yOpen = toY(c.open);
            const yClose = toY(c.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(2, Math.abs(yOpen - yClose));

            return (
              <g
                key={idx}
                onMouseEnter={() => setHovered(c)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-crosshair"
              >
                {c.isForming && (
                  <rect
                    x={cx - bodyW / 2 - 4}
                    y={padTop}
                    width={bodyW + 8}
                    height={plotH}
                    fill="rgba(56, 189, 248, 0.08)"
                    stroke="rgba(56, 189, 248, 0.3)"
                    strokeDasharray="3 3"
                    rx="3"
                  />
                )}
                <line
                  x1={cx}
                  y1={yHigh}
                  x2={cx}
                  y2={yLow}
                  stroke={color}
                  strokeWidth="1.5"
                />
                <rect
                  x={cx - bodyW / 2}
                  y={bodyTop}
                  width={bodyW}
                  height={bodyH}
                  fill={color}
                  fillOpacity={c.isForming ? 0.72 : 0.92}
                  stroke={c.isForming ? '#38bdf8' : color}
                  strokeWidth={c.isForming ? 1.2 : 0.5}
                  rx="1.5"
                />
                {c.isForming && (
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    LIVE ({recommendation})
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
