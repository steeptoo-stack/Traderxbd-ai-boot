import { desc, eq, inArray } from 'drizzle-orm';
import {
  buildDefaultCmsMap,
  CMS_BLOCK_PAGES,
  CMS_CATALOG,
  CMS_CATALOG_BY_KEY,
} from '../lib/cms-catalog.ts';
import { db, isSqlHostReachable } from './index.ts';
import { cmsAuditLogs, cmsCustomBlocks, cmsItems, cmsVersions } from './schema.ts';

export interface PublishedCmsBlock {
  id: number;
  title: string;
  body: string;
  page: string;
  tone: 'info' | 'success' | 'warning';
}

export interface PublishedCmsPayload {
  content: Record<string, string>;
  blocks: PublishedCmsBlock[];
  version: number;
  updatedAt: string;
}

const CACHE_TTL_MS = 30_000;
let cacheVersionCounter = 1;
let publishedCache: {
  payload: PublishedCmsPayload;
  cachedAtMs: number;
} | null = null;
let loggedFallbackNotice = false;

export function invalidateCmsCache(): number {
  cacheVersionCounter += 1;
  publishedCache = null;
  loggedFallbackNotice = false;
  return cacheVersionCounter;
}

export async function getPublishedCmsPayload(): Promise<PublishedCmsPayload> {
  const now = Date.now();
  if (publishedCache && now - publishedCache.cachedAtMs < CACHE_TTL_MS) {
    return publishedCache.payload;
  }

  const defaults = buildDefaultCmsMap();

  if (!isSqlHostReachable()) {
    const fallbackPayload: PublishedCmsPayload = {
      content: defaults,
      blocks: [],
      version: cacheVersionCounter,
      updatedAt: new Date().toISOString(),
    };
    publishedCache = { payload: fallbackPayload, cachedAtMs: now };
    return fallbackPayload;
  }

  try {
    const [itemRows, blockRows] = await Promise.all([
      db
        .select({
          contentKey: cmsItems.contentKey,
          publishedText: cmsItems.publishedText,
        })
        .from(cmsItems),
      db
        .select({
          id: cmsCustomBlocks.id,
          title: cmsCustomBlocks.title,
          body: cmsCustomBlocks.body,
          page: cmsCustomBlocks.page,
          tone: cmsCustomBlocks.tone,
        })
        .from(cmsCustomBlocks)
        .where(eq(cmsCustomBlocks.isPublished, true))
        .orderBy(desc(cmsCustomBlocks.updatedAt)),
    ]);

    for (const row of itemRows) {
      if (CMS_CATALOG_BY_KEY.has(row.contentKey)) {
        defaults[row.contentKey] = row.publishedText;
      }
    }

    const payload: PublishedCmsPayload = {
      content: defaults,
      blocks: blockRows.map((b) => ({
        id: b.id,
        title: b.title,
        body: b.body,
        page: b.page,
        tone:
          b.tone === 'success' || b.tone === 'warning' ? b.tone : 'info',
      })),
      version: cacheVersionCounter,
      updatedAt: new Date().toISOString(),
    };

    loggedFallbackNotice = false;
    publishedCache = { payload, cachedAtMs: now };
    return payload;
  } catch (error) {
    if (!loggedFallbackNotice) {
      const reason = error instanceof Error ? error.message : 'database unavailable';
      console.warn(`CMS published fetch serving defaults (${reason}).`);
      loggedFallbackNotice = true;
    }
    const fallbackPayload: PublishedCmsPayload = publishedCache
      ? publishedCache.payload
      : {
          content: defaults,
          blocks: [],
          version: cacheVersionCounter,
          updatedAt: new Date().toISOString(),
        };
    publishedCache = { payload: fallbackPayload, cachedAtMs: now };
    return fallbackPayload;
  }
}

