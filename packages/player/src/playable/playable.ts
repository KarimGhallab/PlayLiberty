import type { Track } from '@playliberty/contracts';
import { TrackFileStatus } from '@playliberty/contracts';

/* The one playable rule, for a row's track and an aggregate's counts alike, so a
 * control cannot offer a play the queue build would refuse. */

export function isPlayable(track: Pick<Track, 'fileStatus'>): boolean {
  return track.fileStatus === TrackFileStatus.Stored;
}

export function hasPlayableTrack(playlist: {
  readonly counts: Readonly<Record<TrackFileStatus, number>>;
}): boolean {
  return playlist.counts[TrackFileStatus.Stored] > 0;
}
