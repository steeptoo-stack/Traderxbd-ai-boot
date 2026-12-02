import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createSignal,
  deleteUserSignal,
  listUserSignals,
  updateSignalVerification,
} from './src/db/signals.ts';
import {
  deleteUserAccountById,
  getAdminOverviewData,
  getAdminUserActivity,
  setUserSuspensionState,
} from './src/db/admin.ts';
import {
  getUserSettings,
  regenerateExtensionToken,
  updateUserFullName,
  updateUserSettings,
  upsertUserOnAuth,
} from './src/db/users.ts';
import {
  createCmsCustomBlock,
  deleteCmsCustomBlock,
  getAdminCmsState,
  getPublishedCmsPayload,
  listCmsVersionsForKey,
  publishCmsKeys,
  resetCmsItemToDefault,
  restoreCmsVersion,
  saveCmsItemsBatch,
  updateCmsCustomBlock,
} from './src/db/cms.ts';
import {
  bootstrapAdminCredential,
  checkAdminRateLimit,
  clearAdminLoginFailures,
  getAdminConfigStatus,
  issueAdminToken,
  recordAdminLoginFailure,
  verifySuperAdminLogin,
} from './src/lib/admin-auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  AdminRequest,
  AuthRequest,
  requireAuthOrExtension,
  requireFirebaseTokenForSync,
  requireSuperAdmin,
} from './src/middleware/auth.ts';
import {
  analyzeChartScreenshot,
  computePerformanceMetrics,
} from './src/services/chartAnalyzer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ExtensionActivity {
  lastSeenAt: string;
  lastAsset: string | null;
  lastMarketType: string | null;
  lastTimeframe: string | null;
}

const userSockets = new Map<number, Set<WebSocket>>();
const extensionActivity = new Map<number, ExtensionActivity>();

function registerSocket(userId: number, ws: WebSocket) {
  let set = userSockets.get(userId);
  if (!set) {
    set = new Set();
    userSockets.set(userId, set);
  }
  set.add(ws);
}

function unregisterSocket(userId: number, ws: WebSocket) {
  const set = userSockets.get(userId);
  if (!set) return;
  set.delete(ws);
  if (set.size === 0) {
    userSockets.delete(userId);
  }
}

function broadcastToUser(userId: number, payload: unknown) {
  const set = userSockets.get(userId);
  if (!set) return;
  const serialized = JSON.stringify(payload);
  for (const client of set) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

function broadcastCmsUpdate() {
  const serialized = JSON.stringify({ type: 'CMS_UPDATED', ts: Date.now() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

function disconnectUserSockets(userId: number) {
  const set = userSockets.get(userId);
  if (!set) return;
  for (const client of set) {
    try {
      client.close(4003, 'Session terminated');
    } catch {
      // ignore close errors
    }
  }
  userSockets.delete(userId);
}

wss.on('connection', (ws) => {
  let authenticatedUserId: number | null = null;

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg?.type === 'AUTH' && typeof msg.token === 'string') {
        const decoded = await adminAuth.verifyIdToken(msg.token);
        if (!decoded.email || !decoded.email_verified) {
          ws.send(
            JSON.stringify({
              type: 'AUTH_ERROR',
              error: 'Email verification required before connecting live sync.',
            })
          );
          return;
        }
        const signInProvider =
          typeof decoded.firebase?.sign_in_provider === 'string'
            ? decoded.firebase.sign_in_provider
            : 'password';
        const fullName = typeof decoded.name === 'string' ? decoded.name : '';
        const dbUser = await upsertUserOnAuth({
          uid: decoded.uid,
          email: decoded.email,
          fullName,
          authProvider: signInProvider,
          emailVerified: true,
          touchLastLogin: false,
        });
        if (dbUser.isSuspended) {
          ws.send(
            JSON.stringify({
              type: 'AUTH_ERROR',
              error: 'Account suspended by administrator.',
            })
          );
          return;
        }
        authenticatedUserId = dbUser.id;
        registerSocket(dbUser.id, ws);
        ws.send(
          JSON.stringify({
            type: 'AUTH_OK',
            extensionStatus: extensionActivity.get(dbUser.id) || null,
          })
        );
      }
    } catch {
      ws.send(JSON.stringify({ type: 'AUTH_ERROR', error: 'Invalid WebSocket token' }));
    }
  });

  ws.on('close', () => {
    if (authenticatedUserId !== null) {
      unregisterSocket(authenticatedUserId, ws);
    }
  });
});

// Ensure Google Sign-In popup communication works across browser environments
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  }
  next();
});

