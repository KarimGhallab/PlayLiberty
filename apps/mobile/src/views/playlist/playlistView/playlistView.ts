import type { Playlist, PlaylistTrack, SyncRun } from '@playliberty/contracts';
import {
  PlaylistSyncStatus,
  SyncRunStatus,
  UserRole
} from '@playliberty/contracts';
import type { MessageKey, Messages } from '@playliberty/i18n';
import {
  canStartSync,
  canSyncPlaylist,
  canWritePlaylist,
  lockedPlaylistActionsFor,
  lockedTrackActionsFor,
  playlistActionsFor,
  trackActionsFor
} from '@playliberty/library';
import type { PlaylistAction, TrackAction } from '@playliberty/library';
import { orderTracksByQueue } from '@playliberty/player';

export interface PlaylistActionRow extends PlaylistAction {
  readonly disabled?: boolean;
}

export interface TrackActionRow extends TrackAction {
  readonly disabled?: boolean;
}

export interface PlaylistHeaderActionsOptions {
  readonly role?: UserRole;
  readonly includePin?: boolean;
  readonly omitSync?: boolean;
}

export interface PlaylistHeaderActionsView {
  readonly role: UserRole;
  readonly actions: readonly PlaylistActionRow[];
  readonly lockedReason: MessageKey<Messages> | null;
}

export interface PlaylistTrackActionsOptions {
  readonly role?: UserRole;
  readonly target: PlaylistTrack | null;
  readonly busy?: boolean;
}

export interface PlaylistTrackActionsView {
  readonly actions: readonly TrackActionRow[];
  readonly lockedReason: MessageKey<Messages> | null;
}

export interface PlaylistSyncInput {
  readonly latestRun: SyncRun | null;
  readonly pending: boolean;
}

export interface PlaylistSyncView {
  readonly syncing: boolean;
  readonly inFlight: boolean;
  readonly running: boolean;
  readonly canCancel: boolean;
  readonly syncable: boolean;
}

export interface PlaylistQueueInput {
  readonly playlistId: string | undefined;
  readonly queueKey: string | null;
  readonly shuffled: boolean;
}

export interface PlaylistQueueView {
  readonly isQueue: boolean;
  readonly shuffled: boolean;
}

export interface PlaylistRowsInput {
  readonly playlistId: string | undefined;
  readonly items: readonly PlaylistTrack[];
  readonly hiddenIds?: ReadonlySet<string>;
  readonly queueKey: string | null;
  readonly queueIds: readonly string[];
  readonly shuffled: boolean;
}

export interface PlaylistViewInput {
  readonly playlist: Playlist;
  readonly role?: UserRole;
  readonly header?: Omit<PlaylistHeaderActionsOptions, 'role'>;
  readonly latestRun: SyncRun | null;
  readonly syncPending: boolean;
  readonly trackTarget: PlaylistTrack | null;
  readonly trackBusy?: boolean;
  readonly items: readonly PlaylistTrack[];
  readonly hiddenIds?: ReadonlySet<string>;
  readonly queueKey: string | null;
  readonly queueIds: readonly string[];
  readonly shuffled: boolean;
}

export interface PlaylistView {
  readonly role: UserRole;
  readonly canWrite: boolean;
  readonly canWriteAsMember: boolean;
  readonly canSync: boolean;
  readonly header: PlaylistHeaderActionsView;
  readonly track: PlaylistTrackActionsView;
  readonly sync: PlaylistSyncView;
  readonly rows: readonly PlaylistTrack[];
  readonly queue: PlaylistQueueView;
}

const EMPTY_HIDDEN: ReadonlySet<string> = new Set();

/* The one Role fallback for the mobile surfaces: the safest set until `/me`
 * answers. The package policy defaults stay untouched. */
export function playlistRole(role: UserRole | undefined): UserRole {
  return role ?? UserRole.Demo;
}

