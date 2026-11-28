import { describe, expect, it, vi } from 'vitest';

import {
  createPlaybackState,
  playbackReducer as reduce,
  restorePlayback,
  shouldApplySeek
} from './playback.js';
import type { PlaybackState } from './playback.js';

interface Track {
  readonly id: string;
  readonly durationSeconds: number | null;
}

function track(id: string, durationSeconds: number | null = 100): Track {
  return { id, durationSeconds };
}

function start(
  ids: readonly string[],
  currentId: string,
  options: { shuffle?: boolean; queueKey?: string | null } = {}
): PlaybackState<Track> {
  return reduce(createPlaybackState<Track>(), {
    type: 'start',
    tracks: ids.map(id => track(id)),
    currentId,
    queueKey: options.queueKey ?? 'playlist-1',
    shuffle: options.shuffle
  });
}

describe('the playback start', () => {
  it('starts on the chosen track with the playlist order', () => {
    const state = start(['a', 'b', 'c'], 'b');

    expect(state.queue.map(item => item.id)).toEqual(['a', 'b', 'c']);
    expect(state.sourceQueue).toEqual(state.queue);
    expect(state.currentId).toBe('b');
    expect(state.isPlaying).toBe(true);
    expect(state.positionSeconds).toBe(0);
    expect(state.queueKey).toBe('playlist-1');
  });

  it('draws a shuffled order with the chosen track first', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const state = start(['a', 'b', 'c'], 'c', { shuffle: true });

    expect(state.queue[0]?.id).toBe('c');
    expect([...state.queue.map(item => item.id)].sort()).toEqual([
      'a',
      'b',
      'c'
    ]);
    expect(state.shuffle).toBe(true);
  });

  it('starts empty when the chosen track is not in the list', () => {
    const state = start(['a', 'b'], 'gone');

    expect(state.queue).toEqual([]);
    expect(state.currentId).toBeNull();
    expect(state.isPlaying).toBe(false);
  });

  it('keeps a bare track without a playlist key', () => {
    const state = reduce(createPlaybackState<Track>(), {
      type: 'startBareTrack',
      track: track('a')
    });

    expect(state.queue).toEqual([track('a')]);
    expect(state.queueKey).toBeNull();
    expect(state.currentId).toBe('a');
  });
});

describe('the playhead', () => {
  it('resumes the current track and restarts another one', () => {
    const paused = reduce(start(['a', 'b'], 'a'), {
      type: 'setPlaying',
      playing: false
    });
    const resumed = reduce(paused, { type: 'play', trackId: 'a' });

    expect(resumed.isPlaying).toBe(true);
    expect(resumed.positionSeconds).toBe(0);

    const positioned = reduce(resumed, {
      type: 'setPosition',
      seconds: 40
    });
    const moved = reduce(positioned, { type: 'play', trackId: 'b' });

    expect(moved.currentId).toBe('b');
    expect(moved.positionSeconds).toBe(0);
    expect(moved.isPlaying).toBe(true);
  });

  it('bounds a position to the current duration and allows an unknown duration', () => {
    const bounded = reduce(start(['a'], 'a'), {
      type: 'setPosition',
      seconds: 500
    });
    expect(bounded.positionSeconds).toBe(100);

    const bare = reduce(createPlaybackState<Track>(), {
      type: 'startBareTrack',
      track: track('b', null)
    });
    const unbounded = reduce(bare, { type: 'setPosition', seconds: 500 });

    expect(unbounded.positionSeconds).toBe(500);
  });

  it('ignores a non-finite position', () => {
    const state = start(['a'], 'a');
    const next = reduce(state, {
      type: 'setPosition',
      seconds: Number.NaN
    });

    expect(next).toBe(state);
  });
});