// Strict origin-aware CORS for Chrome Extension & App Origins (never wildcard on auth routes)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const appUrl = process.env.APP_URL?.replace(/\/+$/, '');
  const frontendUrl = process.env.FRONTEND_URL?.replace(/\/+$/, '');
  const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const isAllowedExtension =
    typeof origin === 'string' && origin.startsWith('chrome-extension://');
  const isSameOrigin =
    typeof origin === 'string' &&
    (origin === 'http://localhost:3000' ||
      origin === 'http://127.0.0.1:3000' ||
      origin === appUrl ||
      origin === frontendUrl ||
      extraOrigins.includes(origin) ||
      origin.endsWith('.run.app') ||
      origin.endsWith('.vercel.app') ||
      origin.endsWith('.onrender.com'));

  if (origin && (isAllowedExtension || isSameOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-TraderXBD-Key'
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'TraderXBD AI BOT' });
});

// Public read-only published CMS content (never returns drafts, audit logs, or admin metadata)
app.get('/api/cms/published', async (_req, res) => {
  try {
    const payload = await getPublishedCmsPayload();
    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load website content';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/sync-profile', requireFirebaseTokenForSync, async (req: AuthRequest, res) => {
  try {
    const decoded = req.firebaseDecoded!;
    const requestedName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';
    const user = await upsertUserOnAuth({
      uid: decoded.uid,
      email: decoded.email,
      fullName: requestedName || decoded.fullName,
      authProvider: decoded.authProvider,
      emailVerified: decoded.emailVerified,
    });
    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        authProvider: user.authProvider,
        emailVerified: user.emailVerified,
        isSuspended: user.isSuspended,
        suspendedReason: user.suspendedReason,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to sync profile';
    res.status(500).json({ error: message });
  }
});

app.get('/api/auth/me', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const settings = await getUserSettings(user.id);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        authProvider: user.authProvider,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        extensionToken: user.extensionToken,
      },
      settings,
      extensionStatus: extensionActivity.get(user.id) || null,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load profile';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/auth/profile', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const fullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';
    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    const updated = await updateUserFullName(req.dbUser!.id, fullName);
    if (!updated) {
      return res.status(404).json({ error: 'User profile not found.' });
    }
    res.json({
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        authProvider: updated.authProvider,
        emailVerified: updated.emailVerified,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update profile';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/regenerate-key', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const updated = await regenerateExtensionToken(req.dbUser!.id);
    res.json({ extensionToken: updated.extensionToken });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to regenerate key';
    res.status(500).json({ error: message });
  }
});

app.get('/api/settings', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const settings = await getUserSettings(req.dbUser!.id);
    res.json({ settings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load settings';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/settings', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const updates: {
      botEnabled?: boolean;
      strictFilterMode?: boolean;
      otcDedicatedMode?: boolean;
      minConfidenceThreshold?: number;
      preferredTimeframeHint?: string;
    } = {};

    if (typeof body.botEnabled === 'boolean') updates.botEnabled = body.botEnabled;
    if (typeof body.strictFilterMode === 'boolean') updates.strictFilterMode = body.strictFilterMode;
    if (typeof body.otcDedicatedMode === 'boolean') updates.otcDedicatedMode = body.otcDedicatedMode;
    if (typeof body.minConfidenceThreshold === 'number') {
      updates.minConfidenceThreshold = Math.min(85, Math.max(50, Math.round(body.minConfidenceThreshold)));
    }
    if (typeof body.preferredTimeframeHint === 'string') {
      updates.preferredTimeframeHint = body.preferredTimeframeHint.slice(0, 16);
    }

    const settings = await updateUserSettings(req.dbUser!.id, updates);
    broadcastToUser(req.dbUser!.id, { type: 'SETTINGS_UPDATED', settings });
    res.json({ settings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update settings';
    res.status(500).json({ error: message });
  }
});

app.post('/api/analyze', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const { imageBase64, mimeType, source, domHintText } = req.body || {};

    if (typeof imageBase64 !== 'string' || imageBase64.length < 100) {
      return res.status(400).json({ error: 'Valid chart screenshot data is required.' });
    }

    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
    const safeMime =
      typeof mimeType === 'string' && allowedMimes.includes(mimeType) ? mimeType : 'image/png';

    const allowedSources = ['extension', 'screen_capture', 'screenshot_upload'];
    const safeSource =
      typeof source === 'string' && allowedSources.includes(source) ? source : 'screen_capture';

    const settings = await getUserSettings(user.id);
    if (!settings.botEnabled) {
      return res
        .status(403)
        .json({ error: 'TraderXBD AI BOT is currently turned OFF in Settings.' });
    }

    const analysis = await analyzeChartScreenshot({
      imageBase64,
      mimeType: safeMime,
      domHintText: typeof domHintText === 'string' ? domHintText.slice(0, 300) : undefined,
      strictFilterMode: settings.strictFilterMode,
      otcDedicatedMode: settings.otcDedicatedMode,
      minConfidenceThreshold: settings.minConfidenceThreshold,
      preferredTimeframeHint: settings.preferredTimeframeHint,
    });

    const saved = await createSignal({
      userId: user.id,
      source: safeSource,
      ...analysis,
    });

    if (safeSource === 'extension') {
      const activity: ExtensionActivity = {
        lastSeenAt: new Date().toISOString(),
        lastAsset: saved.detectedAsset,
        lastMarketType: saved.marketType,
        lastTimeframe: saved.timeframe,
      };
      extensionActivity.set(user.id, activity);
      broadcastToUser(user.id, { type: 'EXTENSION_STATUS', extensionStatus: activity });
    }

    broadcastToUser(user.id, { type: 'SIGNAL_CREATED', signal: saved });

    return res.status(201).json({ signal: saved });
  } catch (error: unknown) {
    console.error('Chart analysis error:', error);
    const message = error instanceof Error ? error.message : 'Chart analysis failed.';
    return res.status(500).json({ error: message });
  }
});

app.get('/api/signals', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const rows = await listUserSignals(req.dbUser!.id, 200);
    const stats = computePerformanceMetrics(rows);
    res.json({
      signals: rows,
      stats,
      extensionStatus: extensionActivity.get(req.dbUser!.id) || null,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch signals';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/signals/:id/verify', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const signalId = Number(req.params.id);
    if (!Number.isInteger(signalId) || signalId <= 0) {
      return res.status(400).json({ error: 'Invalid signal ID.' });
    }

    const { tradeTaken, actualOutcome } = req.body || {};
    const validTrade = ['PENDING', 'TAKEN', 'NOT_TAKEN'];
    const validOutcome = ['UNVERIFIED', 'CORRECT', 'INCORRECT'];

    const updates: {
      tradeTaken?: 'PENDING' | 'TAKEN' | 'NOT_TAKEN';
      actualOutcome?: 'UNVERIFIED' | 'CORRECT' | 'INCORRECT';
    } = {};

    if (typeof tradeTaken === 'string' && validTrade.includes(tradeTaken)) {
      updates.tradeTaken = tradeTaken as 'PENDING' | 'TAKEN' | 'NOT_TAKEN';
    }
    if (typeof actualOutcome === 'string' && validOutcome.includes(actualOutcome)) {
      updates.actualOutcome = actualOutcome as 'UNVERIFIED' | 'CORRECT' | 'INCORRECT';
    }

    if (!updates.tradeTaken && !updates.actualOutcome) {
      return res.status(400).json({ error: 'No valid verification fields provided.' });
    }

    const updated = await updateSignalVerification(req.dbUser!.id, signalId, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Signal not found.' });
    }

    const allRows = await listUserSignals(req.dbUser!.id, 200);
    const stats = computePerformanceMetrics(allRows);

    broadcastToUser(req.dbUser!.id, { type: 'SIGNAL_UPDATED', signal: updated });
    return res.json({ signal: updated, stats });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to verify signal';
    return res.status(500).json({ error: message });
  }
});

app.delete('/api/signals/:id', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const signalId = Number(req.params.id);
    if (!Number.isInteger(signalId) || signalId <= 0) {
      return res.status(400).json({ error: 'Invalid signal ID.' });
    }
    const deleted = await deleteUserSignal(req.dbUser!.id, signalId);
    if (!deleted) {
      return res.status(404).json({ error: 'Signal not found.' });
    }
    res.json({ deletedId: signalId });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete signal';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// SUPER ADMIN AUTHENTICATION & MONITORING API (Strictly Isolated from Users)
// ============================================================================

app.get('/api/admin/status', async (_req, res) => {
  const status = await getAdminConfigStatus();
  res.json(status);
});

app.post('/api/admin/bootstrap', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    const created = await bootstrapAdminCredential(username, password);
    const session = issueAdminToken(created.username);
    return res.status(201).json({
      username: created.username,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to initialize Super Admin.';
    return res.status(403).json({ error: message });
  }
});

app.post('/api/admin/login', async (req, res) => {
  const ipKey = req.ip || req.socket.remoteAddress || 'unknown';
  const rate = checkAdminRateLimit(ipKey);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Too many failed login attempts. Try again in ${rate.retryAfterSec}s.`,
    });
  }

  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Super Admin username and password are required.' });
    }

    const result = await verifySuperAdminLogin(username, password);
    if (!result.valid || !result.username) {
      recordAdminLoginFailure(ipKey);
      return res.status(401).json({ error: 'Invalid Super Admin credentials.' });
    }

    clearAdminLoginFailures(ipKey);
    const session = issueAdminToken(result.username);
    return res.json({
      username: result.username,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Admin login failed.';
    return res.status(500).json({ error: message });
  }
});

app.get('/api/admin/session', requireSuperAdmin, (req: AdminRequest, res) => {
  res.json({
    authenticated: true,
    username: req.adminSession!.username,
    expiresAt: new Date(req.adminSession!.exp).toISOString(),
  });
});

app.get('/api/admin/overview', requireSuperAdmin, async (_req: AdminRequest, res) => {
  try {
    const overview = await getAdminOverviewData();
    res.json(overview);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load admin overview';
    res.status(500).json({ error: message });
  }
});

app.get('/api/admin/users/:id/activity', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    const detail = await getAdminUserActivity(userId);
    if (!detail) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    res.json(detail);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load user activity';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/admin/users/:id/suspend', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    const { suspended, reason } = req.body || {};
    if (typeof suspended !== 'boolean') {
      return res.status(400).json({ error: 'Boolean "suspended" state is required.' });
    }
    const updated = await setUserSuspensionState(
      userId,
      suspended,
      typeof reason === 'string' ? reason : ''
    );
    if (!updated) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    if (suspended) {
      disconnectUserSockets(userId);
      await adminAuth.revokeRefreshTokens(updated.uid).catch(() => {});
    }

    res.json({ user: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update suspension';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/admin/users/:id', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    const deleted = await deleteUserAccountById(userId);
    if (!deleted) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    disconnectUserSockets(userId);
    await adminAuth.deleteUser(deleted.uid).catch(() => {});

    res.json({ deletedId: deleted.id, email: deleted.email });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete user account';
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// SUPER ADMIN WEBSITE CONTENT MANAGEMENT SYSTEM (CMS) API
// ============================================================================

app.get('/api/admin/cms', requireSuperAdmin, async (_req: AdminRequest, res) => {
  try {
    const state = await getAdminCmsState();
    res.json(state);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load CMS content.';
    res.status(500).json({ error: message });
  }
});

app.put('/api/admin/cms/item', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const { contentKey, draftText, publishNow } = req.body || {};
    if (typeof contentKey !== 'string' || typeof draftText !== 'string') {
      return res.status(400).json({ error: 'contentKey and draftText strings are required.' });
    }
    const result = await saveCmsItemsBatch(
      req.adminSession!.username,
      [{ contentKey, draftText }],
      Boolean(publishNow)
    );
    if (result.published && result.updatedCount > 0) {
      broadcastCmsUpdate();
    }
    return res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save CMS item.';
    return res.status(400).json({ error: message });
  }
});

app.put('/api/admin/cms/bulk', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const { items, publishNow } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items array is required.' });
    }
    const normalized: Array<{ contentKey: string; draftText: string }> = [];
    for (const entry of items) {
      if (
        !entry ||
        typeof entry.contentKey !== 'string' ||
        typeof entry.draftText !== 'string'
      ) {
        return res.status(400).json({ error: 'Each item must include contentKey and draftText strings.' });
      }
      normalized.push({ contentKey: entry.contentKey, draftText: entry.draftText });
    }
    const result = await saveCmsItemsBatch(
      req.adminSession!.username,
      normalized,
      Boolean(publishNow)
    );
    if (result.published && result.updatedCount > 0) {
      broadcastCmsUpdate();
    }
    return res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save bulk CMS changes.';
    return res.status(400).json({ error: message });
  }
});

app.post('/api/admin/cms/publish', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const { contentKeys } = req.body || {};
    const validKeys = Array.isArray(contentKeys)
      ? contentKeys.filter((k): k is string => typeof k === 'string')
      : undefined;
    const result = await publishCmsKeys(req.adminSession!.username, validKeys);
    if (result.publishedCount > 0) {
      broadcastCmsUpdate();
    }
    return res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to publish CMS changes.';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/admin/cms/reset', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const { contentKey, publishNow } = req.body || {};
    if (typeof contentKey !== 'string') {
      return res.status(400).json({ error: 'contentKey is required.' });
    }
    const shouldPublish = typeof publishNow === 'boolean' ? publishNow : true;
    const result = await resetCmsItemToDefault(
      req.adminSession!.username,
      contentKey,
      shouldPublish
    );
    if (shouldPublish) {
      broadcastCmsUpdate();
    }
    return res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to reset CMS item.';
    return res.status(400).json({ error: message });
  }
});

app.get('/api/admin/cms/versions/:contentKey', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const contentKey = req.params.contentKey;
    const versions = await listCmsVersionsForKey(contentKey);
    return res.json({ versions });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load version history.';
    return res.status(400).json({ error: message });
  }
});

app.post('/api/admin/cms/restore', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const versionId = Number(req.body?.versionId);
    if (!Number.isInteger(versionId) || versionId <= 0) {
      return res.status(400).json({ error: 'Valid versionId is required.' });
    }
    const shouldPublish =
      typeof req.body?.publishNow === 'boolean' ? req.body.publishNow : true;
    const result = await restoreCmsVersion(
      req.adminSession!.username,
      versionId,
      shouldPublish
    );
    if (result.published) {
      broadcastCmsUpdate();
    }
    return res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to restore version.';
    return res.status(400).json({ error: message });
  }
});

app.post('/api/admin/cms/blocks', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const { title, body, page, tone, isPublished } = req.body || {};
    if (typeof title !== 'string' || typeof body !== 'string') {
      return res.status(400).json({ error: 'title and body are required.' });
    }
    const block = await createCmsCustomBlock(req.adminSession!.username, {
      title,
      body,
      page: typeof page === 'string' ? page : 'Homepage',
      tone: typeof tone === 'string' ? tone : 'info',
      isPublished: Boolean(isPublished),
    });
    if (block.isPublished) {
      broadcastCmsUpdate();
    }
    return res.status(201).json({ block });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create block.';
    return res.status(400).json({ error: message });
  }
});

app.patch('/api/admin/cms/blocks/:id', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const blockId = Number(req.params.id);
    if (!Number.isInteger(blockId) || blockId <= 0) {
      return res.status(400).json({ error: 'Invalid block ID.' });
    }
    const { title, body, page, tone, isPublished } = req.body || {};
    const updated = await updateCmsCustomBlock(req.adminSession!.username, blockId, {
      title: typeof title === 'string' ? title : undefined,
      body: typeof body === 'string' ? body : undefined,
      page: typeof page === 'string' ? page : undefined,
      tone: typeof tone === 'string' ? tone : undefined,
      isPublished: typeof isPublished === 'boolean' ? isPublished : undefined,
    });
    if (!updated) {
      return res.status(404).json({ error: 'Content block not found.' });
    }
    broadcastCmsUpdate();
    return res.json({ block: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update block.';
    return res.status(400).json({ error: message });
  }
});

app.delete('/api/admin/cms/blocks/:id', requireSuperAdmin, async (req: AdminRequest, res) => {
  try {
    const blockId = Number(req.params.id);
    if (!Number.isInteger(blockId) || blockId <= 0) {
      return res.status(400).json({ error: 'Invalid block ID.' });
    }
    const deleted = await deleteCmsCustomBlock(req.adminSession!.username, blockId);
    if (!deleted) {
      return res.status(404).json({ error: 'Content block not found.' });
    }
    broadcastCmsUpdate();
    return res.json({ deletedId: blockId });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete block.';
    return res.status(500).json({ error: message });
  }
});

app.get('/api/extension/download', async (req, res) => {
  try {
    const extensionDir = path.resolve(__dirname, 'extension');
    const requiredFiles = [
      'manifest.json',
      'background.js',
      'content.js',
      'dashboard-bridge.js',
      'popup.html',
      'popup.js',
      'logo.jpg',
      'icon16.png',
      'icon48.png',
      'icon128.png',
    ];
    const zip = new JSZip();

    for (const file of requiredFiles) {
      const fullPath = path.join(extensionDir, file);
      if (!fs.existsSync(fullPath)) {
        return res
          .status(500)
          .json({ error: `Extension package is missing required file: ${file}` });
      }
      zip.file(file, fs.readFileSync(fullPath));
    }

    const forwardedProto = req.headers['x-forwarded-proto'];
    const proto =
      typeof forwardedProto === 'string'
        ? forwardedProto.split(',')[0].trim()
        : req.protocol || 'https';
    const host = req.get('host');
    const detectedBackendUrl =
      (host ? `${proto}://${host}` : process.env.APP_URL) || 'http://localhost:3000';

    zip.file(
      'defaults.json',
      JSON.stringify({ defaultBackendUrl: detectedBackendUrl.replace(/\/+$/, '') }, null, 2)
    );

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="traderxbd-ai-bot-extension.zip"'
    );
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  } catch (error) {
    console.error('Extension bundle error:', error);
    res.status(500).json({ error: 'Failed to package Chrome Extension bundle.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`TraderXBD – AI BOT server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
