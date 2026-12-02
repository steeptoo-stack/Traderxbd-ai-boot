import { desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { signals, users } from './schema.ts';

const ACTIVE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AdminUserSummary {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  authProvider: string;
  emailVerified: boolean;
  isSuspended: boolean;
  suspendedReason: string;
  activityStatus: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string;
  lastLoginAt: string;
  stats: {
    totalAnalyses: number;
    callCount: number;
    putCount: number;
    waitCount: number;
    verifiedCount: number;
    correctCount: number;
    lastAnalysisAt: string | null;
  };
}

export interface AdminSignalFeedItem {
  id: number;
  userId: number;
  userFullName: string;
  userEmail: string;
  source: string;
  detectedAsset: string;
  marketType: string;
  timeframe: string;
  recommendation: string;
  aiConfidence: number;
  selectedStrategy: string;
  actualOutcome: string;
  createdAt: string;
}

export async function getAdminOverviewData() {
  try {
    const userRows = await db
      .select({
        id: users.id,
        uid: users.uid,
        fullName: users.fullName,
        email: users.email,
        authProvider: users.authProvider,
        emailVerified: users.emailVerified,
        isSuspended: users.isSuspended,
        suspendedReason: users.suspendedReason,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    const aggRows = await db
      .select({
        userId: signals.userId,
        totalAnalyses: sql<number>`count(*)::int`,
        callCount: sql<number>`sum(case when ${signals.recommendation} = 'CALL' then 1 else 0 end)::int`,
        putCount: sql<number>`sum(case when ${signals.recommendation} = 'PUT' then 1 else 0 end)::int`,
        waitCount: sql<number>`sum(case when ${signals.recommendation} = 'WAIT' then 1 else 0 end)::int`,
        verifiedCount: sql<number>`sum(case when ${signals.verified} = true then 1 else 0 end)::int`,
        correctCount: sql<number>`sum(case when ${signals.actualOutcome} = 'CORRECT' then 1 else 0 end)::int`,
        lastAnalysisAt: sql<Date | null>`max(${signals.createdAt})`,
      })
      .from(signals)
      .groupBy(signals.userId);

    const statsMap = new Map<number, (typeof aggRows)[number]>();
    for (const row of aggRows) {
      statsMap.set(row.userId, row);
    }

    const nowMs = Date.now();
    let activeUsers = 0;
    let inactiveUsers = 0;
    let suspendedUsers = 0;
    let verifiedUsers = 0;
    let totalAnalyses = 0;
    let totalCallSignals = 0;
    let totalPutSignals = 0;
    let totalWaitSignals = 0;

    const monitoredUsers: AdminUserSummary[] = userRows.map((u) => {
      const agg = statsMap.get(u.id);
      const lastLoginMs = new Date(u.lastLoginAt).getTime();
      const lastScanMs = agg?.lastAnalysisAt ? new Date(agg.lastAnalysisAt).getTime() : 0;
      const latestActivityMs = Math.max(lastLoginMs, lastScanMs);

      let activityStatus: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' = 'INACTIVE';
      if (u.isSuspended) {
        activityStatus = 'SUSPENDED';
        suspendedUsers += 1;
      } else if (nowMs - latestActivityMs <= ACTIVE_WINDOW_MS) {
        activityStatus = 'ACTIVE';
        activeUsers += 1;
      } else {
        inactiveUsers += 1;
      }

      if (u.emailVerified) {
        verifiedUsers += 1;
      }

      const userTotal = Number(agg?.totalAnalyses ?? 0);
      const userCall = Number(agg?.callCount ?? 0);
      const userPut = Number(agg?.putCount ?? 0);
      const userWait = Number(agg?.waitCount ?? 0);

      totalAnalyses += userTotal;
      totalCallSignals += userCall;
      totalPutSignals += userPut;
      totalWaitSignals += userWait;

      return {
        id: u.id,
        uid: u.uid,
        fullName: u.fullName || 'Trader',
        email: u.email,
        authProvider: u.authProvider,
        emailVerified: u.emailVerified,
        isSuspended: u.isSuspended,
        suspendedReason: u.suspendedReason,
        activityStatus,
        createdAt: new Date(u.createdAt).toISOString(),
        lastLoginAt: new Date(u.lastLoginAt).toISOString(),
        stats: {
          totalAnalyses: userTotal,
          callCount: userCall,
          putCount: userPut,
          waitCount: userWait,
          verifiedCount: Number(agg?.verifiedCount ?? 0),
          correctCount: Number(agg?.correctCount ?? 0),
          lastAnalysisAt: agg?.lastAnalysisAt
            ? new Date(agg.lastAnalysisAt).toISOString()
            : null,
        },
      };
    });

    const recentRows = await db
      .select({
        id: signals.id,
        userId: signals.userId,
        userFullName: users.fullName,
        userEmail: users.email,
        source: signals.source,
        detectedAsset: signals.detectedAsset,
        marketType: signals.marketType,
        timeframe: signals.timeframe,
        recommendation: signals.recommendation,
        aiConfidence: signals.aiConfidence,
        selectedStrategy: signals.selectedStrategy,
        actualOutcome: signals.actualOutcome,
        createdAt: signals.createdAt,
      })
      .from(signals)
      .innerJoin(users, eq(signals.userId, users.id))
      .orderBy(desc(signals.createdAt))
      .limit(100);

    const recentSignals: AdminSignalFeedItem[] = recentRows.map((s) => ({
      id: s.id,
      userId: s.userId,
      userFullName: s.userFullName || 'Trader',
      userEmail: s.userEmail,
      source: s.source,
      detectedAsset: s.detectedAsset,
      marketType: s.marketType,
      timeframe: s.timeframe,
      recommendation: s.recommendation,
      aiConfidence: s.aiConfidence,
      selectedStrategy: s.selectedStrategy,
      actualOutcome: s.actualOutcome,
      createdAt: new Date(s.createdAt).toISOString(),
    }));

    return {
      kpis: {
        totalUsers: userRows.length,
        activeUsers,
        inactiveUsers,
        suspendedUsers,
        verifiedUsers,
        totalAnalyses,
        totalCallSignals,
        totalPutSignals,
        totalWaitSignals,
      },
      users: monitoredUsers,
      recentSignals,
    };
  } catch (error) {
    console.error('Database query failed in getAdminOverviewData:', error);
    throw new Error('Failed to load Admin monitoring data.', { cause: error });
  }
}

export async function getAdminUserActivity(userId: number) {
  try {
    const userRows = await db
      .select({
        id: users.id,
        uid: users.uid,
        fullName: users.fullName,
        email: users.email,
        authProvider: users.authProvider,
        emailVerified: users.emailVerified,
        isSuspended: users.isSuspended,
        suspendedReason: users.suspendedReason,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const user = userRows[0];
    if (!user) return null;

    const userSignals = await db
      .select({
        id: signals.id,
        source: signals.source,
        detectedAsset: signals.detectedAsset,
        marketType: signals.marketType,
        timeframe: signals.timeframe,
        recommendation: signals.recommendation,
        aiConfidence: signals.aiConfidence,
        selectedStrategy: signals.selectedStrategy,
        tradeTaken: signals.tradeTaken,
        actualOutcome: signals.actualOutcome,
        createdAt: signals.createdAt,
      })
      .from(signals)
      .where(eq(signals.userId, userId))
      .orderBy(desc(signals.createdAt))
      .limit(100);

    return {
      user: {
        id: user.id,
        uid: user.uid,
        fullName: user.fullName || 'Trader',
        email: user.email,
        authProvider: user.authProvider,
        emailVerified: user.emailVerified,
        isSuspended: user.isSuspended,
        suspendedReason: user.suspendedReason,
        createdAt: new Date(user.createdAt).toISOString(),
        lastLoginAt: new Date(user.lastLoginAt).toISOString(),
      },
      signals: userSignals.map((s) => ({
        ...s,
        createdAt: new Date(s.createdAt).toISOString(),
      })),
    };
  } catch (error) {
    console.error('Database query failed in getAdminUserActivity:', error);
    throw new Error('Failed to load individual user activity.', { cause: error });
  }
}

export async function setUserSuspensionState(
  userId: number,
  suspended: boolean,
  reason = ''
) {
  try {
    const rows = await db
      .update(users)
      .set({
        isSuspended: suspended,
        suspendedReason: suspended ? reason.trim().slice(0, 200) : '',
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        isSuspended: users.isSuspended,
        suspendedReason: users.suspendedReason,
      });
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in setUserSuspensionState:', error);
    throw new Error('Failed to update account suspension status.', { cause: error });
  }
}

export async function deleteUserAccountById(userId: number) {
  try {
    const rows = await db
      .delete(users)
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
      });
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in deleteUserAccountById:', error);
    throw new Error('Failed to delete user account.', { cause: error });
  }
}