export async function getAdminCmsState() {
  if (!isSqlHostReachable()) {
    throw new Error('Database connection is currently unavailable.');
  }
  try {
    const [dbItems, dbBlocks, dbLogs] = await Promise.all([
      db.select().from(cmsItems),
      db.select().from(cmsCustomBlocks).orderBy(desc(cmsCustomBlocks.updatedAt)),
      db.select().from(cmsAuditLogs).orderBy(desc(cmsAuditLogs.createdAt)).limit(150),
    ]);

    const itemMap = new Map(dbItems.map((row) => [row.contentKey, row]));
    let pendingCount = 0;

    const items = CMS_CATALOG.map((def) => {
      const existing = itemMap.get(def.key);
      const draftText = existing ? existing.draftText : def.defaultValue;
      const publishedText = existing ? existing.publishedText : def.defaultValue;
      const hasUnpublishedChanges = existing
        ? existing.hasUnpublishedChanges
        : false;
      if (hasUnpublishedChanges) pendingCount += 1;

      return {
        contentId: def.contentId,
        contentKey: def.key,
        page: def.page,
        section: def.section,
        label: def.label,
        multiline: Boolean(def.multiline),
        defaultValue: def.defaultValue,
        draftText,
        publishedText,
        hasUnpublishedChanges,
        updatedBy: existing?.updatedBy || 'default',
        updatedAt: existing?.updatedAt
          ? new Date(existing.updatedAt).toISOString()
          : null,
        publishedAt: existing?.publishedAt
          ? new Date(existing.publishedAt).toISOString()
          : null,
      };
    });

    return {
      items,
      pendingCount,
      blocks: dbBlocks.map((b) => ({
        ...b,
        createdAt: new Date(b.createdAt).toISOString(),
        updatedAt: new Date(b.updatedAt).toISOString(),
      })),
      auditLogs: dbLogs.map((l) => ({
        ...l,
        createdAt: new Date(l.createdAt).toISOString(),
      })),
    };
  } catch (error) {
    console.error('Database query failed in getAdminCmsState:', error);
    throw new Error('Failed to load CMS management state.', { cause: error });
  }
}

export async function saveCmsItemsBatch(
  adminUsername: string,
  entries: Array<{ contentKey: string; draftText: string }>,
  publishNow = false
) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('At least one content change is required.');
  }
  if (entries.length > 250) {
    throw new Error('Batch update exceeds maximum 250 items.');
  }

  try {
    const keys = entries.map((e) => e.contentKey);
    for (const entry of entries) {
      if (!CMS_CATALOG_BY_KEY.has(entry.contentKey)) {
        throw new Error(`Unknown CMS content key: ${entry.contentKey}`);
      }
      if (typeof entry.draftText !== 'string' || entry.draftText.length > 4000) {
        throw new Error(`Invalid text length for ${entry.contentKey} (max 4000 chars).`);
      }
    }

    const existingRows = await db
      .select()
      .from(cmsItems)
      .where(inArray(cmsItems.contentKey, keys));
    const existingMap = new Map(existingRows.map((r) => [r.contentKey, r]));

    const now = new Date();
    let updatedCount = 0;

    for (const entry of entries) {
      const def = CMS_CATALOG_BY_KEY.get(entry.contentKey)!;
      const existing = existingMap.get(entry.contentKey);
      const prevDraft = existing ? existing.draftText : def.defaultValue;
      const prevPub = existing ? existing.publishedText : def.defaultValue;
      const nextDraft = entry.draftText;
      const nextPub = publishNow ? nextDraft : prevPub;
      const hasPending = nextDraft !== nextPub;

      if (prevDraft === nextDraft && (!publishNow || prevPub === nextPub)) {
        continue;
      }

      await db
        .insert(cmsItems)
        .values({
          contentId: def.contentId,
          contentKey: def.key,
          page: def.page,
          section: def.section,
          draftText: nextDraft,
          publishedText: nextPub,
          hasUnpublishedChanges: hasPending,
          updatedBy: adminUsername,
          updatedAt: now,
          publishedAt: publishNow ? now : existing?.publishedAt ?? null,
        })
        .onConflictDoUpdate({
          target: cmsItems.contentKey,
          set: {
            draftText: nextDraft,
            publishedText: nextPub,
            hasUnpublishedChanges: hasPending,
            updatedBy: adminUsername,
            updatedAt: now,
            ...(publishNow ? { publishedAt: now } : {}),
          },
        });

      await db.insert(cmsVersions).values({
        contentKey: def.key,
        page: def.page,
        section: def.section,
        textValue: nextDraft,
        versionKind: publishNow ? 'PUBLISH' : 'DRAFT',
        createdBy: adminUsername,
      });

      await db.insert(cmsAuditLogs).values({
        adminUsername,
        action: publishNow ? 'PUBLISH' : 'SAVE_DRAFT',
        contentKey: def.key,
        previousValue: publishNow ? prevPub : prevDraft,
        newValue: nextDraft,
      });

      updatedCount += 1;
    }

    if (publishNow && updatedCount > 0) {
      invalidateCmsCache();
    }

    return { updatedCount, published: publishNow };
  } catch (error) {
    console.error('Database update failed in saveCmsItemsBatch:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to save CMS content changes.');
  }
}

