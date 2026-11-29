import { randomUUID } from 'node:crypto';

import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core';

import {
  AssociationOrigin,
  ClientReportKind,
  EgressStatus,
  FailureKind,
  PlaylistSort,
  PlaylistSyncStatus,
  Provider,
  ShareLevel,
  SyncRunStatus,
  TrackFileStatus,
  TrackSourceStatus,
  UserRole
} from '@playliberty/contracts';

const createdAt = (): string => new Date().toISOString();

export const accounts = sqliteTable('account', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => randomUUID()),
  pangolinUserId: text('pangolin_user_id').notNull().unique(),
  displayName: text('display_name').notNull(),
  email: text('email'),
  avatarUrl: text('avatar_url'),
  role: text('role').$type<UserRole>().notNull(),
  createdAt: text('created_at').notNull().$defaultFn(createdAt),
  updatedAt: text('updated_at').notNull().$defaultFn(createdAt)
});

export const playlists = sqliteTable(
  'playlist',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    ownerAccountId: text('owner_account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    provider: text('provider').$type<Provider>().notNull(),
    sourcePlaylistId: text('source_playlist_id').notNull(),
    sourceUrl: text('source_url'),
    syncStatus: text('sync_status')
      .$type<PlaylistSyncStatus>()
      .notNull()
      .default(PlaylistSyncStatus.Idle),
    skipNonMusic: integer('skip_non_music', { mode: 'boolean' })
      .notNull()
      .default(true),
    sort: text('sort').$type<PlaylistSort>(),
    lastSyncedAt: text('last_synced_at'),
    coverPath: text('cover_path'),
    coverUpdatedAt: text('cover_updated_at'),
    trackCount: integer('track_count').notNull().default(0),
    createdAt: text('created_at').notNull().$defaultFn(createdAt),
    updatedAt: text('updated_at').notNull().$defaultFn(createdAt)
  },
  table => [
    uniqueIndex('playlist_source_unique').on(
      table.ownerAccountId,
      table.provider,
      table.sourcePlaylistId
    ),
    index('playlist_owner_idx').on(table.ownerAccountId)
  ]
);

export const tracks = sqliteTable(
  'track',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    provider: text('provider').$type<Provider>().notNull(),
    videoId: text('video_id').notNull().unique(),
    title: text('title').notNull(),
    durationSeconds: integer('duration_seconds'),
    skipNonMusic: integer('skip_non_music', { mode: 'boolean' })
      .notNull()
      .default(true),
    thumbnailPath: text('thumbnail_path'),
    thumbnailUrl: text('thumbnail_url'),
    fileStatus: text('file_status')
      .$type<TrackFileStatus>()
      .notNull()
      .default(TrackFileStatus.Pending),
    sourceStatus: text('source_status')
      .$type<TrackSourceStatus>()
      .notNull()
      .default(TrackSourceStatus.Available),
    filePath: text('file_path'),
    failureKind: text('failure_kind').$type<FailureKind>(),
    failureReason: text('failure_reason'),
    createdAt: text('created_at').notNull().$defaultFn(createdAt),
    updatedAt: text('updated_at').notNull().$defaultFn(createdAt)
  },
  table => [index('track_file_status_idx').on(table.fileStatus)]
);

export const associations = sqliteTable(
  'association',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    playlistId: text('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    origin: text('origin').$type<AssociationOrigin>().notNull(),
    position: integer('position').notNull(),
    addedAt: text('added_at').notNull().$defaultFn(createdAt)
  },
  table => [
    uniqueIndex('association_playlist_track_unique').on(
      table.playlistId,
      table.trackId
    ),
    index('association_playlist_idx').on(table.playlistId),
    index('association_track_idx').on(table.trackId)
  ]
);

