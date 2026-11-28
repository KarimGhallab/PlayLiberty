import { describe, expect, it } from '@jest/globals';

import type { Playlist, PlaylistTrack, SyncRun } from '@playliberty/contracts';
import {
  AssociationOrigin,
  PlaylistSort,
  PlaylistSyncStatus,
  Provider,
  ShareLevel,
  SyncRunStatus,
  TrackFileStatus,
  TrackSourceStatus,
  UserRole
} from '@playliberty/contracts';

import {
  playlistHeaderActionsFor,
  playlistQueueFor,
  playlistRole,
  playlistSyncFor,
  playlistTrackActionsFor,
  playlistViewFor
} from './playlistView';

const playlist: Playlist = {
  id: 'playlist-1',
  ownerAccountId: 'account-1',
  name: 'Rain On The Window',
  coverTrackId: 'a',
  coverUpdatedAt: null,
  provider: Provider.Youtube,
  sourcePlaylistId: 'PL-demo',
  syncStatus: PlaylistSyncStatus.Idle,
  lastSyncedAt: null,
  trackCount: 3,
  skipNonMusic: true,
  sort: PlaylistSort.Playlist,
  access: 'owner',
  hasShares: false,
  pinned: false,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z'
};

function association(
  id: string,
  fileStatus: TrackFileStatus = TrackFileStatus.Stored
): PlaylistTrack {
  return {
    track: {
      id,
      provider: Provider.Youtube,
      videoId: `video-${id}`,
      title: id,
      durationSeconds: 100,
      skipNonMusic: false,
      thumbnailPath: null,
      fileStatus,
      sourceStatus: TrackSourceStatus.Available,
      failureKind: null,
      failureReason: null,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z'
    },
    origin: AssociationOrigin.Remote,
    position: 0
  };
}

const a = association('a');
const b = association('b');
const failed = association('c', TrackFileStatus.Failed);

function run(status: SyncRunStatus): SyncRun {
  return {
    id: 'run-1',
    playlistId: playlist.id,
    status,
    addedCount: 0,
    retainedCount: 0,
    removedCount: 0,
    failedCount: 0,
    startedAt: '2026-11-01T00:00:00.000Z',
    finishedAt: null,
    error: null
  };
}

describe('the playlist header actions', () => {
  it('resolves the role once with the safe Demo fallback', () => {
    expect(playlistRole(undefined)).toBe(UserRole.Demo);
    expect(playlistRole(UserRole.Member)).toBe(UserRole.Member);
  });

  it('merges the member rows a Demo loses and marks them disabled', () => {
    const view = playlistHeaderActionsFor(playlist);

    expect(view.role).toBe(UserRole.Demo);
    expect(view.actions.map(action => action.key)).toEqual([
      'pin',
      'sync',
      'share',
      'rename',
      'cover',
      'delete'
    ]);
    expect(
      view.actions.filter(action => action.disabled === true).map(a => a.key)
    ).toEqual(['share', 'rename', 'cover', 'delete']);
    expect(view.lockedReason).toBe('demo.manageReason');
  });

  it('keeps every row enabled for a member', () => {
    const view = playlistHeaderActionsFor(playlist, {
      role: UserRole.Member
    });

    expect(view.actions.every(action => action.disabled !== true)).toBe(true);
    expect(view.lockedReason).toBeNull();
  });

  it('omits the pin for the detail and the sync where the state line owns it', () => {
    const view = playlistHeaderActionsFor(playlist, {
      includePin: false,
      omitSync: true,
      role: UserRole.Member
    });

    expect(view.actions.map(action => action.key)).toEqual([
      'share',
      'rename',
      'cover',
      'delete'
    ]);
  });
});

describe('the playlist track actions', () => {
  it('merges the locked repairs a Demo cannot run', () => {
    const view = playlistTrackActionsFor(playlist, {
      target: failed
    });

    expect(view.actions.map(action => action.key)).toEqual([
      'copy',
      'retry',
      'fetchWhole',
      'remove'
    ]);
    expect(
      view.actions.filter(action => action.disabled === true).map(a => a.key)
    ).toEqual(['retry', 'fetchWhole', 'remove']);
    expect(view.lockedReason).toBe('demo.trackReason');
  });

  it('keeps a busy row locked to copy while the member rows stay visible', () => {
    const view = playlistTrackActionsFor(playlist, {
      target: failed,
      busy: true
    });

    expect(view.actions.map(action => action.key)).toEqual([
      'copy',
      'retry',
      'fetchWhole',
      'remove'
    ]);
  });

  it('returns no rows without a target', () => {
    expect(playlistTrackActionsFor(playlist, { target: null })).toEqual({
      actions: [],
      lockedReason: null
    });
  });
});

