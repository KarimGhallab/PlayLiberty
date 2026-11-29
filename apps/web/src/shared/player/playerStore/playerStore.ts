import { create } from 'zustand';

import {
  type PlaybackAction,
  createPlaybackState,
  playbackReducer,
  restorePlayback
} from '@playliberty/player';

import type {
  BareTrack,
  PersistedPlayerState,
  PlayerState,
  PlayerTrack
} from '../types';
import { SeekDirection } from '../types';

function clampVolume(volume: number): number {
  if (Number.isNaN(volume)) {
    return 1;
  }

  return Math.min(1, Math.max(0, volume));
}

/* The core owns every queue and playhead transition. This wrapper keeps the
 * web-only fields around it. */
function nextState(
  state: PlayerState,
  action: PlaybackAction<PlayerTrack>
): PlayerState {
  const core = playbackReducer(state, action);

  return core === state ? state : { ...state, ...core };
}

function signedStep(direction: SeekDirection, seconds: number): number {
  return direction === SeekDirection.Forward ? seconds : -seconds;
}

/* The keyboard's step and the Media Session's larger one: the caller names the
 * direction, the store owns the distance. */
const KEYBOARD_SEEK_SECONDS = 5;
const MEDIA_SESSION_SEEK_SECONDS = 10;

export const usePlayerStore = create<PlayerState>()((set, get) => ({
  ...createPlaybackState<PlayerTrack>(),
  volume: 1,
  muted: false,
  hydrate: (persisted: PersistedPlayerState) =>
    set(state => ({
      ...state,
      ...restorePlayback<PlayerTrack>({
        sourceQueue: persisted.sourceQueue,
        orderIds: persisted.orderIds,
        currentId: persisted.currentId,
        positionSeconds: persisted.positionSeconds,
        shuffle: persisted.shuffle,
        queueKey: persisted.sourceQueue[0]?.playlistId ?? null
      }),
      volume: clampVolume(persisted.volume)
    })),
  startQueue: (
    playlistId: string,
    tracks: readonly PlayerTrack[],
    startTrackId: string,
    shuffle = false
  ) =>
    set(state =>
      nextState(state, {
        type: 'start',
        tracks: tracks.filter(track => track.playlistId === playlistId),
        currentId: startTrackId,
        queueKey: playlistId,
        shuffle
      })
    ),
  startBareTrack: (track: BareTrack) =>
    set(state =>
      nextState(state, {
        type: 'startBareTrack',
        track: { ...track, playlistId: null, playlistName: null }
      })
    ),
  applyRefetch: (playlistId: string, tracks: readonly PlayerTrack[]) =>
    set(state =>
      nextState(state, {
        type: 'applyRefetch',
        queueKey: playlistId,
        tracks
      })
    ),
  play: id => set(state => nextState(state, { type: 'play', trackId: id })),
  remove: id => set(state => nextState(state, { type: 'remove', trackId: id })),
  dropAndAdvance: id =>
    set(state => nextState(state, { type: 'drop', trackId: id })),
  skipNext: () => set(state => nextState(state, { type: 'next' })),
  skipPrevious: () => set(state => nextState(state, { type: 'previous' })),
  advance: () => set(state => nextState(state, { type: 'advance' })),
  seekBy: direction =>
    set(state =>
      nextState(state, {
        type: 'seekBy',
        seconds: signedStep(direction, KEYBOARD_SEEK_SECONDS)
      })
    ),
  seekByPage: direction =>
    set(state =>
      nextState(state, {
        type: 'seekBy',
        seconds: signedStep(direction, MEDIA_SESSION_SEEK_SECONDS)
      })
    ),
  seekToFraction: fraction =>
    set(state => nextState(state, { type: 'seekFraction', fraction })),
  seekToStart: () => set(state => nextState(state, { type: 'seekToStart' })),
  seekToEnd: () => set(state => nextState(state, { type: 'seekToEnd' })),
  setShuffle: shuffle =>
    set(state => {
      const next = nextState(state, { type: 'setShuffle', shuffle });

      return shuffle && next.currentId !== null
        ? { ...next, isPlaying: true }
        : next;
    }),
  consumeSeek: () => {
    const target = get().seekTo;

    if (target !== null) {
      set(state => nextState(state, { type: 'consumeSeek' }));
    }

    return target;
  },
  settleSeek: () => set(state => nextState(state, { type: 'settleSeek' })),
  setPosition: seconds =>
    set(state => nextState(state, { type: 'setPosition', seconds })),
  setPlaying: playing =>
    set(state => nextState(state, { type: 'setPlaying', playing })),
  setVolume: volume => set({ volume: clampVolume(volume) }),
  setMuted: muted => set({ muted }),
  clear: () =>
    set(state => ({
      ...state,
      ...createPlaybackState<PlayerTrack>(),
      muted: false
    }))
}));
