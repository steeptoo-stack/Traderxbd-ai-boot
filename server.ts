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
  getOrCreateUser,
  getUserSettings,
  regenerateExtensionToken,
  updateUserSettings,
} from './src/db/users.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { AuthRequest, requireAuthOrExtension } from './src/middleware/auth.ts';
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

wss.on('connection', (ws) => {
  let authenticatedUserId: number | null = null;

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg?.type === 'AUTH' && typeof msg.token === 'string') {
        const decoded = await adminAuth.verifyIdToken(msg.token);
        const email = decoded.email || `${decoded.uid}@traderxbd.local`;
        const dbUser = await getOrCreateUser(decoded.uid, email);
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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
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

app.get('/api/auth/me', requireAuthOrExtension, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const settings = await getUserSettings(user.id);
    res.json({
      user: {
        id: user.id,
        email: user.email,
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
