import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users, userSettings } from './schema.ts';

function generateExtensionToken(): string {
  return `txbd_${crypto.randomBytes(24).toString('hex')}`;
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const newToken = generateExtensionToken();
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        extensionToken: newToken,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
        },
      })
      .returning();

    const user = result[0];

    await db
      .insert(userSettings)
      .values({
        userId: user.id,
      })
      .onConflictDoNothing({ target: userSettings.userId });

    return user;
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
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
