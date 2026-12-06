// Esquema Drizzle: espejo TIPADO de migrations/*.sql (la fuente de verdad es el SQL revisado).
// Las claves en camelCase son las que usa Better Auth a través del adaptador de Drizzle.
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  customType,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const userRole = pgEnum('user_role', ['user', 'moderator', 'admin']);
export const userStatus = pgEnum('user_status', ['active', 'suspended', 'pending_deletion']);
export const profileStatus = pgEnum('profile_status', ['draft', 'published', 'unpublished', 'suspended']);
export const slugKind = pgEnum('slug_kind', ['current', 'previous', 'reserved', 'tombstone']);
export const linkKind = pgEnum('link_kind', ['link', 'social', 'project', 'portfolio', 'document', 'cta']);
export const outboxStatus = pgEnum('outbox_status', ['pending', 'done', 'dead']);
export const walletPlatform = pgEnum('wallet_platform', ['apple', 'google']);
export const passStatus = pgEnum('pass_status', ['issued', 'saved', 'revoked']);
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

// ── Better Auth ──────────────────────────────────────────────────────────
export const user = pgTable('user', {
  id: uuid('id').primaryKey(),
  email: citext('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  name: text('name').notNull().default(''),
  image: text('image'),
  role: userRole('role').notNull().default('user'),
  status: userStatus('status').notNull().default('active'),
  ageConfirmedAt: ts('age_confirmed_at'),
  termsVersion: text('terms_version'),
  privacyVersion: text('privacy_version'),
  locale: text('locale').notNull().default('es-419'),
  lastLoginAt: ts('last_login_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expiresAt: ts('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const account = pgTable('account', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: ts('access_token_expires_at'),
  refreshTokenExpiresAt: ts('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: uuid('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const rateLimit = pgTable('rate_limit', {
  id: uuid('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

// ── Dominio ──────────────────────────────────────────────────────────────
export const media = pgTable('media', {
  id: uuid('id').primaryKey(),
  ownerUserId: uuid('owner_user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  storageKey: text('storage_key').notNull().unique(),
  sha256: text('sha256').notNull(),
  mime: text('mime').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  bytes: integer('bytes').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export type ThemeJson = {
  preset: string;
  mode: 'auto' | 'light' | 'dark';
  avatarShape: 'circle' | 'rounded' | 'square';
  custom?: import('../../modules/profiles/catalog.ts').ProfileAppearance;
};

export const profile = pgTable('profile', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  headline: text('headline'),
  bio: text('bio'),
  organization: text('organization'),
  locationText: text('location_text'),
  avatarMediaId: uuid('avatar_media_id').references(() => media.id, { onDelete: 'set null' }),
  coverMediaId: uuid('cover_media_id').references(() => media.id, { onDelete: 'set null' }),
  backgroundMediaId: uuid('background_media_id').references(() => media.id, { onDelete: 'set null' }),
  template: text('template').notNull().default('general'),
  theme: jsonb('theme')
    .$type<ThemeJson>()
    .notNull()
    .default(sql`'{"preset":"arcilla","mode":"auto","avatarShape":"circle"}'::jsonb`),
  status: profileStatus('status').notNull().default('draft'),
  indexable: boolean('indexable').notNull().default(false),
  acceptsContacts: boolean('accepts_contacts').notNull().default(true),
  contactEmail: citext('contact_email'),
  showEmail: boolean('show_email').notNull().default(false),
  phoneE164: text('phone_e164'),
  showPhone: boolean('show_phone').notNull().default(false),
  whatsappEnabled: boolean('whatsapp_enabled').notNull().default(false),
  contentVersion: integer('content_version').notNull().default(1),
  publishedAt: ts('published_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const slugRegistry = pgTable('slug_registry', {
  slug: citext('slug').primaryKey(),
  profileId: uuid('profile_id').references(() => profile.id, { onDelete: 'set null' }),
  kind: slugKind('kind').notNull(),
  skeleton: text('skeleton').notNull(),
  reason: text('reason'),
  createdAt: ts('created_at').notNull().defaultNow(),
  retiredAt: ts('retired_at'),
});

export const shareCode = pgTable('share_code', {
  code: text('code').primaryKey(),
  profileId: uuid('profile_id').references(() => profile.id, { onDelete: 'set null' }),
  variantId: uuid('variant_id'),
  createdAt: ts('created_at').notNull().defaultNow(),
  revokedAt: ts('revoked_at'),
});

export const contactStatus = pgEnum('contact_status', ['new', 'read', 'archived']);
export const contactExchange = pgTable('contact_exchange', {
  id: uuid('id').primaryKey(),
  recipientProfileId: uuid('recipient_profile_id').notNull().references(() => profile.id, { onDelete: 'cascade' }),
  senderUserId: uuid('sender_user_id').references(() => user.id, { onDelete: 'set null' }),
  senderVerified: boolean('sender_verified').notNull().default(false),
  name: text('name').notNull(),
  email: citext('email'),
  phoneE164: text('phone_e164'),
  organization: text('organization'),
  headline: text('headline'),
  message: text('message'),
  privateNote: text('private_note'),
  consentVersion: text('consent_version').notNull(),
  status: contactStatus('status').notNull().default('new'),
  receivedAt: ts('received_at').notNull().defaultNow(),
});

export const profileLink = pgTable('profile_link', {
  id: uuid('id').primaryKey(),
  profileId: uuid('profile_id')
    .notNull()
    .references(() => profile.id, { onDelete: 'cascade' }),
  kind: linkKind('kind').notNull(),
  platform: text('platform'),
  label: text('label').notNull(),
  description: text('description'),
  url: text('url').notNull(),
  position: integer('position').notNull(),
  visible: boolean('visible').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const outboxJob = pgTable('outbox_job', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  kind: text('kind').notNull(),
  payload: jsonb('payload').notNull().default({}),
  runAfter: ts('run_after').notNull().defaultNow(),
  attempts: integer('attempts').notNull().default(0),
  status: outboxStatus('status').notNull().default('pending'),
  lastError: text('last_error'),
  createdAt: ts('created_at').notNull().defaultNow(),
  doneAt: ts('done_at'),
});

export const rateLimitCounter = pgTable(
  'rate_limit_counter',
  {
    key: text('key').notNull(),
    windowStart: ts('window_start').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

export const auditEvent = pgTable('audit_event', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  actorType: text('actor_type').notNull(),
  actorId: uuid('actor_id'),
  action: text('action').notNull(),
  targetType: text('target_type'),
  targetId: text('target_id'),
  metadata: jsonb('metadata').notNull().default({}),
  ipHash: text('ip_hash'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const blockedDomain = pgTable('blocked_domain', {
  domain: citext('domain').primaryKey(),
  reason: text('reason').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const protectedTerm = pgTable('protected_term', {
  term: citext('term').primaryKey(),
  kind: text('kind').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const walletPass = pgTable(
  'wallet_pass',
  {
    id: uuid('id').primaryKey(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'restrict' }),
    platform: walletPlatform('platform').notNull(),
    serial: uuid('serial').notNull().unique(),
    appleAuthTokenHash: bytea('apple_auth_token_hash'),
    googleObjectId: text('google_object_id').unique(),
    includePhoto: boolean('include_photo').notNull().default(true),
    status: passStatus('status').notNull().default('issued'),
    contentVersion: integer('content_version').notNull(),
    issuedAt: ts('issued_at').notNull().defaultNow(),
    savedAt: ts('saved_at'),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    revokedAt: ts('revoked_at'),
  },
  (t) => [uniqueIndex('wallet_pass_one_active').on(t.profileId, t.platform).where(sql`status <> 'revoked'`)],
);

export const appleDeviceRegistration = pgTable(
  'apple_device_registration',
  {
    deviceLibraryId: text('device_library_id').notNull(),
    passId: uuid('pass_id')
      .notNull()
      .references(() => walletPass.id, { onDelete: 'cascade' }),
    pushToken: text('push_token').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.deviceLibraryId, t.passId] })],
);
