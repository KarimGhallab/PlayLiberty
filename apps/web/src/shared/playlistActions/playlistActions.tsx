import {
  IconPencil,
  IconPhoto,
  IconPin,
  IconPinnedOff,
  IconRotate,
  IconShare,
  IconTrash
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useState } from 'react';

import {
  useDeletePlaylist,
  useRemovePlaylistCover,
  useRenamePlaylist,
  useSetPlaylistCover,
  useSyncPlaylist,
  useUpdatePin
} from '@playliberty/api-client';
import type { Playlist } from '@playliberty/contracts';
import { PlaylistSyncStatus, UserRole } from '@playliberty/contracts';
import type { MessageKey, Messages } from '@playliberty/i18n';
import { useI18n } from '@playliberty/i18n';
import {
  type PlaylistActionKey,
  type PlaylistAction as SharedPlaylistAction,
  deleteIntentFor,
  lockedPlaylistActionsFor,
  playlistActionsFor
} from '@playliberty/library';
import type { PendingAction } from '@playliberty/library';

import { problemSentence } from '../api/problem/problem';
import CoverDialog from '../components/CoverDialog/CoverDialog';
import RenamePlaylistDialog from '../components/RenamePlaylistDialog';
import SharePlaylistDialog from '../components/SharePlaylistDialog/SharePlaylistDialog';

/*
 * One module owns a surface's mutations, each playlist's menu and the dialogs; a
 * gallery reads it once, so N items never multiply the observers or dialogs.
 */

export interface PlaylistAction {
  readonly key: PlaylistActionKey;
  readonly label: MessageKey<Messages>;
  readonly Icon: typeof IconShare;
  readonly onSelect: () => void;
  readonly destructive?: true;
  readonly disabled?: boolean;
}

export interface PlaylistActionsOptions {
  /** The consumer's one deferred-action window, which the delete opens. */
  readonly defer: (action: PendingAction) => void;
  /** The sentence the delete toast shows, which differs by surface. */
  readonly deleteMessage: MessageKey<Messages>;
  /** Runs after the delete commits, for a consumer leaving the route. */
  readonly onDeleted?: () => void;
  /*
   * The library's own action: present puts Pin or Unpin on the menu and hands a
   * failed write to the surface, which owns the notice; absent on the detail.
   */
  readonly pin?: {
    readonly onRefused: (error: Error) => void;
  };
  /* The reader's role; a demo keeps the member surface with writes locked. */
  readonly role?: UserRole;
}

export interface PlaylistActions {
  /** The items one playlist's header draws, gated by access; empty before it loads. */
  readonly menuFor: (
    playlist: Playlist | undefined
  ) => readonly PlaylistAction[];
  /** The dialogs, for the page to place. */
  readonly dialogs: ReactNode;
  /** Start one playlist's sync. The same mutation the menu's Sync item runs. */
  readonly syncNow: (playlistId: string) => void;
  /** Whether this playlist's sync is in flight. */
  readonly syncing: (playlistId: string) => boolean;
  /** The reason the menu's locked rows cannot run, or null. */
  readonly menuNoteFor: (playlist: Playlist | undefined) => string | null;
}

