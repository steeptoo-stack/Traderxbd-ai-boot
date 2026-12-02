import crypto from 'node:crypto';
import { count } from 'drizzle-orm';
import { db, isSqlHostReachable } from '../db/index.ts';
import { adminCredentials } from '../db/schema.ts';

// Runtime HMAC signing fallback if ADMIN_SESSION_SECRET is not provided via env
const RUNTIME_HMAC_SECRET = crypto.randomBytes(32).toString('hex');

const ADMIN_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_LOGIN_FAILURES = 5;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;

interface LoginAttemptState {
  failures: number;
  resetAt: number;
}

const loginAttempts = new Map<string, LoginAttemptState>();

function getSigningSecret(): string {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : RUNTIME_HMAC_SECRET;
}

export function hashAdminPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyAdminPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.trim().split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const actualBuf = crypto.scryptSync(password, salt, 64);
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface AdminConfigStatus {
  configured: boolean;
  mode: 'env' | 'db' | 'unconfigured';
  dbAvailable: boolean;
}

export async function getAdminConfigStatus(): Promise<AdminConfigStatus> {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envHash = process.env.ADMIN_PASSWORD_HASH?.trim();

  if (envUser && envHash && envHash.startsWith('scrypt$')) {
    return { configured: true, mode: 'env', dbAvailable: true };
  }

  if (!isSqlHostReachable()) {
    return { configured: false, mode: 'unconfigured', dbAvailable: false };
  }

  try {
    const rows = await db.select({ total: count() }).from(adminCredentials);
    const total = Number(rows[0]?.total ?? 0);
    if (total > 0) {
      return { configured: true, mode: 'db', dbAvailable: true };
    }
    return { configured: false, mode: 'unconfigured', dbAvailable: true };
  } catch {
    return { configured: false, mode: 'unconfigured', dbAvailable: false };
  }
}

export async function bootstrapAdminCredential(
  username: string,
  password: string
): Promise<{ username: string }> {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (envUser && envHash) {
    throw new Error('Super Admin credentials are managed via server environment variables.');
  }

  const cleanUser = username.trim();
  if (!/^[a-zA-Z0-9._@-]{3,40}$/.test(cleanUser)) {
    throw new Error(
      'Admin username must be 3-40 characters (letters, numbers, ., _, @, or -).'
    );
  }
  if (password.length < 10) {
    throw new Error('Super Admin password must be at least 10 characters long.');
  }

  const existingRows = await db.select({ total: count() }).from(adminCredentials);
  if (Number(existingRows[0]?.total ?? 0) > 0) {
    throw new Error('Super Admin account has already been configured.');
  }

  const passwordHash = hashAdminPassword(password);
  const inserted = await db
    .insert(adminCredentials)
    .values({
      username: cleanUser,
      passwordHash,
    })
    .returning({ username: adminCredentials.username });

  return { username: inserted[0].username };
}

export async function verifySuperAdminLogin(
  username: string,
  password: string
): Promise<{ valid: boolean; username?: string }> {
  const cleanUser = username.trim();
  if (!cleanUser || !password) {
    return { valid: false };
  }

  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envHash = process.env.ADMIN_PASSWORD_HASH?.trim();

  if (envUser && envHash) {
    const userMatch = timingSafeStringEqual(cleanUser.toLowerCase(), envUser.toLowerCase());
    const passMatch = verifyAdminPassword(password, envHash);
    if (userMatch && passMatch) {
      return { valid: true, username: envUser };
    }
    return { valid: false };
  }

  if (!isSqlHostReachable()) {
    throw new Error('Admin authentication storage is currently unavailable.');
  }

  try {
    const rows = await db.select().from(adminCredentials).limit(1);
    const adminRow = rows[0];
    if (!adminRow) {
      return { valid: false };
    }
    const userMatch = timingSafeStringEqual(
      cleanUser.toLowerCase(),
      adminRow.username.toLowerCase()
    );
    const passMatch = verifyAdminPassword(password, adminRow.passwordHash);
    if (userMatch && passMatch) {
      return { valid: true, username: adminRow.username };
    }
    return { valid: false };
  } catch (error) {
    throw new Error('Admin authentication storage is currently unavailable.', { cause: error });
  }
}

export interface AdminTokenPayload {
  role: 'super_admin';
  username: string;
  iat: number;
  exp: number;
}

export function issueAdminToken(username: string): { token: string; expiresAt: string } {
  const now = Date.now();
  const payload: AdminTokenPayload = {
    role: 'super_admin',
    username,
    iat: now,
    exp: now + ADMIN_TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeStringEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as AdminTokenPayload;
    if (
      parsed.role !== 'super_admin' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function checkAdminRateLimit(ipKey: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ipKey);
  if (!entry) return { allowed: true };
  if (now > entry.resetAt) {
    loginAttempts.delete(ipKey);
    return { allowed: true };
  }
  if (entry.failures >= MAX_LOGIN_FAILURES) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

export function recordAdminLoginFailure(ipKey: string): void {
  const now = Date.now();
  const existing = loginAttempts.get(ipKey);
  if (!existing || now > existing.resetAt) {
    loginAttempts.set(ipKey, { failures: 1, resetAt: now + FAILURE_WINDOW_MS });
  } else {
    existing.failures += 1;
  }
}

export function clearAdminLoginFailures(ipKey: string): void {
  loginAttempts.delete(ipKey);
}