export function playlistHeaderActionsFor(
  playlist: Playlist,
  options: PlaylistHeaderActionsOptions = {}
): PlaylistHeaderActionsView {
  const role = playlistRole(options.role);
  const allowed = playlistActionsFor(playlist, {
    includePin: options.includePin,
    role
  });
  const locked = lockedPlaylistActionsFor(
    playlist,
    { includePin: options.includePin },
    role
  );
  const keep = (action: PlaylistAction): boolean =>
    options.omitSync !== true || action.key !== 'sync';
  const allowedActions = allowed.filter(keep);
  const lockedActions = locked.filter(keep);

  return {
    role,
    actions: [
      ...allowedActions,
      ...lockedActions.map(action => ({ ...action, disabled: true }))
    ],
    lockedReason: lockedActions.length === 0 ? null : 'demo.manageReason'
  };
}

export function playlistTrackActionsFor(
  playlist: Playlist,
  options: PlaylistTrackActionsOptions
): PlaylistTrackActionsView {
  const target = options.target;

  if (target === null) {
    return { actions: [], lockedReason: null };
  }

  const role = playlistRole(options.role);
  const memberCanWrite = canWritePlaylist(playlist, UserRole.Member);
  const allowed = trackActionsFor(
    target.track,
    memberCanWrite,
    playlist.skipNonMusic,
    options.busy === true,
    role
  );
  const locked = lockedTrackActionsFor(
    target.track,
    memberCanWrite,
    playlist.skipNonMusic,
    false,
    role
  );

  return {
    actions: [
      ...allowed,
      ...locked.map(action => ({ ...action, disabled: true }))
    ],
    lockedReason: locked.length === 0 ? null : 'demo.trackReason'
  };
}

export function playlistSyncFor(
  playlist: Playlist,
  input: PlaylistSyncInput,
  role: UserRole = UserRole.Demo
): PlaylistSyncView {
  const running = input.latestRun?.status === SyncRunStatus.Running;
  const syncing =
    running &&
    (playlist.syncStatus === PlaylistSyncStatus.Idle ||
      playlist.syncStatus === PlaylistSyncStatus.Syncing);
  const canSync = canSyncPlaylist(playlist, role);

  return {
    syncing,
    inFlight:
      input.pending ||
      syncing ||
      playlist.syncStatus === PlaylistSyncStatus.Syncing,
    running,
    canCancel: canSync && running,
    syncable: canStartSync(playlist, role)
  };
}

export function playlistQueueFor(input: PlaylistQueueInput): PlaylistQueueView {
  const isQueue =
    input.playlistId !== undefined && input.queueKey === input.playlistId;

  return { isQueue, shuffled: isQueue && input.shuffled };
}

export function playlistRowsFor(
  input: PlaylistRowsInput
): readonly PlaylistTrack[] {
  const visible = input.items.filter(
    entry => !(input.hiddenIds ?? EMPTY_HIDDEN).has(entry.track.id)
  );
  const queue = playlistQueueFor(input);

  return queue.shuffled ? orderTracksByQueue(visible, input.queueIds) : visible;
}

export function playlistViewFor(input: PlaylistViewInput): PlaylistView {
  const role = playlistRole(input.role);
  const header = playlistHeaderActionsFor(input.playlist, {
    ...input.header,
    role
  });
  const track = playlistTrackActionsFor(input.playlist, {
    role,
    target: input.trackTarget,
    busy: input.trackBusy
  });
  const sync = playlistSyncFor(
    input.playlist,
    { latestRun: input.latestRun, pending: input.syncPending },
    role
  );
  const queue = playlistQueueFor({
    playlistId: input.playlist.id,
    queueKey: input.queueKey,
    shuffled: input.shuffled
  });
  const rows = playlistRowsFor({
    playlistId: input.playlist.id,
    items: input.items,
    hiddenIds: input.hiddenIds,
    queueKey: input.queueKey,
    queueIds: input.queueIds,
    shuffled: input.shuffled
  });

  return {
    role,
    canWrite: canWritePlaylist(input.playlist, role),
    canWriteAsMember: canWritePlaylist(input.playlist, UserRole.Member),
    canSync: canSyncPlaylist(input.playlist, role),
    header,
    track,
    sync,
    rows,
    queue
  };
}
