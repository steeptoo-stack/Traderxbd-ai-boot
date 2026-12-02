import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { ChartVisualMeta, StrategyEvaluation } from '../db/schema.ts';

export const STRATEGIES_CATALOG = [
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
] as const;

export interface ChartAnalysisInput {
  imageBase64: string;
  mimeType: string;
  domHintText?: string;
  strictFilterMode: boolean;
  otcDedicatedMode: boolean;
  minConfidenceThreshold: number;
  preferredTimeframeHint: string;
}

export interface ChartAnalysisResult {
  detectedAsset: string;
  marketType: 'OTC' | 'REGULAR' | 'UNKNOWN';
  timeframe: string;
  marketTrend: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS' | 'UNCLEAR';
  selectedStrategy: string;
  nextCandlePrediction: 'UP' | 'DOWN' | 'UNCERTAIN';
  recommendation: 'CALL' | 'PUT' | 'WAIT';
  aiConfidence: number;
  supportLevel: string;
  resistanceLevel: string;
  trendStrength: 'STRONG' | 'MODERATE' | 'WEAK';
  momentum: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'EXHAUSTION';
  formingCandleState: string;
  completedCandlesSummary: string;
  otcNotes: string;
  bullishEvidence: string[];
  bearishEvidence: string[];
  strategyBreakdown: StrategyEvaluation[];
  reason: string;
  riskWarning: string;
  validityStatus: 'VALID' | 'LOW_CLARITY_WARNING' | 'CONFLICTING_SIGNALS';
  chartMeta: ChartVisualMeta | null;
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const SYSTEM_INSTRUCTION = `You are TraderXBD AI BOT, an institutional-grade quantitative chart vision analyst specializing in binary options / short-horizon candlestick technical analysis on Quotex charts.

CRITICAL OPERATING RULES:
1. NEVER assume or invent a market pair. Read ONLY the currently visible trading chart in the screenshot. If the asset name or timeframe is obscured or not a valid candlestick chart, explicitly report "Unidentified Chart" or "Unknown" and set validityStatus to "LOW_CLARITY_WARNING" and recommendation to "WAIT".
2. OTC DEDICATED ANALYSIS: Check carefully for "(OTC)" or "OTC" labels anywhere in the chart header, watermark, or pair badge. If OTC is detected, set marketType to "OTC". Never substitute regular interbank Forex prices or fundamentals for OTC behavior. Analyze strictly the visible OTC synthetic candles, wick sweeps, round numbers, and short-term liquidity patterns, and state screenshot-only historical data limitations in otcNotes.
3. CANDLE SEPARATION: Analyze the latest COMPLETED candles separately from the CURRENT FORMING candle (the rightmost live ticking candle). Never confuse an unclosed forming wick with a confirmed breakout or engulfing close.
4. EVALUATE ALL 20 STRATEGIES INDEPENDENTLY:
   You MUST return an evaluation for all 20 strategies:
   1. Support and Resistance
   2. Supply and Demand Zones
   3. Breakout and Retest
   4. False Breakout Detection
   5. Trend Following
   6. Price Action
   7. Candlestick Pattern Recognition
   8. Bullish and Bearish Engulfing
   9. Pin Bar Reversal
   10. Hammer and Shooting Star
   11. Doji Analysis
   12. Inside Bar
   13. Liquidity Sweep Detection
   14. EMA 9 / EMA 21 / EMA 50
   15. RSI
   16. MACD
   17. Bollinger Bands
   18. Multi-Timeframe Confirmation
   19. Momentum Analysis
   20. Combined AI Confluence Strategy
   If an indicator (like RSI, MACD, EMA, Bollinger Bands) is not visibly plotted on the screenshot, evaluate its price-derived proxy or mark signal as "NEUTRAL" with notes explaining it is not plotted on the visible chart—never fabricate indicator readings that aren't visible!
5. STRICT SELECTIVITY & REALISTIC CONFIDENCE:
   - Never claim 95%, 99%, or 100% confidence. Realistic evidence-based confidence ranges from 25 to 86.
   - If signals conflict, price is trapped in choppy sideways compression, or price is slamming directly into an untested major support/resistance wall without confirmation, output recommendation: "WAIT" and nextCandlePrediction: "UNCERTAIN".
   - Never guarantee future candle direction. Always provide an honest, specific riskWarning.
6. VISUAL CANDLE RECONSTRUCTION:
   Extract ~18 to 24 approximate normalized candle points (open, high, low, close as realistic decimal numbers matching the visible Y-axis price scale if visible, or normalized 100-based price scale) representing the rightmost visible candles on the chart, marking the final rightmost candle with isForming: true, plus approximate supportPrice and resistancePrice.`;

export async function analyzeChartScreenshot(
  input: ChartAnalysisInput
): Promise<ChartAnalysisResult> {
  const ai = getGenAIClient();

  const cleanBase64 = input.imageBase64.replace(/^data:image\/\w+;base64,/, '');

  const promptText = [
    'Analyze the currently visible trading chart screenshot for TraderXBD AI BOT.',
    input.domHintText
      ? `Non-sensitive visible chart text hints from active tab (verify visually against image, ignore if mismatched): ${input.domHintText}`
      : 'No DOM hint provided; rely strictly on visual inspection of the screenshot.',
    `Settings context: strictFilterMode=${input.strictFilterMode}, otcDedicatedMode=${input.otcDedicatedMode}, minConfidenceThreshold=${input.minConfidenceThreshold}%, timeframeHint=${input.preferredTimeframeHint}.`,
    'Inspect the asset header, OTC vs Regular market label, timeframe, latest closed candles, rightmost forming candle, visible indicators, support/resistance, and all 20 strategies.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: input.mimeType || 'image/png',
            data: cleanBase64,
          },
        },
        { text: promptText },
      ],
    },
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isChartVisible: {
            type: Type.BOOLEAN,
            description: 'True only if a real trading candlestick/price chart is clearly visible.',
          },
          detectedAsset: {
            type: Type.STRING,
            description: 'Exact visible asset/pair name, or "Unidentified Chart".',
          },
          marketType: {
            type: Type.STRING,
            description: 'Must be one of: OTC, REGULAR, UNKNOWN',
          },
          timeframe: {
            type: Type.STRING,
            description: 'Visible chart timeframe e.g. 5s, 15s, 30s, 1m, 5m, or Unknown.',
          },
          marketTrend: {
            type: Type.STRING,
            description: 'Must be one of: UPTREND, DOWNTREND, SIDEWAYS, UNCLEAR',
          },
          selectedStrategy: {
            type: Type.STRING,
            description: 'Best matching strategy name from the 20-strategy catalog.',
          },
          nextCandlePrediction: {
            type: Type.STRING,
            description: 'Must be one of: UP, DOWN, UNCERTAIN',
          },
          recommendation: {
            type: Type.STRING,
            description: 'Must be one of: CALL, PUT, WAIT',
          },
          aiConfidence: {
            type: Type.INTEGER,
            description: 'Realistic evidence-based score 25-86. Never >= 90.',
          },
          supportLevel: { type: Type.STRING },
          resistanceLevel: { type: Type.STRING },
          trendStrength: {
            type: Type.STRING,
            description: 'Must be one of: STRONG, MODERATE, WEAK',
          },
          momentum: {
            type: Type.STRING,
            description: 'Must be one of: BULLISH, BEARISH, NEUTRAL, EXHAUSTION',
          },
          formingCandleState: { type: Type.STRING },
          completedCandlesSummary: { type: Type.STRING },
          otcNotes: { type: Type.STRING },
          bullishEvidence: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          bearishEvidence: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          strategyBreakdown: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                signal: { type: Type.STRING },
                strength: { type: Type.INTEGER },
                notes: { type: Type.STRING },
              },
              required: ['name', 'signal', 'strength', 'notes'],
            },
          },
          reason: { type: Type.STRING },
          riskWarning: { type: Type.STRING },
          validityStatus: {
            type: Type.STRING,
            description: 'Must be one of: VALID, LOW_CLARITY_WARNING, CONFLICTING_SIGNALS',
          },
          candles: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                open: { type: Type.NUMBER },
                high: { type: Type.NUMBER },
                low: { type: Type.NUMBER },
                close: { type: Type.NUMBER },
                isForming: { type: Type.BOOLEAN },
              },
              required: ['index', 'open', 'high', 'low', 'close'],
            },
          },
          supportPriceNum: { type: Type.NUMBER },
          resistancePriceNum: { type: Type.NUMBER },
        },
        required: [
          'isChartVisible',
          'detectedAsset',
          'marketType',
          'timeframe',
          'marketTrend',
          'selectedStrategy',
          'nextCandlePrediction',
          'recommendation',
          'aiConfidence',
          'supportLevel',
          'resistanceLevel',
          'trendStrength',
          'momentum',
          'formingCandleState',
          'completedCandlesSummary',
          'otcNotes',
          'bullishEvidence',
          'bearishEvidence',
          'strategyBreakdown',
          'reason',
          'riskWarning',
          'validityStatus',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('AI analysis returned an empty response.');
  }

  const parsed = JSON.parse(rawText);

  // Normalize & enforce strict server-side trade filter safeguards
  const marketType: ChartAnalysisResult['marketType'] =
    parsed.marketType === 'OTC' || parsed.marketType === 'REGULAR'
      ? parsed.marketType
      : 'UNKNOWN';

  const marketTrend: ChartAnalysisResult['marketTrend'] =
    parsed.marketTrend === 'UPTREND' ||
    parsed.marketTrend === 'DOWNTREND' ||
    parsed.marketTrend === 'SIDEWAYS'
      ? parsed.marketTrend
      : 'UNCLEAR';

  // Ensure all 20 strategies are present cleanly
  const rawBreakdown: StrategyEvaluation[] = Array.isArray(parsed.strategyBreakdown)
    ? parsed.strategyBreakdown
    : [];
  const breakdownMap = new Map<string, StrategyEvaluation>();
  for (const item of rawBreakdown) {
    if (item && typeof item.name === 'string') {
      const sig =
        item.signal === 'BULLISH' || item.signal === 'BEARISH' ? item.signal : 'NEUTRAL';
      breakdownMap.set(item.name.toLowerCase(), {
        name: item.name,
        signal: sig,
        strength: Math.min(10, Math.max(1, Number(item.strength) || 5)),
        notes: String(item.notes || 'Evaluated from visible price structure.'),
      });
    }
  }

  const normalizedBreakdown: StrategyEvaluation[] = STRATEGIES_CATALOG.map((stratName) => {
    const existing = breakdownMap.get(stratName.toLowerCase());
    if (existing) {
      return { ...existing, name: stratName };
    }
    return {
      name: stratName,
      signal: 'NEUTRAL',
      strength: 4,
      notes: 'No independent directional confirmation on the visible chart.',
    };
  });

  const bullishCount = normalizedBreakdown.filter((s) => s.signal === 'BULLISH').length;
  const bearishCount = normalizedBreakdown.filter((s) => s.signal === 'BEARISH').length;

  // Cap confidence strictly below 88% (never 95/99/100)
  let aiConfidence = Math.min(88, Math.max(20, Math.round(Number(parsed.aiConfidence) || 50)));

  let recommendation: ChartAnalysisResult['recommendation'] =
    parsed.recommendation === 'CALL' || parsed.recommendation === 'PUT'
      ? parsed.recommendation
      : 'WAIT';

  let nextCandlePrediction: ChartAnalysisResult['nextCandlePrediction'] =
    parsed.nextCandlePrediction === 'UP' || parsed.nextCandlePrediction === 'DOWN'
      ? parsed.nextCandlePrediction
      : 'UNCERTAIN';

  let validityStatus: ChartAnalysisResult['validityStatus'] =
    parsed.validityStatus === 'LOW_CLARITY_WARNING' ||
    parsed.validityStatus === 'CONFLICTING_SIGNALS'
      ? parsed.validityStatus
      : 'VALID';

  let reason = String(parsed.reason || '');
  let riskWarning = String(
    parsed.riskWarning ||
      'No financial outcome is guaranteed. Wait for candle close confirmation before risking capital.'
  );

  // Strict server-side trade filter enforcement
  if (!parsed.isChartVisible || parsed.detectedAsset === 'Unidentified Chart') {
    recommendation = 'WAIT';
    nextCandlePrediction = 'UNCERTAIN';
    validityStatus = 'LOW_CLARITY_WARNING';
    aiConfidence = Math.min(aiConfidence, 45);
    reason =
      reason ||
      'Chart image lacks clear candlestick structure or asset identification. Open a clear Quotex chart before scanning.';
  } else if (input.strictFilterMode) {
    const directionalSpread = Math.abs(bullishCount - bearishCount);
    const conflictingDirection =
      (recommendation === 'CALL' && bearishCount >= bullishCount) ||
      (recommendation === 'PUT' && bullishCount >= bearishCount) ||
      directionalSpread < 3;

    if (aiConfidence < input.minConfidenceThreshold || conflictingDirection) {
      recommendation = 'WAIT';
      nextCandlePrediction = 'UNCERTAIN';
      validityStatus = 'CONFLICTING_SIGNALS';
      reason = `${reason} [Strict Filter Applied: Insufficient confluence (${bullishCount} bullish vs ${bearishCount} bearish strategies, confidence ${aiConfidence}% vs ${input.minConfidenceThreshold}% threshold).]`;
    } else if (marketTrend === 'SIDEWAYS' && aiConfidence < Math.max(72, input.minConfidenceThreshold)) {
      recommendation = 'WAIT';
      nextCandlePrediction = 'UNCERTAIN';
      validityStatus = 'CONFLICTING_SIGNALS';
      reason = `${reason} [Strict Filter Applied: Sideways consolidation requires higher boundary reversal confluence.]`;
    }
  }

  let otcNotes = String(parsed.otcNotes || '');
  if (marketType === 'OTC' && input.otcDedicatedMode && !otcNotes) {
    otcNotes =
      'OTC Dedicated Mode Active: Analysis uses strictly the visible OTC chart candles and levels. OTC markets are broker-synthesized and do not track regular interbank Forex feeds; screenshot-only context limits multi-session backtesting.';
  }

  const candles = Array.isArray(parsed.candles)
    ? parsed.candles
        .filter(
          (c: Record<string, unknown>) =>
            c &&
            typeof c.open === 'number' &&
            typeof c.high === 'number' &&
            typeof c.low === 'number' &&
            typeof c.close === 'number'
        )
        .map((c: Record<string, unknown>, idx: number, arr: unknown[]) => ({
          index: typeof c.index === 'number' ? c.index : idx,
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close),
          isForming: typeof c.isForming === 'boolean' ? c.isForming : idx === arr.length - 1,
        }))
    : [];

  const chartMeta: ChartVisualMeta | null =
    candles.length > 0
      ? {
          candles,
          supportPrice:
            typeof parsed.supportPriceNum === 'number' ? parsed.supportPriceNum : undefined,
          resistancePrice:
            typeof parsed.resistancePriceNum === 'number' ? parsed.resistancePriceNum : undefined,
        }
      : null;

  return {
    detectedAsset: String(parsed.detectedAsset || 'Unidentified Chart'),
    marketType,
    timeframe: String(parsed.timeframe || 'Unknown'),
    marketTrend,
    selectedStrategy: String(parsed.selectedStrategy || 'Combined AI Confluence Strategy'),
    nextCandlePrediction,
    recommendation,
    aiConfidence,
    supportLevel: String(parsed.supportLevel || 'Unidentified'),
    resistanceLevel: String(parsed.resistanceLevel || 'Unidentified'),
    trendStrength:
      parsed.trendStrength === 'STRONG' || parsed.trendStrength === 'MODERATE'
        ? parsed.trendStrength
        : 'WEAK',
    momentum:
      parsed.momentum === 'BULLISH' ||
      parsed.momentum === 'BEARISH' ||
      parsed.momentum === 'EXHAUSTION'
        ? parsed.momentum
        : 'NEUTRAL',
    formingCandleState: String(parsed.formingCandleState || 'Live forming candle not clearly isolated.'),
    completedCandlesSummary: String(
      parsed.completedCandlesSummary || 'Recent completed candles evaluated from visible chart.'
    ),
    otcNotes,
    bullishEvidence: Array.isArray(parsed.bullishEvidence)
      ? parsed.bullishEvidence.map(String).slice(0, 6)
      : [],
    bearishEvidence: Array.isArray(parsed.bearishEvidence)
      ? parsed.bearishEvidence.map(String).slice(0, 6)
      : [],
    strategyBreakdown: normalizedBreakdown,
    reason,
    riskWarning,
    validityStatus,
    chartMeta,
  };
}

