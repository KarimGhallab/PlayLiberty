import { endpoints } from '@playliberty/contracts';
import {
  PlayerCoverFailure,
  selectPlayerCover
} from '@playliberty/ui-foundation';

import { mediaAddress } from '../../../api/credentialed/credentialed';
import type { ApiConfig } from '../../../auth/useApiConfig/useApiConfig';
import type { PlayerTrack } from '../../playerTrack';

/** The one state the Android media service and its notification draw. */
export interface BackgroundPlaybackState {
  readonly title: string;
  readonly playlistName: string;
  readonly route: string;
  readonly artworkUrl: string;
  readonly artworkHeaders: Record<string, string>;
  readonly isPlaying: boolean;
  readonly positionSeconds: number;
  readonly durationSeconds: number;
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  readonly playLabel: string;
  readonly pauseLabel: string;
  readonly previousLabel: string;
  readonly nextLabel: string;
  readonly channelName: string;
}

export interface BackgroundPlaybackLabels {
  readonly play: string;
  readonly pause: string;
  readonly previous: string;
  readonly next: string;
  readonly channel: string;
}

export interface BackgroundTrackInput {
  readonly track: PlayerTrack;
  readonly playlistId: string | null;
  readonly playlistName: string | null;
  readonly route: string;
  readonly coverUpdatedAt: string | null;
  readonly coverTrackId: string | null;
  readonly isPlaying: boolean;
  readonly positionSeconds: number;
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  readonly config: ApiConfig | null;
  readonly labels: BackgroundPlaybackLabels;
}

function artworkFor(input: BackgroundTrackInput): {
  readonly url: string;
  readonly headers: Record<string, string>;
} {
  const { config, track, playlistId, coverUpdatedAt, coverTrackId } = input;

  if (config === null) {
    return { url: '', headers: {} };
  }

  const selection = selectPlayerCover(
    {
      coverUpdatedAt,
      coverTrackId,
      playingTrackId: track.id,
      playingTrackHasThumbnail: track.thumbnailPath !== null
    },
    PlayerCoverFailure.None
  );

  if (selection.level === 'custom' && playlistId !== null) {
    const source = mediaAddress(config, endpoints.playlistCover, {
      playlistId
    });

    return {
      url:
        selection.version === null
          ? source.uri
          : `${source.uri}?v=${encodeURIComponent(selection.version)}`,
      headers: source.headers
    };
  }

  if (selection.level === 'track' && coverTrackId !== null) {
    const source = mediaAddress(config, endpoints.trackThumbnail, {
      trackId: coverTrackId
    });

    return { url: source.uri, headers: source.headers };
  }

  if (selection.level === 'playing' && track.thumbnailPath !== null) {
    const source = mediaAddress(config, endpoints.trackThumbnail, {
      trackId: track.id
    });

    return { url: source.uri, headers: source.headers };
  }

  return { url: '', headers: {} };
}

/* The service receives one plain state object, so the notification and the lock
 * screen cannot disagree with the bar about what is playing. */
export function backgroundPlaybackState(
  input: BackgroundTrackInput
): BackgroundPlaybackState {
  const artwork = artworkFor(input);

  return {
    title: input.track.title,
    playlistName: input.playlistName ?? '',
    route: input.route,
    artworkUrl: artwork.url,
    artworkHeaders: artwork.headers,
    isPlaying: input.isPlaying,
    positionSeconds: input.positionSeconds,
    durationSeconds: input.track.durationSeconds ?? 0,
    canPrevious: input.canPrevious,
    canNext: input.canNext,
    playLabel: input.labels.play,
    pauseLabel: input.labels.pause,
    previousLabel: input.labels.previous,
    nextLabel: input.labels.next,
    channelName: input.labels.channel
  };
}
