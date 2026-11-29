import { useEffect, useState } from 'react';

import { usePlaylist } from '@playliberty/api-client';
import type { Playlist } from '@playliberty/contracts';
import { endpoints } from '@playliberty/contracts';
import {
  PlayerCoverFailure,
  nextPlayerCoverFailure,
  playerCoverKey,
  selectPlayerCover
} from '@playliberty/ui-foundation';
import type {
  PlayerCoverFields,
  PlayerCoverSelection
} from '@playliberty/ui-foundation';

import { mediaUrl } from '../../api/endpoints/endpoints';
import { usePlayerStore } from '../playerStore/playerStore';
import { currentTrack } from '../types';

export interface PlayerBarCover {
  readonly source: string | null;
  readonly onError: () => void;
}

/* The shared player chain, then the client's URL. A surface with no image
 * leaves the sleeve fallback to the bar. */
function coverOf(
  playlist: Playlist | undefined,
  selection: PlayerCoverSelection,
  playingTrackId: string
): string | null {
  if (selection.level === 'custom' && playlist !== undefined) {
    const path = mediaUrl(endpoints.playlistCover, {
      playlistId: playlist.id
    });

    return selection.version === null
      ? path
      : `${path}?v=${encodeURIComponent(selection.version)}`;
  }

  if (
    selection.level === 'track' &&
    playlist !== undefined &&
    playlist.coverTrackId !== null
  ) {
    return mediaUrl(endpoints.trackThumbnail, {
      trackId: playlist.coverTrackId
    });
  }

  if (selection.level === 'playing') {
    return mediaUrl(endpoints.trackThumbnail, { trackId: playingTrackId });
  }

  return null;
}

export function usePlayerBarCover(): PlayerBarCover {
  const current = usePlayerStore(currentTrack);
  const playlist = usePlaylist(current?.playlistId ?? null);
  const [failure, setFailure] = useState(PlayerCoverFailure.None);
  const fields: PlayerCoverFields | null =
    current === null
      ? null
      : {
          coverUpdatedAt: playlist.data?.coverUpdatedAt ?? null,
          coverTrackId: playlist.data?.coverTrackId ?? null,
          playingTrackId: current.id,
          playingTrackHasThumbnail: current.thumbnailPath !== null
        };
  const key = fields === null ? '' : playerCoverKey(fields);

  useEffect(() => {
    setFailure(PlayerCoverFailure.None);
  }, [key]);

  if (current === null || fields === null) {
    return { source: null, onError: () => {} };
  }

  const selection = selectPlayerCover(fields, failure);

  return {
    source: coverOf(playlist.data, selection, current.id),
    onError: () =>
      setFailure(previous => nextPlayerCoverFailure(selection.level, previous))
  };
}
