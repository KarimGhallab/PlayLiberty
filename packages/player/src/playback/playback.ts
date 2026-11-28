import {
  mergeById,
  previousMove,
  randomItem,
  shuffleWithLeader
} from '../queue/queue.js';
import { seekFractionPatch, seekPatch } from '../seek/seek.js';
import type { SeekPatch } from '../seek/seek.js';

/* The queue and the playhead both clients share. The transport is not here: a
 * client applies `seekTo`, reports status through `setPosition`, and settles
 * the seek, so a stale tick cannot replace the chosen target. */

export interface PlaybackTrack {
  readonly id: string;
  readonly durationSeconds: number | null;
}

export interface PlaybackState<Track extends PlaybackTrack> {
  readonly queue: readonly Track[];
  readonly sourceQueue: readonly Track[];
  readonly currentId: string | null;
  readonly positionSeconds: number;
  readonly isPlaying: boolean;
  readonly shuffle: boolean;
  readonly queueKey: string | null;
  readonly seekTo: number | null;
  readonly seekPending: boolean;
}

export type PlaybackAction<Track extends PlaybackTrack> =
  | {
      readonly type: 'start';
      readonly tracks: readonly Track[];
      readonly currentId: string;
      readonly queueKey: string | null;
      readonly shuffle?: boolean;
    }
  | { readonly type: 'startBareTrack'; readonly track: Track }
  | {
      readonly type: 'applyRefetch';
      readonly queueKey: string;
      readonly tracks: readonly Track[];
    }
  | { readonly type: 'setShuffle'; readonly shuffle: boolean }
  | { readonly type: 'play'; readonly trackId: string }
  | { readonly type: 'setPlaying'; readonly playing: boolean }
  | { readonly type: 'setPosition'; readonly seconds: number }
  | { readonly type: 'seekFraction'; readonly fraction: number }
  | { readonly type: 'seekBy'; readonly seconds: number }
  | { readonly type: 'seekToStart' }
  | { readonly type: 'seekToEnd' }
  | { readonly type: 'consumeSeek' }
  | { readonly type: 'settleSeek' }
  | { readonly type: 'next' }
  | { readonly type: 'previous' }
  | { readonly type: 'advance'; readonly clearAtEnd?: boolean }
  | { readonly type: 'remove'; readonly trackId: string }
  | { readonly type: 'drop'; readonly trackId: string }
  | { readonly type: 'clear' };

export interface RestoredPlayback<Track extends PlaybackTrack> {
  readonly sourceQueue: readonly Track[];
  readonly orderIds: readonly string[];
  readonly currentId: string | null;
  readonly positionSeconds: number;
  readonly shuffle: boolean;
  readonly queueKey: string | null;
}

export const SEEK_EPSILON_SECONDS = 0.5;

export function createPlaybackState<
  Track extends PlaybackTrack
>(): PlaybackState<Track> {
  return {
    queue: [],
    sourceQueue: [],
    currentId: null,
    positionSeconds: 0,
    isPlaying: false,
    shuffle: false,
    queueKey: null,
    seekTo: null,
    seekPending: false
  };
}

export function currentTrack<Track extends PlaybackTrack>(
  state: PlaybackState<Track>
): Track | undefined {
  if (state.currentId === null) {
    return undefined;
  }

  return state.queue.find(track => track.id === state.currentId);
}

export function currentIndex<Track extends PlaybackTrack>(
  state: PlaybackState<Track>
): number {
  return state.currentId === null
    ? -1
    : state.queue.findIndex(track => track.id === state.currentId);
}

export function nextIndex<Track extends PlaybackTrack>(
  state: PlaybackState<Track>
): number {
  const index = currentIndex(state);

  return index >= 0 && index < state.queue.length - 1 ? index + 1 : -1;
}

export function hasNext<Track extends PlaybackTrack>(
  state: PlaybackState<Track>
): boolean {
  return nextIndex(state) >= 0;
}

/* A target the element already stands on is not worth a write. */
export function shouldApplySeek(currentTime: number, target: number): boolean {
  return Math.abs(currentTime - target) > SEEK_EPSILON_SECONDS;
}

function stopped<Track extends PlaybackTrack>(
  state: PlaybackState<Track>,
  patch: Pick<PlaybackState<Track>, 'queue' | 'sourceQueue'> & {
    readonly currentId: null;
  }
): PlaybackState<Track> {
  return {
    ...state,
    ...patch,
    positionSeconds: 0,
    isPlaying: false,
    seekTo: null,
    seekPending: false
  };
}

