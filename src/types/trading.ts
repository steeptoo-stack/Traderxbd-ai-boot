export interface StrategyEvaluation {
  name: string;
  signal: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  strength: number;
  notes: string;
}

export interface CandlePoint {
  index: number;
  open: number;
  high: number;
  low: number;
  close: number;
  isForming?: boolean;
}

export interface ChartVisualMeta {
  candles: CandlePoint[];
  supportPrice?: number;
  resistancePrice?: number;
  ema9?: number[];
  ema21?: number[];
}

export interface TradingSignal {
  id: number;
  userId: number;
  source: 'extension' | 'screen_capture' | 'screenshot_upload' | string;
  detectedAsset: string;
  marketType: 'OTC' | 'REGULAR' | 'UNKNOWN' | string;
  timeframe: string;
  marketTrend: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS' | 'UNCLEAR' | string;
  selectedStrategy: string;
  nextCandlePrediction: 'UP' | 'DOWN' | 'UNCERTAIN' | string;
  recommendation: 'CALL' | 'PUT' | 'WAIT' | string;
  aiConfidence: number;
  supportLevel: string;
  resistanceLevel: string;
  trendStrength: 'STRONG' | 'MODERATE' | 'WEAK' | string;
  momentum: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'EXHAUSTION' | string;
  formingCandleState: string;
  completedCandlesSummary: string;
  otcNotes: string;
  bullishEvidence: string[];
  bearishEvidence: string[];
  strategyBreakdown: StrategyEvaluation[];
  reason: string;
  riskWarning: string;
  validityStatus: 'VALID' | 'LOW_CLARITY_WARNING' | 'CONFLICTING_SIGNALS' | string;
  tradeTaken: 'PENDING' | 'TAKEN' | 'NOT_TAKEN' | string;
  actualOutcome: 'UNVERIFIED' | 'CORRECT' | 'INCORRECT' | string;
  verified: boolean;
  chartMeta: ChartVisualMeta | null;
  createdAt: string;
  verifiedAt: string | null;
}

export interface StrategyStat {
  strategy: string;
  total: number;
  verified: number;
  correct: number;
  incorrect: number;
  accuracy: number | null;
}

export interface MarketTypeStat {
  marketType: string;
  total: number;
  verified: number;
  correct: number;
  accuracy: number | null;
}

export interface TimeframeStat {
  timeframe: string;
  total: number;
  verified: number;
  correct: number;
  accuracy: number | null;
}

export interface PerformanceStats {
  totalAnalyzed: number;
  callSignals: number;
  putSignals: number;
  waitSignals: number;
  correctPredictions: number;
  incorrectPredictions: number;
  verifiedCount: number;
  verifiedTakenCount: number;
  avgAiConfidence: number;
  historicalPredictionAccuracy: number | null;
  verifiedWinningPercentage: number | null;
  strategyPerformance: StrategyStat[];
  marketTypePerformance: MarketTypeStat[];
  timeframePerformance: TimeframeStat[];
}

export interface BotSettings {
  id?: number;
  botEnabled: boolean;
  strictFilterMode: boolean;
  otcDedicatedMode: boolean;
  minConfidenceThreshold: number;
  preferredTimeframeHint: string;
}

export interface ExtensionStatus {
  lastSeenAt: string;
  lastAsset: string | null;
  lastMarketType: string | null;
  lastTimeframe: string | null;
}
