import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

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

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  authProvider: text('auth_provider').notNull().default('google.com'),
  emailVerified: boolean('email_verified').notNull().default(false),
  isSuspended: boolean('is_suspended').notNull().default(false),
  suspendedReason: text('suspended_reason').notNull().default(''),
  extensionToken: text('extension_token').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at').defaultNow().notNull(),
});

export const adminCredentials = pgTable('admin_credentials', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const signals = pgTable('signals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  source: text('source').notNull().default('screen_capture'),
  detectedAsset: text('detected_asset').notNull(),
  marketType: text('market_type').notNull(),
  timeframe: text('timeframe').notNull(),
  marketTrend: text('market_trend').notNull(),
  selectedStrategy: text('selected_strategy').notNull(),
  nextCandlePrediction: text('next_candle_prediction').notNull(),
  recommendation: text('recommendation').notNull(),
  aiConfidence: integer('ai_confidence').notNull(),
  supportLevel: text('support_level').notNull(),
  resistanceLevel: text('resistance_level').notNull(),
  trendStrength: text('trend_strength').notNull(),
  momentum: text('momentum').notNull(),
  formingCandleState: text('forming_candle_state').notNull(),
  completedCandlesSummary: text('completed_candles_summary').notNull(),
  otcNotes: text('otc_notes').notNull().default(''),
  bullishEvidence: jsonb('bullish_evidence').$type<string[]>().notNull(),
  bearishEvidence: jsonb('bearish_evidence').$type<string[]>().notNull(),
  strategyBreakdown: jsonb('strategy_breakdown').$type<StrategyEvaluation[]>().notNull(),
  reason: text('reason').notNull(),
  riskWarning: text('risk_warning').notNull(),
  validityStatus: text('validity_status').notNull(),
  tradeTaken: text('trade_taken').notNull().default('PENDING'),
  actualOutcome: text('actual_outcome').notNull().default('UNVERIFIED'),
  verified: boolean('verified').notNull().default(false),
  chartMeta: jsonb('chart_meta').$type<ChartVisualMeta | null>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  verifiedAt: timestamp('verified_at'),
});

export const userSettings = pgTable('user_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  botEnabled: boolean('bot_enabled').notNull().default(true),
  strictFilterMode: boolean('strict_filter_mode').notNull().default(true),
  otcDedicatedMode: boolean('otc_dedicated_mode').notNull().default(true),
  minConfidenceThreshold: integer('min_confidence_threshold').notNull().default(65),
  preferredTimeframeHint: text('preferred_timeframe_hint').notNull().default('AUTO'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  signals: many(signals),
  settings: one(userSettings),
}));

export const signalsRelations = relations(signals, ({ one }) => ({
  user: one(users, {
    fields: [signals.userId],
    references: [users.id],
  }),
}));

export const userSettingsRelations = relations(userSettings, ({ one }) => ({
  user: one(users, {
    fields: [userSettings.userId],
    references: [users.id],
  }),
}));

export const cmsItems = pgTable('cms_items', {
  id: serial('id').primaryKey(),
  contentId: text('content_id').notNull().unique(),
  contentKey: text('content_key').notNull().unique(),
  page: text('page').notNull(),
  section: text('section').notNull(),
  draftText: text('draft_text').notNull(),
  publishedText: text('published_text').notNull(),
  hasUnpublishedChanges: boolean('has_unpublished_changes').notNull().default(false),
  updatedBy: text('updated_by').notNull().default('system'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  publishedAt: timestamp('published_at'),
});

export const cmsVersions = pgTable('cms_versions', {
  id: serial('id').primaryKey(),
  contentKey: text('content_key').notNull(),
  page: text('page').notNull(),
  section: text('section').notNull(),
  textValue: text('text_value').notNull(),
  versionKind: text('version_kind').notNull().default('PUBLISH'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cmsAuditLogs = pgTable('cms_audit_logs', {
  id: serial('id').primaryKey(),
  adminUsername: text('admin_username').notNull(),
  action: text('action').notNull(),
  contentKey: text('content_key').notNull(),
  previousValue: text('previous_value').notNull().default(''),
  newValue: text('new_value').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cmsCustomBlocks = pgTable('cms_custom_blocks', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  page: text('page').notNull(),
  tone: text('tone').notNull().default('info'),
  isPublished: boolean('is_published').notNull().default(false),
  updatedBy: text('updated_by').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