function movedTo<Track extends PlaybackTrack>(
  state: PlaybackState<Track>,
  trackId: string
): PlaybackState<Track> {
  return {
    ...state,
    currentId: trackId,
    positionSeconds: 0,
    isPlaying: true,
    seekTo: null,
    seekPending: false
  };
}

function seekedTo<Track extends PlaybackTrack>(
  state: PlaybackState<Track>,
  patch: SeekPatch | null
): PlaybackState<Track> {
  if (patch === null) {
    return state;
  }

  return {
    ...state,
    positionSeconds: patch.positionSeconds,
    seekTo: patch.seekTo,
    seekPending: true
  };
}

function restoredQueue<Track extends PlaybackTrack>(
  sourceQueue: readonly Track[],
  orderIds: readonly string[]
): Track[] | null {
  if (orderIds.length !== sourceQueue.length) {
    return null;
  }

  const byId = new Map(sourceQueue.map(track => [track.id, track] as const));
  const queue: Track[] = [];

  for (const id of orderIds) {
    const track = byId.get(id);

    if (track === undefined) {
      return null;
    }

    byId.delete(id);
    queue.push(track);
  }

  return queue;
}

function restoredPosition<Track extends PlaybackTrack>(
  track: Track | undefined,
  positionSeconds: number
): number {
  if (track === undefined || track.durationSeconds === null) {
    return 0;
  }

  if (
    !Number.isFinite(positionSeconds) ||
    positionSeconds <= 0 ||
    positionSeconds >= track.durationSeconds
  ) {
    return 0;
  }

  return positionSeconds;
}

export function restorePlayback<Track extends PlaybackTrack>(
  restored: RestoredPlayback<Track>
): PlaybackState<Track> {
  const shuffled = restored.shuffle
    ? restoredQueue(restored.sourceQueue, restored.orderIds)
    : null;
  const queue = shuffled ?? [...restored.sourceQueue];
  const current =
    restored.currentId === null
      ? undefined
      : queue.find(track => track.id === restored.currentId);

  return {
    queue,
    sourceQueue: [...restored.sourceQueue],
    currentId: current?.id ?? null,
    positionSeconds: restoredPosition(current, restored.positionSeconds),
    isPlaying: false,
    shuffle: shuffled !== null,
    queueKey: restored.queueKey,
    seekTo: null,
    seekPending: false
  };
}

