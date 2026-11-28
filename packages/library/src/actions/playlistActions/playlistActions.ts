import type { Playlist } from '@playliberty/contracts';
import { RoleAction, UserRole, roleAllows } from '@playliberty/contracts';
import type { MessageKey, Messages, Translator } from '@playliberty/i18n';

export type PlaylistActionKey =
  'pin' | 'share' | 'rename' | 'cover' | 'sync' | 'delete';

export const UNDO_WINDOW_MS = 6000;

export interface PlaylistAction {
  readonly key: PlaylistActionKey;
  readonly label: MessageKey<Messages>;
}

export interface PlaylistActionsOptions {
  /* The gallery offers the pin; the detail deliberately does not. */
  readonly includePin?: boolean;
  /* The account's role; the default keeps the member's set. */
  readonly role?: UserRole;
}

/* Visibility alone grants the pin, so every access level holds it. The role
 * policy decides the writes and sync; the access level offers them. */
export function playlistActionsFor(
  playlist: Playlist,
  options: PlaylistActionsOptions = {}
): readonly PlaylistAction[] {
  const pin: PlaylistAction = {
    key: 'pin',
    label: playlist.pinned ? 'header.unpin' : 'header.pin'
  };
  const pinned = options.includePin === false ? [] : [pin];
  const role = options.role ?? UserRole.Member;
  const canManage = roleAllows(role, RoleAction.ManagePlaylist);
  const canSync = roleAllows(role, RoleAction.SyncPlaylist);

  if (playlist.access === 'owner') {
    const actions = [...pinned];

    if (canManage) {
      actions.push(
        { key: 'share', label: 'header.share' },
        { key: 'rename', label: 'header.rename' },
        { key: 'cover', label: 'header.cover' }
      );
    }

    if (canSync) {
      actions.push({ key: 'sync', label: 'header.syncNow' });
    }

    if (canManage) {
      actions.push({ key: 'delete', label: 'header.delete' });
    }

    return actions;
  }

  if (playlist.access === 'write') {
    const actions = [...pinned];

    if (canManage) {
      actions.push({ key: 'cover', label: 'header.cover' });
    }

    if (canSync) {
      actions.push({ key: 'sync', label: 'header.syncNow' });
    }

    return actions;
  }

  return pinned;
}

/* The member surface a role loses, so a client can draw the locked rows in
 * place. Visibility alone still grants the pin, so it never appears here. */
export function lockedPlaylistActionsFor(
  playlist: Playlist,
  options: Omit<PlaylistActionsOptions, 'role'> = {},
  role: UserRole = UserRole.Demo
): readonly PlaylistAction[] {
  const allowedKeys = new Set(
    playlistActionsFor(playlist, { ...options, role }).map(action => action.key)
  );

  return playlistActionsFor(playlist, {
    ...options,
    role: UserRole.Member
  }).filter(action => !allowedKeys.has(action.key));
}

export interface DeleteIntent {
  readonly id: string;
  readonly message: string;
  readonly detail: string;
}

export function deleteIntentFor(
  t: Translator<Messages>,
  playlist: Playlist,
  messageKey: MessageKey<Messages> = 'library.deleteDeferred'
): DeleteIntent {
  return {
    id: playlist.id,
    message: t(messageKey),
    detail: playlist.name
  };
}
