import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { ChartVisualMeta, signals, StrategyEvaluation } from './schema.ts';

export interface CreateSignalInput {
  userId: number;
  source: string;
  detectedAsset: string;
  marketType: string;
  timeframe: string;
  marketTrend: string;
  selectedStrategy: string;
  nextCandlePrediction: string;
  recommendation: string;
  aiConfidence: number;
  supportLevel: string;
  resistanceLevel: string;
  trendStrength: string;
  momentum: string;
  formingCandleState: string;
  completedCandlesSummary: string;
  otcNotes: string;
  bullishEvidence: string[];
  bearishEvidence: string[];
  strategyBreakdown: StrategyEvaluation[];
  reason: string;
  riskWarning: string;
  validityStatus: string;
  chartMeta: ChartVisualMeta | null;
}

export async function createSignal(input: CreateSignalInput) {
  try {
    const rows = await db
      .insert(signals)
      .values({
        userId: input.userId,
        source: input.source,
        detectedAsset: input.detectedAsset,
        marketType: input.marketType,
        timeframe: input.timeframe,
        marketTrend: input.marketTrend,
        selectedStrategy: input.selectedStrategy,
        nextCandlePrediction: input.nextCandlePrediction,
        recommendation: input.recommendation,
        aiConfidence: input.aiConfidence,
        supportLevel: input.supportLevel,
        resistanceLevel: input.resistanceLevel,
        trendStrength: input.trendStrength,
        momentum: input.momentum,
        formingCandleState: input.formingCandleState,
        completedCandlesSummary: input.completedCandlesSummary,
        otcNotes: input.otcNotes,
        bullishEvidence: input.bullishEvidence,
        bearishEvidence: input.bearishEvidence,
        strategyBreakdown: input.strategyBreakdown,
        reason: input.reason,
        riskWarning: input.riskWarning,
        validityStatus: input.validityStatus,
        chartMeta: input.chartMeta,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database query failed in createSignal:', error);
    throw new Error('Failed to persist signal analysis.', { cause: error });
  }
}

export async function listUserSignals(userId: number, limitCount = 100) {
  try {
    return await db
      .select()
      .from(signals)
      .where(eq(signals.userId, userId))
      .orderBy(desc(signals.createdAt))
      .limit(limitCount);
  } catch (error) {
    console.error('Database query failed in listUserSignals:', error);
    throw new Error('Failed to load trading signal history.', { cause: error });
  }
}

export async function updateSignalVerification(
  userId: number,
  signalId: number,
  updates: {
    tradeTaken?: 'PENDING' | 'TAKEN' | 'NOT_TAKEN';
    actualOutcome?: 'UNVERIFIED' | 'CORRECT' | 'INCORRECT';
  }
) {
  try {
    const isVerified =
      updates.actualOutcome === 'CORRECT' || updates.actualOutcome === 'INCORRECT';

    const setValues: {
      tradeTaken?: string;
      actualOutcome?: string;
      verified?: boolean;
      verifiedAt?: Date | null;
    } = {};

    if (updates.tradeTaken) {
      setValues.tradeTaken = updates.tradeTaken;
    }
    if (updates.actualOutcome) {
      setValues.actualOutcome = updates.actualOutcome;
      setValues.verified = isVerified;
      setValues.verifiedAt = isVerified ? new Date() : null;
    }

    const rows = await db
      .update(signals)
      .set(setValues)
      .where(and(eq(signals.id, signalId), eq(signals.userId, userId)))
      .returning();

    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateSignalVerification:', error);
    throw new Error('Failed to update signal verification status.', { cause: error });
  }
}

export async function deleteUserSignal(userId: number, signalId: number) {
  try {
    const rows = await db
      .delete(signals)
      .where(and(eq(signals.id, signalId), eq(signals.userId, userId)))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in deleteUserSignal:', error);
    throw new Error('Failed to delete signal record.', { cause: error });
  }
}
