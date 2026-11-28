import type { QueryClient } from '@tanstack/react-query';

import { LiveEventType } from '@playliberty/contracts';
import type { LiveEvent } from '@playliberty/contracts';

import { cacheEffects } from '../cacheEffects/cacheEffects.js';

/*
 * What a live event invalidates. An event is a hint, never data: TanStack Query
 * owns server state, the keys live in `cacheEffects`, and `ready` closes a gap.
 */
export function invalidateForLiveEvent(
  queryClient: QueryClient,
  event: LiveEvent
): void {
  if (event.type === LiveEventType.Ready) {
    cacheEffects.everythingChanged(queryClient);
    return;
  }

  if (event.type === LiveEventType.PlaylistChanged) {
    cacheEffects.playlistChanged(queryClient, event.playlistId);
    return;
  }

  if (event.type === LiveEventType.PlaylistRemoved) {
    cacheEffects.playlistRemoved(queryClient, event.playlistId);
    return;
  }

  if (event.type === LiveEventType.TrackChanged) {
    cacheEffects.trackChanged(queryClient, event.playlistIds);
  }
}
