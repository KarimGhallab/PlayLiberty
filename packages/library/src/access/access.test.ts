import { describe, expect, it } from 'vitest';

import type { Playlist } from '@playliberty/contracts';
import {
  PlaylistSyncStatus,
  RoleAction,
  ShareLevel,
  UserRole,
  roleAllows
} from '@playliberty/contracts';

import { canStartSync, canSyncPlaylist, canWritePlaylist } from './access.js';

const ALL_ACTIONS = Object.values(RoleAction);
const MEMBER_ACTIONS = ALL_ACTIONS.filter(
  action => action !== RoleAction.ManageEgress
);

function playlist(access: Playlist['access']): Playlist {
  return { access } as Playlist;
}

describe('canWritePlaylist', () => {
  it('lets the owner and a write collaborator change the playlist', () => {
    expect(canWritePlaylist(playlist('owner'))).toBe(true);
    expect(canWritePlaylist(playlist(ShareLevel.Write))).toBe(true);
  });

  it('lets a read collaborator and an unloaded playlist change nothing', () => {
    expect(canWritePlaylist(playlist(ShareLevel.Read))).toBe(false);
    expect(canWritePlaylist(undefined)).toBe(false);
  });

  it('denies every write to a demo but keeps sync on owner and write', () => {
    expect(canWritePlaylist(playlist('owner'), UserRole.Demo)).toBe(false);
    expect(canWritePlaylist(playlist(ShareLevel.Write), UserRole.Demo)).toBe(
      false
    );
    expect(canSyncPlaylist(playlist('owner'))).toBe(true);
    expect(canSyncPlaylist(playlist(ShareLevel.Write))).toBe(true);
    expect(canSyncPlaylist(playlist(ShareLevel.Read))).toBe(false);
    expect(canSyncPlaylist(undefined)).toBe(false);
  });
});

describe('canStartSync', () => {
  it('needs the access grant and an idle playlist', () => {
    expect(canStartSync(playlist('owner'))).toBe(true);
    expect(canStartSync(playlist(ShareLevel.Read))).toBe(false);
    expect(canStartSync(undefined)).toBe(false);
    expect(
      canStartSync({
        ...playlist('owner'),
        syncStatus: PlaylistSyncStatus.Syncing
      })
    ).toBe(false);
  });
});

describe('the role policy', () => {
  it('lets Admin perform every action', () => {
    expect(
      ALL_ACTIONS.filter(action => roleAllows(UserRole.Admin, action))
    ).toEqual(ALL_ACTIONS);
  });

  it('lets Member perform every action except egress', () => {
    expect(
      ALL_ACTIONS.filter(action => roleAllows(UserRole.Member, action))
    ).toEqual(MEMBER_ACTIONS);
  });

  it('lets Demo sync only', () => {
    expect(
      ALL_ACTIONS.filter(action => roleAllows(UserRole.Demo, action))
    ).toEqual([RoleAction.SyncPlaylist]);
  });
});