export function usePlaylistActions(
  options: PlaylistActionsOptions
): PlaylistActions {
  const { t } = useI18n();
  const sync = useSyncPlaylist();
  const rename = useRenamePlaylist();
  const cover = useSetPlaylistCover();
  const removeCover = useRemovePlaylistCover();
  const remove = useDeletePlaylist();
  const pin = useUpdatePin();
  const [renameTarget, setRenameTarget] = useState<Playlist | null>(null);
  const [shareTarget, setShareTarget] = useState<Playlist | null>(null);
  const [coverTarget, setCoverTarget] = useState<Playlist | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);

  const role = options.role ?? UserRole.Member;
  const includePin = options.pin !== undefined;

  const menuFor = (
    playlist: Playlist | undefined
  ): readonly PlaylistAction[] => {
    if (playlist === undefined) {
      return [];
    }

    /*
     * The shared list decides which actions exist; this module owns the glyph
     * and the control each key draws. A demo keeps the member rows in place,
     * disabled, so the ceiling is legible.
     */
    const allowed = playlistActionsFor(playlist, { includePin, role });
    const locked = lockedPlaylistActionsFor(playlist, { includePin }, role);
    const entries = [
      ...allowed.map(action => ({ action, locked: false })),
      ...locked.map(action => ({ action, locked: true }))
    ];

    return entries.map(({ action, locked: isLocked }) => {
      const control = actionFor(action, playlist, isLocked);
      return control;
    });
  };

  const actionFor = (
    action: SharedPlaylistAction,
    playlist: Playlist,
    isLocked: boolean
  ): PlaylistAction => {
    const control = ((): PlaylistAction => {
      switch (action.key) {
        case 'pin':
          return {
            key: 'pin',
            label: action.label,
            Icon: playlist.pinned ? IconPinnedOff : IconPin,
            disabled:
              pin.isPending && pin.variables?.playlistId === playlist.id,
            onSelect: () => {
              if (options.pin === undefined) {
                return;
              }

              pin.mutate(
                { playlistId: playlist.id, pinned: !playlist.pinned },
                { onError: options.pin.onRefused }
              );
            }
          };
        case 'share':
          return {
            key: 'share',
            label: action.label,
            Icon: IconShare,
            onSelect: () => setShareTarget(playlist)
          };
        case 'rename':
          return {
            key: 'rename',
            label: action.label,
            Icon: IconPencil,
            onSelect: () => setRenameTarget(playlist)
          };
        case 'cover':
          return {
            key: 'cover',
            label: action.label,
            Icon: IconPhoto,
            disabled: cover.isPending || removeCover.isPending,
            onSelect: () => {
              cover.reset();
              removeCover.reset();
              setCoverTarget(playlist);
              setCoverOpen(true);
            }
          };
        case 'sync':
          return {
            key: 'sync',
            label: action.label,
            Icon: IconRotate,
            onSelect: () => sync.mutate(playlist.id),
            disabled:
              (sync.isPending && sync.variables === playlist.id) ||
              playlist.syncStatus === PlaylistSyncStatus.Syncing
          };
        case 'delete':
          return {
            key: 'delete',
            label: action.label,
            Icon: IconTrash,
            destructive: true,
            onSelect: () =>
              options.defer({
                ...deleteIntentFor(t, playlist, options.deleteMessage),
                commit: () =>
                  remove.mutate(playlist.id, { onSuccess: options.onDeleted })
              })
          };
      }
    })();

    return isLocked
      ? { ...control, disabled: true, onSelect: () => undefined }
      : control;
  };

  /*
   * Mount the dialogs only while open: a gallery of closed items must not ask
   * the account directory or the reader's account anything.
   */
  const dialogs =
    renameTarget === null &&
    shareTarget === null &&
    coverTarget === null ? null : (
      <>
        {coverTarget === null ? null : (
          <CoverDialog
            open={coverOpen}
            playlist={coverTarget}
            isWorking={cover.isPending}
            isRemoving={removeCover.isPending}
            problem={cover.isError ? t('coverDialog.uploadFailed') : null}
            removeProblem={
              removeCover.isError ? t('coverDialog.removeFailed') : null
            }
            onSubmit={(file, crop) =>
              cover.mutate(
                { playlistId: coverTarget.id, file, crop },
                { onSuccess: () => setCoverOpen(false) }
              )
            }
            onRemove={() =>
              removeCover.mutate(coverTarget.id, {
                onSuccess: () => setCoverOpen(false)
              })
            }
            onClose={() => setCoverOpen(false)}
            onClosed={() => {
              setCoverTarget(null);
              cover.reset();
              removeCover.reset();
            }}
          />
        )}
        {renameTarget === null ? null : (
          <RenamePlaylistDialog
            open
            currentName={renameTarget.name}
            isWorking={rename.isPending}
            problem={rename.isError ? problemSentence(t, rename.error) : null}
            onSubmit={name =>
              rename.mutate(
                { playlistId: renameTarget.id, name },
                { onSuccess: () => setRenameTarget(null) }
              )
            }
            onClose={() => setRenameTarget(null)}
          />
        )}
        {shareTarget === null ? null : (
          <SharePlaylistDialog
            open
            playlistId={shareTarget.id}
            onClose={() => setShareTarget(null)}
          />
        )}
      </>
    );

  return {
    menuFor,
    dialogs,
    syncNow: playlistId => sync.mutate(playlistId),
    syncing: playlistId => sync.isPending && sync.variables === playlistId,
    menuNoteFor: playlist => {
      if (playlist === undefined) {
        return null;
      }

      return lockedPlaylistActionsFor(playlist, { includePin }, role).length ===
        0
        ? null
        : t('demo.manageReason');
    }
  };
}