describe('the sync state', () => {
  it('is in flight while the run is live and the playlist is idle', () => {
    const view = playlistSyncFor(playlist, {
      latestRun: run(SyncRunStatus.Running),
      pending: false
    });

    expect(view).toEqual({
      syncing: true,
      inFlight: true,
      running: true,
      canCancel: true,
      syncable: true
    });
  });

  it('is not startable while the playlist holds a syncing status', () => {
    const view = playlistSyncFor(
      { ...playlist, syncStatus: PlaylistSyncStatus.Syncing },
      { latestRun: run(SyncRunStatus.Running), pending: false }
    );

    expect(view.syncing).toBe(true);
    expect(view.inFlight).toBe(true);
    expect(view.syncable).toBe(false);
  });

  it('holds the local mutation as in flight without a running run', () => {
    const view = playlistSyncFor(playlist, {
      latestRun: run(SyncRunStatus.Completed),
      pending: true
    });

    expect(view.running).toBe(false);
    expect(view.inFlight).toBe(true);
    expect(view.canCancel).toBe(false);
  });

  it('refuses a read playlist', () => {
    const view = playlistSyncFor(
      { ...playlist, access: ShareLevel.Read },
      { latestRun: null, pending: false }
    );

    expect(view.syncing).toBe(false);
    expect(view.canCancel).toBe(false);
    expect(view.syncable).toBe(false);
  });
});

describe('the queue view', () => {
  it('is the queue only for its own playlist and then follows its shuffle', () => {
    expect(
      playlistQueueFor({
        playlistId: 'playlist-1',
        queueKey: 'playlist-1',
        shuffled: true
      })
    ).toEqual({ isQueue: true, shuffled: true });

    expect(
      playlistQueueFor({
        playlistId: 'playlist-1',
        queueKey: 'playlist-2',
        shuffled: true
      })
    ).toEqual({ isQueue: false, shuffled: false });
  });
});

describe('the playlist view', () => {
  it('returns the role, actions, sync, queue-ordered rows and queue state', () => {
    const view = playlistViewFor({
      playlist,
      header: { includePin: false, omitSync: true },
      latestRun: run(SyncRunStatus.Running),
      syncPending: false,
      trackTarget: failed,
      items: [a, b, failed],
      hiddenIds: new Set(['b']),
      queueKey: 'playlist-1',
      queueIds: ['c', 'a', 'b'],
      shuffled: true
    });

    expect(view.role).toBe(UserRole.Demo);
    expect(view.canWrite).toBe(false);
    expect(view.canWriteAsMember).toBe(true);
    expect(view.canSync).toBe(true);
    expect(view.header.actions.map(action => action.key)).toEqual([
      'share',
      'rename',
      'cover',
      'delete'
    ]);
    expect(view.track.actions.map(action => action.key)).toEqual([
      'copy',
      'retry',
      'fetchWhole',
      'remove'
    ]);
    expect(view.sync.inFlight).toBe(true);
    expect(view.rows.map(entry => entry.track.id)).toEqual(['c', 'a']);
    expect(view.queue).toEqual({ isQueue: true, shuffled: true });
  });

  it('keeps the source order for another playlist or an unshuffled queue', () => {
    const base = {
      playlist,
      latestRun: null,
      syncPending: false,
      trackTarget: null,
      items: [a, b, failed],
      queueIds: ['c', 'a', 'b']
    } as const;

    expect(
      playlistViewFor({
        ...base,
        queueKey: 'playlist-2',
        shuffled: true
      }).rows.map(entry => entry.track.id)
    ).toEqual(['a', 'b', 'c']);

    expect(
      playlistViewFor({
        ...base,
        queueKey: 'playlist-1',
        shuffled: false
      }).rows.map(entry => entry.track.id)
    ).toEqual(['a', 'b', 'c']);
  });
});