export async function publishCmsKeys(adminUsername: string, contentKeys?: string[]) {
  try {
    const pendingRows = contentKeys?.length
      ? await db
          .select()
          .from(cmsItems)
          .where(inArray(cmsItems.contentKey, contentKeys))
      : await db
          .select()
          .from(cmsItems)
          .where(eq(cmsItems.hasUnpublishedChanges, true));

    const now = new Date();
    let publishedCount = 0;

    for (const row of pendingRows) {
      if (!row.hasUnpublishedChanges && row.draftText === row.publishedText) {
        continue;
      }

      const prevPub = row.publishedText;
      await db
        .update(cmsItems)
        .set({
          publishedText: row.draftText,
          hasUnpublishedChanges: false,
          updatedBy: adminUsername,
          publishedAt: now,
          updatedAt: now,
        })
        .where(eq(cmsItems.id, row.id));

      await db.insert(cmsVersions).values({
        contentKey: row.contentKey,
        page: row.page,
        section: row.section,
        textValue: row.draftText,
        versionKind: 'PUBLISH',
        createdBy: adminUsername,
      });

      await db.insert(cmsAuditLogs).values({
        adminUsername,
        action: 'PUBLISH',
        contentKey: row.contentKey,
        previousValue: prevPub,
        newValue: row.draftText,
      });

      publishedCount += 1;
    }

    if (publishedCount > 0) {
      invalidateCmsCache();
    }

    return { publishedCount };
  } catch (error) {
    console.error('Database update failed in publishCmsKeys:', error);
    throw new Error('Failed to publish CMS changes.', { cause: error });
  }
}

export async function resetCmsItemToDefault(
  adminUsername: string,
  contentKey: string,
  publishNow = true
) {
  const def = CMS_CATALOG_BY_KEY.get(contentKey);
  if (!def) {
    throw new Error(`Unknown CMS content key: ${contentKey}`);
  }

  try {
    const existingRows = await db
      .select()
      .from(cmsItems)
      .where(eq(cmsItems.contentKey, contentKey))
      .limit(1);
    const existing = existingRows[0];
    const prevValue = existing
      ? publishNow
        ? existing.publishedText
        : existing.draftText
      : def.defaultValue;

    const now = new Date();
    const nextPub = publishNow
      ? def.defaultValue
      : existing?.publishedText ?? def.defaultValue;

    await db
      .insert(cmsItems)
      .values({
        contentId: def.contentId,
        contentKey: def.key,
        page: def.page,
        section: def.section,
        draftText: def.defaultValue,
        publishedText: nextPub,
        hasUnpublishedChanges: def.defaultValue !== nextPub,
        updatedBy: adminUsername,
        updatedAt: now,
        publishedAt: publishNow ? now : existing?.publishedAt ?? null,
      })
      .onConflictDoUpdate({
        target: cmsItems.contentKey,
        set: {
          draftText: def.defaultValue,
          publishedText: nextPub,
          hasUnpublishedChanges: def.defaultValue !== nextPub,
          updatedBy: adminUsername,
          updatedAt: now,
          ...(publishNow ? { publishedAt: now } : {}),
        },
      });

    await db.insert(cmsVersions).values({
      contentKey: def.key,
      page: def.page,
      section: def.section,
      textValue: def.defaultValue,
      versionKind: 'RESET',
      createdBy: adminUsername,
    });

    await db.insert(cmsAuditLogs).values({
      adminUsername,
      action: 'RESET_DEFAULT',
      contentKey: def.key,
      previousValue: prevValue,
      newValue: def.defaultValue,
    });

    if (publishNow) {
      invalidateCmsCache();
    }

    return { contentKey: def.key, value: def.defaultValue };
  } catch (error) {
    console.error('Database update failed in resetCmsItemToDefault:', error);
    throw new Error('Failed to reset content item.', { cause: error });
  }
}

