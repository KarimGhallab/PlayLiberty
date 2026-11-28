import type { ClientReportPlayer } from '@playliberty/contracts';

import { usePlayerStore } from '../player/playerStore/playerStore';

/* The player's state without its content: the current track id, position,
 * duration, playing flag and queue length, never a title or playlist name. */
export function readPlayerContext(): ClientReportPlayer | null {
  const state = usePlayerStore.getState();

  if (state.currentId === null) {
    return null;
  }

  return {
    trackId: state.currentId,
    positionSeconds: state.positionSeconds,
    durationSeconds: state.tracks[state.currentId]?.durationSeconds ?? null,
    playing: state.isPlaying,
    queueLength: state.queue.length
  };
}
