import type { Playlist } from '@playliberty/contracts';

export enum CoverFailure {
  None = 'none',
  Custom = 'custom',
  Track = 'track'
}

export type CoverLevel = 'custom' | 'track' | 'sleeve';

export interface CoverSelection {
  readonly level: CoverLevel;
  /** The cache version to append to the selected image, if it carries one. */
  readonly version: string | null;
}

export interface CoverSelectionOptions {
  /* The cover dialog previews the custom image alone; the surfaces draw both. */
  readonly includeCustom?: boolean;
}

type CoverFields = Pick<Playlist, 'coverUpdatedAt' | 'coverTrackId'>;

/* The custom image, then the first track's thumbnail, then the sleeve; a
 * failure at one image level falls to the next. */
export function selectPlaylistCover(
  playlist: CoverFields,
  failure: CoverFailure,
  options: CoverSelectionOptions = {}
): CoverSelection {
  if (
    options.includeCustom !== false &&
    playlist.coverUpdatedAt !== null &&
    failure === CoverFailure.None
  ) {
    return { level: 'custom', version: playlist.coverUpdatedAt };
  }

  if (playlist.coverTrackId !== null && failure !== CoverFailure.Track) {
    return { level: 'track', version: playlist.coverTrackId };
  }

  return { level: 'sleeve', version: null };
}

export function nextCoverFailure(
  level: CoverLevel,
  previous: CoverFailure
): CoverFailure {
  if (level === 'custom') {
    return CoverFailure.Custom;
  }

  return level === 'track' ? CoverFailure.Track : previous;
}

/* Either image's cache key moving resets the chain, so a replacement or a new
 * first track starts again at the custom level. */
export function coverChainKey(playlist: CoverFields): string {
  return `${playlist.coverUpdatedAt ?? ''}:${playlist.coverTrackId ?? ''}`;
}

/* The player chain adds the playing track after the playlist's two images, so
 * the bar and the notification cannot show different sleeves. */
export enum PlayerCoverFailure {
  None = 'none',
  Custom = 'custom',
  Track = 'track',
  Playing = 'playing'
}

export type PlayerCoverLevel = CoverLevel | 'playing';

export interface PlayerCoverFields {
  readonly coverUpdatedAt: string | null;
  readonly coverTrackId: string | null;
  readonly playingTrackId: string;
  readonly playingTrackHasThumbnail: boolean;
}

export interface PlayerCoverSelection {
  readonly level: PlayerCoverLevel;
  /** The custom version to append. A track id carries none. */
  readonly version: string | null;
}

/* The custom image, then the cover track, then the playing track, then the
 * sleeve. A failure at one level falls to the next; the latest failure skips
 * every level above it. */
export function selectPlayerCover(
  fields: PlayerCoverFields,
  failure: PlayerCoverFailure
): PlayerCoverSelection {
  if (fields.coverUpdatedAt !== null && failure === PlayerCoverFailure.None) {
    return { level: 'custom', version: fields.coverUpdatedAt };
  }

  if (
    fields.coverTrackId !== null &&
    failure !== PlayerCoverFailure.Track &&
    failure !== PlayerCoverFailure.Playing
  ) {
    return { level: 'track', version: null };
  }

  if (
    fields.playingTrackHasThumbnail &&
    failure !== PlayerCoverFailure.Playing
  ) {
    return { level: 'playing', version: null };
  }

  return { level: 'sleeve', version: null };
}

export function nextPlayerCoverFailure(
  level: PlayerCoverLevel,
  previous: PlayerCoverFailure
): PlayerCoverFailure {
  switch (level) {
    case 'custom':
      return PlayerCoverFailure.Custom;
    case 'track':
      return PlayerCoverFailure.Track;
    case 'playing':
      return PlayerCoverFailure.Playing;
    case 'sleeve':
      return previous;
  }
}

/* A new track retries every image, as a new playlist image does. */
export function playerCoverKey(fields: PlayerCoverFields): string {
  return `${coverChainKey(fields)}:${fields.playingTrackId}:${
    fields.playingTrackHasThumbnail ? '1' : '0'
  }`;
}