export async function listCmsVersionsForKey(contentKey: string) {
  if (!CMS_CATALOG_BY_KEY.has(contentKey)) {
    throw new Error(`Unknown CMS content key: ${contentKey}`);
  }
  try {
    const rows = await db
      .select()
      .from(cmsVersions)
      .where(eq(cmsVersions.contentKey, contentKey))
      .orderBy(desc(cmsVersions.createdAt))
      .limit(25);
    return rows.map((r) => ({
      ...r,
      createdAt: new Date(r.createdAt).toISOString(),
    }));
  } catch (error) {
    console.error('Database query failed in listCmsVersionsForKey:', error);
    throw new Error('Failed to load version history.', { cause: error });
  }
}

export async function restoreCmsVersion(
  adminUsername: string,
  versionId: number,
  publishNow = true
) {
  try {
    const rows = await db
      .select()
      .from(cmsVersions)
      .where(eq(cmsVersions.id, versionId))
      .limit(1);
    const version = rows[0];
    if (!version) {
      throw new Error('Version record not found.');
    }

    const def = CMS_CATALOG_BY_KEY.get(version.contentKey);
    if (!def) {
      throw new Error('Content key is no longer present in catalog.');
    }

    const existingRows = await db
      .select()
      .from(cmsItems)
      .where(eq(cmsItems.contentKey, version.contentKey))
      .limit(1);
    const existing = existingRows[0];
    const prevValue = existing
      ? publishNow
        ? existing.publishedText
        : existing.draftText
      : def.defaultValue;

    const now = new Date();
    const nextPub = publishNow
      ? version.textValue
      : existing?.publishedText ?? def.defaultValue;

    await db
      .insert(cmsItems)
      .values({
        contentId: def.contentId,
        contentKey: def.key,
        page: def.page,
        section: def.section,
        draftText: version.textValue,
        publishedText: nextPub,
        hasUnpublishedChanges: version.textValue !== nextPub,
        updatedBy: adminUsername,
        updatedAt: now,
        publishedAt: publishNow ? now : existing?.publishedAt ?? null,
      })
      .onConflictDoUpdate({
        target: cmsItems.contentKey,
        set: {
          draftText: version.textValue,
          publishedText: nextPub,
          hasUnpublishedChanges: version.textValue !== nextPub,
          updatedBy: adminUsername,
          updatedAt: now,
          ...(publishNow ? { publishedAt: now } : {}),
        },
      });

    await db.insert(cmsVersions).values({
      contentKey: def.key,
      page: def.page,
      section: def.section,
      textValue: version.textValue,
      versionKind: 'RESTORE',
      createdBy: adminUsername,
    });

    await db.insert(cmsAuditLogs).values({
      adminUsername,
      action: 'RESTORE_VERSION',
      contentKey: def.key,
      previousValue: prevValue,
      newValue: version.textValue,
    });

    if (publishNow) {
      invalidateCmsCache();
    }

    return { contentKey: def.key, value: version.textValue, published: publishNow };
  } catch (error) {
    console.error('Database update failed in restoreCmsVersion:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to restore content version.');
  }
}