export interface SignalRecord {
  id: number;
  marketType: string;
  timeframe: string;
  selectedStrategy: string;
  recommendation: string;
  aiConfidence: number;
  tradeTaken: string;
  actualOutcome: string;
  verified: boolean;
}

export function computePerformanceMetrics(rows: SignalRecord[]) {
  const totalAnalyzed = rows.length;
  const callSignals = rows.filter((r) => r.recommendation === 'CALL').length;
  const putSignals = rows.filter((r) => r.recommendation === 'PUT').length;
  const waitSignals = rows.filter((r) => r.recommendation === 'WAIT').length;

  const verifiedDirectional = rows.filter(
    (r) =>
      r.verified &&
      (r.actualOutcome === 'CORRECT' || r.actualOutcome === 'INCORRECT')
  );
  const correctPredictions = verifiedDirectional.filter(
    (r) => r.actualOutcome === 'CORRECT'
  ).length;
  const incorrectPredictions = verifiedDirectional.filter(
    (r) => r.actualOutcome === 'INCORRECT'
  ).length;

  const verifiedTakenTrades = verifiedDirectional.filter((r) => r.tradeTaken === 'TAKEN');
  const takenWins = verifiedTakenTrades.filter((r) => r.actualOutcome === 'CORRECT').length;

  const avgAiConfidence =
    totalAnalyzed > 0
      ? Math.round(rows.reduce((sum, r) => sum + r.aiConfidence, 0) / totalAnalyzed)
      : 0;

  const historicalPredictionAccuracy =
    verifiedDirectional.length > 0
      ? Math.round((correctPredictions / verifiedDirectional.length) * 1000) / 10
      : null;

  const verifiedWinningPercentage =
    verifiedTakenTrades.length > 0
      ? Math.round((takenWins / verifiedTakenTrades.length) * 1000) / 10
      : null;

  const byStrategyMap = new Map<
    string,
    { strategy: string; total: number; verified: number; correct: number; incorrect: number }
  >();

  for (const name of STRATEGIES_CATALOG) {
    byStrategyMap.set(name, {
      strategy: name,
      total: 0,
      verified: 0,
      correct: 0,
      incorrect: 0,
    });
  }

  const byMarketTypeMap = new Map<
    string,
    { marketType: string; total: number; verified: number; correct: number }
  >();
  const byTimeframeMap = new Map<
    string,
    { timeframe: string; total: number; verified: number; correct: number }
  >();

  for (const r of rows) {
    const stratEntry = byStrategyMap.get(r.selectedStrategy) ?? {
      strategy: r.selectedStrategy,
      total: 0,
      verified: 0,
      correct: 0,
      incorrect: 0,
    };
    stratEntry.total += 1;
    if (r.verified && (r.actualOutcome === 'CORRECT' || r.actualOutcome === 'INCORRECT')) {
      stratEntry.verified += 1;
      if (r.actualOutcome === 'CORRECT') stratEntry.correct += 1;
      if (r.actualOutcome === 'INCORRECT') stratEntry.incorrect += 1;
    }
    byStrategyMap.set(r.selectedStrategy, stratEntry);

    const mKey = r.marketType || 'UNKNOWN';
    const mEntry = byMarketTypeMap.get(mKey) ?? {
      marketType: mKey,
      total: 0,
      verified: 0,
      correct: 0,
    };
    mEntry.total += 1;
    if (r.verified && (r.actualOutcome === 'CORRECT' || r.actualOutcome === 'INCORRECT')) {
      mEntry.verified += 1;
      if (r.actualOutcome === 'CORRECT') mEntry.correct += 1;
    }
    byMarketTypeMap.set(mKey, mEntry);

    const tfKey = r.timeframe || 'Unknown';
    const tfEntry = byTimeframeMap.get(tfKey) ?? {
      timeframe: tfKey,
      total: 0,
      verified: 0,
      correct: 0,
    };
    tfEntry.total += 1;
    if (r.verified && (r.actualOutcome === 'CORRECT' || r.actualOutcome === 'INCORRECT')) {
      tfEntry.verified += 1;
      if (r.actualOutcome === 'CORRECT') tfEntry.correct += 1;
    }
    byTimeframeMap.set(tfKey, tfEntry);
  }

  return {
    totalAnalyzed,
    callSignals,
    putSignals,
    waitSignals,
    correctPredictions,
    incorrectPredictions,
    verifiedCount: verifiedDirectional.length,
    verifiedTakenCount: verifiedTakenTrades.length,
    avgAiConfidence,
    historicalPredictionAccuracy,
    verifiedWinningPercentage,
    strategyPerformance: Array.from(byStrategyMap.values()).map((s) => ({
      ...s,
      accuracy: s.verified > 0 ? Math.round((s.correct / s.verified) * 1000) / 10 : null,
    })),
    marketTypePerformance: Array.from(byMarketTypeMap.values()).map((m) => ({
      ...m,
      accuracy: m.verified > 0 ? Math.round((m.correct / m.verified) * 1000) / 10 : null,
    })),
    timeframePerformance: Array.from(byTimeframeMap.values()).map((t) => ({
      ...t,
      accuracy: t.verified > 0 ? Math.round((t.correct / t.verified) * 1000) / 10 : null,
    })),
  };
}
