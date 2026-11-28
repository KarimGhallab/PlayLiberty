import { create } from 'zustand';

import {
  type PlaybackAction,
  type PlaybackState,
  createPlaybackState,
  playbackReducer
} from '@playliberty/player';

import type { PlayerPlaylist, PlayerTrack } from '../playerTrack';

/* The one playback module: the queue, the playhead, the seek mailbox and the
 * client-only notices share one snapshot. The audio element sits behind the
 * transport port in `usePlaybackAudio`. */

export interface PlaybackStore extends PlaybackState<PlayerTrack> {
  readonly playlistName: string | null;
  readonly playlistCoverUpdatedAt: string | null;
  readonly playlistCoverTrackId: string | null;
  readonly playbackFailureId: string | null;
  readonly backgroundNotice: boolean;
  start: (
    tracks: readonly PlayerTrack[],
    playlist: PlayerPlaylist | null,
    currentId: string,
    shuffle?: boolean
  ) => void;
  startBareTrack: (track: PlayerTrack) => void;
  applyRefetch: (playlistId: string, tracks: readonly PlayerTrack[]) => void;
  setShuffle: (shuffle: boolean) => void;
  play: (trackId: string) => void;
  setPlaying: (playing: boolean) => void;
  failPlayback: (trackId: string) => void;
  dismissPlaybackFailure: () => void;
  showBackgroundNotice: () => void;
  dismissBackgroundNotice: () => void;
  beginScrub: () => void;
  endScrub: () => void;
  setPosition: (seconds: number) => void;
  seekToFraction: (fraction: number) => void;
  seekBy: (seconds: number) => void;
  consumeSeek: () => number | null;
  settleSeek: () => void;
  skipNext: () => void;
  skipPrevious: () => void;
  advance: () => void;
  drop: (trackId: string) => void;
  clear: () => void;
}

function nextState(
  state: PlaybackStore,
  action: PlaybackAction<PlayerTrack>
): PlaybackStore {
  const core = playbackReducer(state, action);

  return core === state ? state : { ...state, ...core };
}

const noPlaylist = {
  playlistName: null,
  playlistCoverUpdatedAt: null,
  playlistCoverTrackId: null
} as const;

let scrubWasPlaying = false;

export const usePlayerStore = create<PlaybackStore>()((set, get) => ({
  ...createPlaybackState<PlayerTrack>(),
  ...noPlaylist,
  playbackFailureId: null,
  backgroundNotice: false,
  start: (tracks, playlist, currentId, shuffle = false) =>
    set(state => ({
      ...nextState(state, {
        type: 'start',
        tracks,
        currentId,
        queueKey: playlist?.id ?? null,
        shuffle
      }),
      playlistName: playlist?.name ?? null,
      playlistCoverUpdatedAt: playlist?.coverUpdatedAt ?? null,
      playlistCoverTrackId: playlist?.coverTrackId ?? null,
      playbackFailureId: null
    })),
  startBareTrack: track =>
    set(state => ({
      ...nextState(state, { type: 'startBareTrack', track }),
      ...noPlaylist,
      playbackFailureId: null
    })),
  applyRefetch: (playlistId, tracks) =>
    set(state =>
      nextState(state, {
        type: 'applyRefetch',
        queueKey: playlistId,
        tracks
      })
    ),
  setShuffle: shuffle =>
    set(state =>
      nextState(state, {
        type: 'setShuffle',
        shuffle
      })
    ),
  play: trackId =>
    set(state => {
      if (!state.queue.some(track => track.id === trackId)) {
        return state;
      }

      return {
        ...nextState(state, { type: 'play', trackId }),
        playbackFailureId: null
      };
    }),
  setPlaying: playing =>
    set(state => {
      if (state.currentId === null) {
        return state;
      }

      if (
        state.isPlaying === playing &&
        (playing === false || state.playbackFailureId === null)
      ) {
        return state;
      }

      return {
        ...nextState(state, { type: 'setPlaying', playing }),
        playbackFailureId: playing ? null : state.playbackFailureId
      };
    }),
  failPlayback: trackId =>
    set(state => {
      if (!state.queue.some(track => track.id === trackId)) {
        return state;
      }

      return {
        ...nextState(state, { type: 'setPlaying', playing: false }),
        playbackFailureId: trackId
      };
    }),
  dismissPlaybackFailure: () =>
    set(state =>
      state.playbackFailureId === null
        ? state
        : { ...state, playbackFailureId: null }
    ),
  showBackgroundNotice: () =>
    set(state =>
      state.backgroundNotice ? state : { ...state, backgroundNotice: true }
    ),
  dismissBackgroundNotice: () =>
    set(state =>
      state.backgroundNotice ? { ...state, backgroundNotice: false } : state
    ),
  beginScrub: () =>
    set(state => {
      scrubWasPlaying = state.isPlaying;

      return state.isPlaying
        ? nextState(state, { type: 'setPlaying', playing: false })
        : state;
    }),
  endScrub: () => {
    const resume = scrubWasPlaying;

    scrubWasPlaying = false;

    if (resume) {
      set(state => nextState(state, { type: 'setPlaying', playing: true }));
    }
  },
  setPosition: seconds =>
    set(state => nextState(state, { type: 'setPosition', seconds })),
  seekToFraction: fraction =>
    set(state => nextState(state, { type: 'seekFraction', fraction })),
  seekBy: seconds =>
    set(state => nextState(state, { type: 'seekBy', seconds })),
  consumeSeek: () => {
    const target = get().seekTo;

    if (target !== null) {
      set(state => nextState(state, { type: 'consumeSeek' }));
    }

    return target;
  },
  settleSeek: () => set(state => nextState(state, { type: 'settleSeek' })),
  skipNext: () => set(state => nextState(state, { type: 'next' })),
  skipPrevious: () => set(state => nextState(state, { type: 'previous' })),
  advance: () =>
    set(state => nextState(state, { type: 'advance', clearAtEnd: true })),
  drop: trackId => set(state => nextState(state, { type: 'drop', trackId })),
  clear: () => {
    scrubWasPlaying = false;

    set(state => ({
      ...state,
      ...createPlaybackState<PlayerTrack>(),
      ...noPlaylist,
      playbackFailureId: null,
      backgroundNotice: false
    }));
  }
}));

export { currentIndex, currentTrack, hasNext } from '@playliberty/player';