describe('the seek request', () => {
  it('moves to the fraction and holds the target while the seek settles', () => {
    const seeking = reduce(start(['a'], 'a'), {
      type: 'seekFraction',
      fraction: 0.5
    });

    expect(seeking.positionSeconds).toBe(50);
    expect(seeking.seekTo).toBe(50);
    expect(seeking.seekPending).toBe(true);

    const stale = reduce(seeking, { type: 'setPosition', seconds: 10 });
    expect(stale.positionSeconds).toBe(50);

    const settled = reduce(stale, { type: 'settleSeek' });
    const next = reduce(settled, { type: 'setPosition', seconds: 51 });

    expect(next.positionSeconds).toBe(51);
  });

  it('steps by seconds and clamps at both ends', () => {
    expect(
      reduce(start(['a'], 'a'), { type: 'seekBy', seconds: 500 })
        .positionSeconds
    ).toBe(100);
    expect(
      reduce(start(['a'], 'a'), { type: 'seekBy', seconds: -500 })
        .positionSeconds
    ).toBe(0);
  });

  it('refuses a seek when the duration is unknown', () => {
    const bare = reduce(createPlaybackState<Track>(), {
      type: 'startBareTrack',
      track: track('a', null)
    });

    expect(reduce(bare, { type: 'seekFraction', fraction: 0.5 })).toBe(bare);
  });

  it('consumes the request without settling it', () => {
    const seeking = reduce(start(['a'], 'a'), {
      type: 'seekFraction',
      fraction: 0.5
    });
    const consumed = reduce(seeking, { type: 'consumeSeek' });

    expect(consumed.seekTo).toBeNull();
    expect(consumed.seekPending).toBe(true);
    expect(consumed.positionSeconds).toBe(50);
  });

  it('applies the seek tolerance to an element already at the target', () => {
    expect(shouldApplySeek(10, 10.4)).toBe(false);
    expect(shouldApplySeek(10, 10.6)).toBe(true);
  });
});

describe('the queue moves', () => {
  it('steps forward and stops at the end', () => {
    const next = reduce(start(['a', 'b'], 'a'), { type: 'next' });
    expect(next.currentId).toBe('b');

    const end = reduce(next, { type: 'next' });
    expect(end.currentId).toBe('b');
    expect(end.isPlaying).toBe(true);
  });

  it('advances at the end and keeps the last track by default', () => {
    const end = reduce(start(['a', 'b'], 'b'), { type: 'advance' });

    expect(end.currentId).toBe('b');
    expect(end.isPlaying).toBe(false);
    expect(end.positionSeconds).toBe(0);
  });

  it('advances at the end and clears the last track when asked', () => {
    const end = reduce(start(['a', 'b'], 'b'), {
      type: 'advance',
      clearAtEnd: true
    });

    expect(end.currentId).toBeNull();
    expect(end.isPlaying).toBe(false);
  });

  it('steps back inside the grace window and restarts after it', () => {
    const state = start(['a', 'b', 'c'], 'b');
    const back = reduce(state, { type: 'previous' });
    expect(back.currentId).toBe('a');

    const late = reduce(reduce(state, { type: 'setPosition', seconds: 30 }), {
      type: 'previous'
    });
    expect(late.currentId).toBe('b');
    expect(late.positionSeconds).toBe(0);
    expect(late.seekTo).toBe(0);

    const first = reduce(start(['a', 'b'], 'a'), { type: 'previous' });
    expect(first.currentId).toBe('a');
    expect(first.seekTo).toBe(0);
  });

  it('drops the current track and continues on its place', () => {
    const dropped = reduce(start(['a', 'b', 'c'], 'b'), {
      type: 'drop',
      trackId: 'b'
    });

    expect(dropped.queue.map(item => item.id)).toEqual(['a', 'c']);
    expect(dropped.currentId).toBe('c');
    expect(dropped.isPlaying).toBe(true);
  });

  it('stops when the dropped track was the last one', () => {
    const dropped = reduce(start(['a', 'b'], 'b'), {
      type: 'drop',
      trackId: 'b'
    });

    expect(dropped.queue.map(item => item.id)).toEqual(['a']);
    expect(dropped.currentId).toBeNull();
    expect(dropped.isPlaying).toBe(false);
  });

  it('removes the current track without advancing', () => {
    const removed = reduce(start(['a', 'b'], 'a'), {
      type: 'remove',
      trackId: 'a'
    });

    expect(removed.queue.map(item => item.id)).toEqual(['b']);
    expect(removed.currentId).toBeNull();
    expect(removed.isPlaying).toBe(false);
  });

  it('removes another track and keeps the playhead', () => {
    const removed = reduce(start(['a', 'b'], 'a'), {
      type: 'remove',
      trackId: 'b'
    });

    expect(removed.queue.map(item => item.id)).toEqual(['a']);
    expect(removed.currentId).toBe('a');
  });
});

