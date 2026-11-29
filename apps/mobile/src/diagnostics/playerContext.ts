import type { ClientReportPlayer } from '@playliberty/contracts';

import { currentTrack, usePlayerStore } from '../player/playback/playback';

/* The player's state without its content: the current track id, position,
 * duration, playing flag and queue length, never a title or playlist name. */
export function readPlayerContext(): ClientReportPlayer | null {
  const state = usePlayerStore.getState();
  const current = currentTrack(state);

  if (current === undefined) {
    return null;
  }

  return {
    trackId: current.id,
    positionSeconds: state.positionSeconds,
    durationSeconds: current.durationSeconds,
    playing: state.isPlaying,
    queueLength: state.queue.length
  };
}
