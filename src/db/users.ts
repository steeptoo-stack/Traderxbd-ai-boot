import crypto from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { users, userSettings } from './schema.ts';

function generateExtensionToken(): string {
  return `txbd_${crypto.randomBytes(24).toString('hex')}`;
}

function mergeProviders(existing: string | null | undefined, incoming: string | undefined): string {
  const set = new Set<string>();
  for (const raw of (existing || '').split(',')) {
    const cleaned = raw.trim();
    if (cleaned) set.add(cleaned);
  }
  if (incoming && incoming.trim()) {
    set.add(incoming.trim());
  }
  if (set.size === 0) {
    return 'password';
  }
  return Array.from(set).sort().join(',');
}

export interface UpsertUserAuthInput {
  uid: string;
  email: string;
  fullName?: string;
  authProvider?: string;
  emailVerified?: boolean;
  touchLastLogin?: boolean;
}

export async function upsertUserOnAuth(input: UpsertUserAuthInput) {
  try {
    const normalizedEmail = input.email.trim().toLowerCase();
    const trimmedName = (input.fullName || '').trim().slice(0, 80);
    const verifiedFlag = Boolean(input.emailVerified);
    const now = new Date();

    const byUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, input.uid))
      .limit(1);

    let user = byUid[0];

    if (!user && verifiedFlag) {
      // Only link an existing user row by email when the caller's Firebase token is verified
      const byEmail = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${normalizedEmail}`)
        .limit(1);

      if (byEmail[0]) {
        const existing = byEmail[0];
        const updated = await db
          .update(users)
          .set({
            uid: input.uid,
            email: normalizedEmail,
            fullName: trimmedName || existing.fullName,
            authProvider: mergeProviders(existing.authProvider, input.authProvider),
            emailVerified: true,
            ...(input.touchLastLogin !== false ? { lastLoginAt: now } : {}),
          })
          .where(eq(users.id, existing.id))
          .returning();
        user = updated[0];
      }
    }

    if (user) {
      const nextName = trimmedName || user.fullName;
      const nextProvider = mergeProviders(user.authProvider, input.authProvider);
      const nextVerified = user.emailVerified || verifiedFlag;
      const updated = await db
        .update(users)
        .set({
          email: normalizedEmail,
          fullName: nextName,
          authProvider: nextProvider,
          emailVerified: nextVerified,
          ...(input.touchLastLogin !== false ? { lastLoginAt: now } : {}),
        })
        .where(eq(users.id, user.id))
        .returning();
      user = updated[0];
    } else {
      const newToken = generateExtensionToken();
      const inserted = await db
        .insert(users)
        .values({
          uid: input.uid,
          email: normalizedEmail,
          fullName: trimmedName,
          authProvider: input.authProvider?.trim() || 'password',
          emailVerified: verifiedFlag,
          extensionToken: newToken,
          lastLoginAt: now,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: normalizedEmail,
            ...(trimmedName ? { fullName: trimmedName } : {}),
            emailVerified: verifiedFlag,
            ...(input.touchLastLogin !== false ? { lastLoginAt: now } : {}),
          },
        })
        .returning();
      user = inserted[0];
    }

    await db
      .insert(userSettings)
      .values({
        userId: user.id,
      })
      .onConflictDoNothing({ target: userSettings.userId });

    return user;
  } catch (error) {
    console.error('Database query failed in upsertUserOnAuth:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  fullName = '',
  authProvider = 'google.com',
  emailVerified = true
) {
  return upsertUserOnAuth({
    uid,
    email,
    fullName,
    authProvider,
    emailVerified,
  });
}

export async function updateUserFullName(userId: number, fullName: string) {
  try {
    const cleaned = fullName.trim().slice(0, 80);
    const result = await db
      .update(users)
      .set({ fullName: cleaned })
      .where(eq(users.id, userId))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateUserFullName:', error);
    throw new Error('Failed to update profile name.', { cause: error });
  }
}

export async function getUserByExtensionToken(token: string) {
  try {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.extensionToken, token))
      .limit(1);
    return result[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getUserByExtensionToken:', error);
    throw new Error('Failed to authenticate extension token.', { cause: error });
  }
}

export async function regenerateExtensionToken(userId: number) {
  try {
    const newToken = generateExtensionToken();
    const result = await db
      .update(users)
      .set({ extensionToken: newToken })
      .where(eq(users.id, userId))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in regenerateExtensionToken:', error);
    throw new Error('Failed to regenerate extension sync key.', { cause: error });
  }
}

export async function getUserSettings(userId: number) {
  try {
    const rows = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1);

    if (rows[0]) {
      return rows[0];
    }

    const inserted = await db
      .insert(userSettings)
      .values({ userId })
      .onConflictDoNothing({ target: userSettings.userId })
      .returning();

    if (inserted[0]) {
      return inserted[0];
    }

    const fallback = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1);
    return fallback[0];
  } catch (error) {
    console.error('Database query failed in getUserSettings:', error);
    throw new Error('Failed to load bot settings.', { cause: error });
  }
}

export async function updateUserSettings(
  userId: number,
  updates: {
    botEnabled?: boolean;
    strictFilterMode?: boolean;
    otcDedicatedMode?: boolean;
    minConfidenceThreshold?: number;
    preferredTimeframeHint?: string;
  }
) {
  try {
    const result = await db
      .update(userSettings)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(userSettings.userId, userId))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in updateUserSettings:', error);
    throw new Error('Failed to update bot settings.', { cause: error });
  }
}