describe('the refetch', () => {
  it('adopts the read order when the queue is not shuffled', () => {
    const state = reduce(start(['a', 'b', 'c'], 'b'), {
      type: 'setPosition',
      seconds: 8
    });
    const next = reduce(state, {
      type: 'applyRefetch',
      queueKey: 'playlist-1',
      tracks: [track('c'), track('a'), track('b')]
    });

    expect(next.queue.map(item => item.id)).toEqual(['c', 'a', 'b']);
    expect(next.sourceQueue.map(item => item.id)).toEqual(['c', 'a', 'b']);
    expect(next.currentId).toBe('b');
    expect(next.positionSeconds).toBe(8);
  });

  it('keeps a shuffled order and appends a new track', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = start(['a', 'b', 'c'], 'b', { shuffle: true });
    const next = reduce(state, {
      type: 'applyRefetch',
      queueKey: 'playlist-1',
      tracks: [track('b'), track('d'), track('a')]
    });

    expect(next.queue.map(item => item.id)).toEqual(['b', 'a', 'd']);
    expect(next.sourceQueue.map(item => item.id)).toEqual(['b', 'd', 'a']);
    expect(next.currentId).toBe('b');
  });

  it('ignores another queue read', () => {
    const state = start(['a', 'b'], 'a');
    const next = reduce(state, {
      type: 'applyRefetch',
      queueKey: 'playlist-2',
      tracks: [track('c')]
    });

    expect(next).toBe(state);
  });

  it('stops when the current track leaves the playlist', () => {
    const state = reduce(start(['a', 'b'], 'a'), {
      type: 'setPosition',
      seconds: 10
    });
    const next = reduce(state, {
      type: 'applyRefetch',
      queueKey: 'playlist-1',
      tracks: [track('b')]
    });

    expect(next.queue.map(item => item.id)).toEqual(['b']);
    expect(next.currentId).toBeNull();
    expect(next.positionSeconds).toBe(0);
    expect(next.isPlaying).toBe(false);
  });
});

describe('the shuffle flag', () => {
  it('draws a new leader and resets the position when turned on', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = reduce(
      reduce(start(['a', 'b', 'c'], 'c'), {
        type: 'setPosition',
        seconds: 20
      }),
      { type: 'setShuffle', shuffle: true }
    );

    expect(state.shuffle).toBe(true);
    expect(state.currentId).toBe('a');
    expect(state.positionSeconds).toBe(0);
    expect(state.isPlaying).toBe(true);
  });

  it('restores the playlist order and keeps the playhead when turned off', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = reduce(start(['a', 'b', 'c'], 'b', { shuffle: true }), {
      type: 'setShuffle',
      shuffle: false
    });

    expect(state.shuffle).toBe(false);
    expect(state.queue.map(item => item.id)).toEqual(['a', 'b', 'c']);
    expect(state.currentId).toBe('b');
  });
});

describe('the restore', () => {
  it('restores a valid shuffled order', () => {
    const state = restorePlayback<Track>({
      sourceQueue: [track('a'), track('b')],
      orderIds: ['b', 'a'],
      currentId: 'a',
      positionSeconds: 40,
      shuffle: true,
      queueKey: 'playlist-1'
    });

    expect(state.queue.map(item => item.id)).toEqual(['b', 'a']);
    expect(state.currentId).toBe('a');
    expect(state.positionSeconds).toBe(40);
    expect(state.shuffle).toBe(true);
  });

  it('falls back to the source order when the saved order does not match', () => {
    const state = restorePlayback<Track>({
      sourceQueue: [track('a'), track('b')],
      orderIds: ['b'],
      currentId: 'a',
      positionSeconds: 40,
      shuffle: true,
      queueKey: 'playlist-1'
    });

    expect(state.queue.map(item => item.id)).toEqual(['a', 'b']);
    expect(state.shuffle).toBe(false);
  });

  it('starts at zero when the saved position does not fit', () => {
    const state = restorePlayback<Track>({
      sourceQueue: [track('a')],
      orderIds: [],
      currentId: 'a',
      positionSeconds: 100,
      shuffle: false,
      queueKey: 'playlist-1'
    });

    expect(state.positionSeconds).toBe(0);
  });
});

describe('the clear', () => {
  it('empties the queue and the playhead', () => {
    const state = reduce(start(['a', 'b'], 'a'), { type: 'clear' });

    expect(state.queue).toEqual([]);
    expect(state.sourceQueue).toEqual([]);
    expect(state.currentId).toBeNull();
    expect(state.isPlaying).toBe(false);
    expect(state.queueKey).toBeNull();
  });
});
