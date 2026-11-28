import type { Playlist } from '@playliberty/contracts';
import {
  PlaylistSyncStatus,
  RoleAction,
  UserRole,
  roleAllows
} from '@playliberty/contracts';

/** The owner or a write collaborator may change the playlist. A demo is a
 * ceiling: it syncs but does not curate. An unloaded playlist is not writable. */
export function canWritePlaylist(
  playlist: Playlist | undefined,
  role: UserRole = UserRole.Member
): boolean {
  if (!roleAllows(role, RoleAction.CurateTrack)) {
    return false;
  }

  const access = playlist?.access ?? null;

  return access === 'owner' || access === 'write';
}

/** Sync follows the access level. The role policy grants sync to every role
 * today; the policy stays the single decision. */
export function canSyncPlaylist(
  playlist: Playlist | undefined,
  role: UserRole = UserRole.Member
): boolean {
  if (!roleAllows(role, RoleAction.SyncPlaylist)) {
    return false;
  }

  const access = playlist?.access ?? null;

  return access === 'owner' || access === 'write';
}

/** A sync can start now: the access and role grant it and no run is live. */
export function canStartSync(
  playlist: Playlist | undefined,
  role: UserRole = UserRole.Member
): boolean {
  if (
    playlist === undefined ||
    playlist.syncStatus === PlaylistSyncStatus.Syncing
  ) {
    return false;
  }

  return canSyncPlaylist(playlist, role);
}