export function playbackReducer<Track extends PlaybackTrack>(
  state: PlaybackState<Track>,
  action: PlaybackAction<Track>
): PlaybackState<Track> {
  switch (action.type) {
    case 'start': {
      const sourceQueue = [...action.tracks];
      const current = sourceQueue.find(track => track.id === action.currentId);

      if (current === undefined) {
        return {
          ...createPlaybackState<Track>(),
          queueKey: action.queueKey
        };
      }

      return {
        ...createPlaybackState<Track>(),
        queue: action.shuffle
          ? shuffleWithLeader(sourceQueue, current.id, track => track.id)
          : sourceQueue,
        sourceQueue,
        currentId: current.id,
        isPlaying: true,
        shuffle: action.shuffle === true,
        queueKey: action.queueKey
      };
    }
    case 'startBareTrack':
      return {
        ...createPlaybackState<Track>(),
        queue: [action.track],
        sourceQueue: [action.track],
        currentId: action.track.id,
        isPlaying: true
      };
    case 'applyRefetch': {
      if (state.queueKey !== action.queueKey) {
        return state;
      }

      const sourceQueue = [...action.tracks];
      const queue = state.shuffle
        ? mergeById(state.queue, sourceQueue, track => track.id)
        : sourceQueue;
      const currentStillThere =
        state.currentId !== null &&
        queue.some(track => track.id === state.currentId);

      if (!currentStillThere) {
        return stopped(state, { queue, sourceQueue, currentId: null });
      }

      return { ...state, queue, sourceQueue };
    }
    case 'setShuffle': {
      if (state.shuffle === action.shuffle) {
        return state;
      }

      if (!action.shuffle) {
        return { ...state, shuffle: false, queue: [...state.sourceQueue] };
      }

      const leader = randomItem(state.queue);

      if (leader === undefined) {
        return { ...state, shuffle: true };
      }

      return {
        ...state,
        shuffle: true,
        queue: shuffleWithLeader(state.queue, leader.id, track => track.id),
        currentId: leader.id,
        positionSeconds: 0,
        seekTo: null,
        seekPending: false
      };
    }
    case 'play': {
      if (!state.queue.some(track => track.id === action.trackId)) {
        return state;
      }

      if (state.currentId === action.trackId) {
        return state.isPlaying ? state : { ...state, isPlaying: true };
      }

      return movedTo(state, action.trackId);
    }
    case 'setPlaying':
      if (state.currentId === null || state.isPlaying === action.playing) {
        return state;
      }

      return { ...state, isPlaying: action.playing };
    case 'setPosition': {
      if (state.seekPending || !Number.isFinite(action.seconds)) {
        return state;
      }

      const duration = currentTrack(state)?.durationSeconds ?? null;
      const position =
        duration === null || duration <= 0
          ? Math.max(0, action.seconds)
          : Math.min(duration, Math.max(0, action.seconds));

      return position === state.positionSeconds
        ? state
        : { ...state, positionSeconds: position };
    }
    case 'seekFraction':
      return seekedTo(
        state,
        seekFractionPatch(
          currentTrack(state)?.durationSeconds ?? null,
          action.fraction
        )
      );
    case 'seekBy':
      return seekedTo(
        state,
        seekPatch(
          currentTrack(state)?.durationSeconds ?? null,
          state.positionSeconds + action.seconds
        )
      );
    case 'seekToStart':
      return seekedTo(
        state,
        seekPatch(currentTrack(state)?.durationSeconds ?? null, 0)
      );
    case 'seekToEnd': {
      const duration = currentTrack(state)?.durationSeconds ?? null;

      return duration === null
        ? state
        : seekedTo(state, seekPatch(duration, duration));
    }
    case 'consumeSeek':
      return state.seekTo === null ? state : { ...state, seekTo: null };
    case 'settleSeek':
      return state.seekPending
        ? { ...state, seekTo: null, seekPending: false }
        : state;
    case 'next': {
      const next = nextIndex(state);

      return next < 0 ? state : movedTo(state, state.queue[next].id);
    }
    case 'previous': {
      const index = currentIndex(state);
      const move = previousMove(index, state.positionSeconds);

      if (move === null) {
        return state;
      }

      if (move === 'previous') {
        const previous = state.queue[index - 1];

        return previous === undefined ? state : movedTo(state, previous.id);
      }

      const restarted = seekedTo(
        state,
        seekPatch(currentTrack(state)?.durationSeconds ?? null, 0)
      );

      return restarted === state ? state : { ...restarted, isPlaying: true };
    }
    case 'advance': {
      const next = nextIndex(state);

      if (next >= 0) {
        return movedTo(state, state.queue[next].id);
      }

      if (action.clearAtEnd === true) {
        return stopped(state, {
          queue: state.queue,
          sourceQueue: state.sourceQueue,
          currentId: null
        });
      }

      return {
        ...state,
        positionSeconds: 0,
        isPlaying: false,
        seekTo: null,
        seekPending: false
      };
    }
    case 'remove': {
      const index = state.queue.findIndex(track => track.id === action.trackId);

      if (index < 0) {
        return state;
      }

      const queue = state.queue.filter(track => track.id !== action.trackId);
      const sourceQueue = state.sourceQueue.filter(
        track => track.id !== action.trackId
      );

      if (state.currentId !== action.trackId) {
        return { ...state, queue, sourceQueue };
      }

      return stopped(state, { queue, sourceQueue, currentId: null });
    }
    case 'drop': {
      const index = state.queue.findIndex(track => track.id === action.trackId);

      if (index < 0) {
        return state;
      }

      const queue = state.queue.filter(track => track.id !== action.trackId);
      const sourceQueue = state.sourceQueue.filter(
        track => track.id !== action.trackId
      );

      if (state.currentId !== action.trackId) {
        return { ...state, queue, sourceQueue };
      }

      const next = queue[index];

      if (next === undefined) {
        return stopped(state, { queue, sourceQueue, currentId: null });
      }

      return {
        ...movedTo(state, next.id),
        queue,
        sourceQueue,
        isPlaying: state.isPlaying
      };
    }
    case 'clear':
      return createPlaybackState<Track>();
  }
}