export const suppressions = sqliteTable(
  'suppression',
  {
    playlistId: text('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    videoId: text('video_id').notNull(),
    removedAt: text('removed_at').notNull().$defaultFn(createdAt)
  },
  table => [primaryKey({ columns: [table.playlistId, table.videoId] })]
);

export const shares = sqliteTable(
  'share',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    playlistId: text('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    level: text('level').$type<ShareLevel>().notNull(),
    createdAt: text('created_at').notNull().$defaultFn(createdAt)
  },
  table => [
    uniqueIndex('share_playlist_account_unique').on(
      table.playlistId,
      table.accountId
    ),
    index('share_account_idx').on(table.accountId)
  ]
);

/* A playlist's placement in an account's gallery. The pair is the key; pinning
 * refreshes `pinned_at`; created and deleted, never edited. */
export const playlistPins = sqliteTable(
  'playlist_pin',
  {
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    playlistId: text('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    pinnedAt: text('pinned_at').notNull().$defaultFn(createdAt)
  },
  table => [
    primaryKey({ columns: [table.accountId, table.playlistId] }),
    index('playlist_pin_account_idx').on(table.accountId, table.pinnedAt)
  ]
);

export const syncRuns = sqliteTable(
  'sync_run',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    playlistId: text('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    status: text('status').$type<SyncRunStatus>().notNull(),
    addedCount: integer('added_count').notNull().default(0),
    retainedCount: integer('retained_count').notNull().default(0),
    removedCount: integer('removed_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    startedAt: text('started_at').notNull().$defaultFn(createdAt),
    finishedAt: text('finished_at'),
    error: text('error')
  },
  table => [index('sync_run_playlist_idx').on(table.playlistId)]
);

/* One row per installed Proton config. The name is the file stem and the key;
 * every other column is the last measured state, never an assumption. */
export const egressConfigs = sqliteTable('egress_config', {
  name: text('name').primaryKey(),
  endpoint: text('endpoint'),
  status: text('status')
    .$type<EgressStatus>()
    .notNull()
    .default(EgressStatus.Unknown),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  lastAttemptAt: text('last_attempt_at'),
  lastError: text('last_error'),
  lastCheckAt: text('last_check_at'),
  lastExitIp: text('last_exit_ip'),
  lastSwitchAt: text('last_switch_at'),
  active: integer('active', { mode: 'boolean' }).notNull().default(false),
  updatedAt: text('updated_at').notNull().$defaultFn(createdAt)
});

/* One family per provisioning, keyed by the Pangolin user. The exchange has no
 * account, so the user id is the owner on the token paths. */
export const refreshFamilies = sqliteTable(
  'refresh_family',
  {
    id: text('id').primaryKey(),
    pangolinUserId: text('pangolin_user_id').notNull(),
    createdAt: text('created_at').notNull(),
    lastUsedAt: text('last_used_at'),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at')
  },
  table => [index('refresh_family_user_idx').on(table.pangolinUserId)]
);

/* Only the hash is stored; the plaintext exists on the client and, briefly, in
 * the server's process. */
export const refreshTokens = sqliteTable(
  'refresh_token',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    familyId: text('family_id')
      .notNull()
      .references(() => refreshFamilies.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: text('expires_at').notNull(),
    consumedAt: text('consumed_at')
  },
  table => [index('refresh_token_family_idx').on(table.familyId)]
);

/* The Pangolin token id, never its secret. Sign-out and reuse delete every
 * unexpired access token, so each one needs a row. */
export const accessTokens = sqliteTable(
  'access_token',
  {
    pangolinTokenId: text('pangolin_token_id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => refreshFamilies.id, { onDelete: 'cascade' }),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at'),
    edgeDeletedAt: text('edge_deleted_at')
  },
  table => [index('access_token_family_idx').on(table.familyId)]
);

/* One failure from the release app. The report id is the primary key, so a
 * retry cannot write a second row; JSON parts stay text, never queried inside. */
export const clientReports = sqliteTable(
  'client_report',
  {
    id: text('id').primaryKey(),
    installId: text('install_id').notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<ClientReportKind>().notNull(),
    appVersion: text('app_version').notNull(),
    versionCode: integer('version_code').notNull(),
    platform: text('platform').notNull(),
    osVersion: text('os_version').notNull(),
    deviceModel: text('device_model').notNull(),
    deviceBrand: text('device_brand').notNull(),
    abi: text('abi'),
    route: text('route').notNull(),
    fingerprint: text('fingerprint').notNull(),
    stack: text('stack'),
    nativeExit: text('native_exit'),
    breadcrumbs: text('breadcrumbs').notNull(),
    requestIds: text('request_ids').notNull(),
    player: text('player'),
    capturedAt: text('captured_at').notNull(),
    receivedAt: text('received_at').notNull().$defaultFn(createdAt)
  },
  table => [
    index('client_report_fingerprint_idx').on(
      table.fingerprint,
      table.receivedAt
    ),
    index('client_report_received_idx').on(table.receivedAt)
  ]
);

export type AccountRow = typeof accounts.$inferSelect;
export type PlaylistRow = typeof playlists.$inferSelect;
export type TrackRow = typeof tracks.$inferSelect;
export type AssociationRow = typeof associations.$inferSelect;
export type ShareRow = typeof shares.$inferSelect;
export type PlaylistPinRow = typeof playlistPins.$inferSelect;
export type SyncRunRow = typeof syncRuns.$inferSelect;
export type EgressConfigRow = typeof egressConfigs.$inferSelect;
export type RefreshFamilyRow = typeof refreshFamilies.$inferSelect;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;
export type AccessTokenRow = typeof accessTokens.$inferSelect;
export type ClientReportRow = typeof clientReports.$inferSelect;