export async function createCmsCustomBlock(
  adminUsername: string,
  input: { title: string; body: string; page: string; tone: string; isPublished: boolean }
) {
  const title = input.title.trim().slice(0, 120);
  const body = input.body.trim().slice(0, 1000);
  if (title.length < 2 || body.length < 2) {
    throw new Error('Block title and body are required.');
  }
  const page = CMS_BLOCK_PAGES.includes(input.page as (typeof CMS_BLOCK_PAGES)[number])
    ? input.page
    : 'Homepage';
  const tone =
    input.tone === 'success' || input.tone === 'warning' ? input.tone : 'info';

  try {
    const inserted = await db
      .insert(cmsCustomBlocks)
      .values({
        title,
        body,
        page,
        tone,
        isPublished: Boolean(input.isPublished),
        updatedBy: adminUsername,
      })
      .returning();

    await db.insert(cmsAuditLogs).values({
      adminUsername,
      action: 'BLOCK_CREATE',
      contentKey: `block:${inserted[0].id}`,
      previousValue: '',
      newValue: `${page} | ${title}`,
    });

    if (inserted[0].isPublished) {
      invalidateCmsCache();
    }
    return inserted[0];
  } catch (error) {
    console.error('Database insert failed in createCmsCustomBlock:', error);
    throw new Error('Failed to create custom content block.', { cause: error });
  }
}

export async function updateCmsCustomBlock(
  adminUsername: string,
  blockId: number,
  updates: {
    title?: string;
    body?: string;
    page?: string;
    tone?: string;
    isPublished?: boolean;
  }
) {
  try {
    const existingRows = await db
      .select()
      .from(cmsCustomBlocks)
      .where(eq(cmsCustomBlocks.id, blockId))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return null;

    const nextTitle =
      typeof updates.title === 'string' && updates.title.trim().length >= 2
        ? updates.title.trim().slice(0, 120)
        : existing.title;
    const nextBody =
      typeof updates.body === 'string' && updates.body.trim().length >= 2
        ? updates.body.trim().slice(0, 1000)
        : existing.body;
    const nextPage =
      typeof updates.page === 'string' &&
      CMS_BLOCK_PAGES.includes(updates.page as (typeof CMS_BLOCK_PAGES)[number])
        ? updates.page
        : existing.page;
    const nextTone =
      updates.tone === 'success' || updates.tone === 'warning' || updates.tone === 'info'
        ? updates.tone
        : existing.tone;
    const nextPublished =
      typeof updates.isPublished === 'boolean'
        ? updates.isPublished
        : existing.isPublished;

    const updated = await db
      .update(cmsCustomBlocks)
      .set({
        title: nextTitle,
        body: nextBody,
        page: nextPage,
        tone: nextTone,
        isPublished: nextPublished,
        updatedBy: adminUsername,
        updatedAt: new Date(),
      })
      .where(eq(cmsCustomBlocks.id, blockId))
      .returning();

    await db.insert(cmsAuditLogs).values({
      adminUsername,
      action: 'BLOCK_UPDATE',
      contentKey: `block:${blockId}`,
      previousValue: `${existing.isPublished ? 'published' : 'draft'}: ${existing.title}`,
      newValue: `${nextPublished ? 'published' : 'draft'}: ${nextTitle}`,
    });

    invalidateCmsCache();
    return updated[0];
  } catch (error) {
    console.error('Database update failed in updateCmsCustomBlock:', error);
    throw new Error('Failed to update custom content block.', { cause: error });
  }
}

export async function deleteCmsCustomBlock(adminUsername: string, blockId: number) {
  try {
    const deleted = await db
      .delete(cmsCustomBlocks)
      .where(eq(cmsCustomBlocks.id, blockId))
      .returning();
    if (!deleted[0]) return null;

    await db.insert(cmsAuditLogs).values({
      adminUsername,
      action: 'BLOCK_DELETE',
      contentKey: `block:${blockId}`,
      previousValue: deleted[0].title,
      newValue: '',
    });

    invalidateCmsCache();
    return deleted[0];
  } catch (error) {
    console.error('Database delete failed in deleteCmsCustomBlock:', error);
    throw new Error('Failed to delete custom content block.', { cause: error });
  }
}
