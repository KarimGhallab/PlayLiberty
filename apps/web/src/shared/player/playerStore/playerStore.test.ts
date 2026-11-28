import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  SeekDirection,
  currentIndex,
  currentTrack,
  hasNext,
  nextIndex,
  queuePlaylistId
} from '../types';
import type { PlayerTrack } from '../types';
import { usePlayerStore } from './playerStore';

const PLAYLIST = 'playlist-1';
const OTHER = 'playlist-2';

function track(id: string, playlistId = PLAYLIST): PlayerTrack {
  return {
    id,
    title: id,
    playlistId,
    playlistName: 'The Queue Playlist',
    durationSeconds: 180,
    thumbnailPath: null
  };
}

const first = track('track-1');
const second = track('track-2');
const third = track('track-3');
const elsewhere = track('track-9', OTHER);

beforeEach(() => {
  usePlayerStore.getState().clear();
});

describe('startQueue', () => {
  it('builds the queue from the playlist in order, starting at the pressed track', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first, second], second.id);

    const state = usePlayerStore.getState();

    expect(state.queue).toEqual([first, second]);
    expect(state.currentId).toBe(second.id);
    expect(state.queueKey).toBe(PLAYLIST);
    expect(state.isPlaying).toBe(true);
  });

  it('ignores tracks that belong to another playlist', () => {
    usePlayerStore
      .getState()
      .startQueue(PLAYLIST, [first, elsewhere], first.id);

    expect(usePlayerStore.getState().queue).toEqual([first]);
  });

  it('starts with nothing when the pressed track is not in the list', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first], second.id);

    expect(usePlayerStore.getState().queue).toEqual([]);
    expect(usePlayerStore.getState().currentId).toBeNull();
  });
});

describe('startBareTrack', () => {
  it('starts one track on its own with no playlist context', () => {
    usePlayerStore.getState().startBareTrack(first);

    const state = usePlayerStore.getState();

    expect(state.queue).toEqual([
      { ...first, playlistId: null, playlistName: null }
    ]);
    expect(state.queueKey).toBeNull();
    expect(state.currentId).toBe(first.id);
  });
});

describe('applyRefetch', () => {
  it('is not this queue when the refetch is another playlist', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first, second], first.id);

    usePlayerStore.getState().applyRefetch(OTHER, [elsewhere]);

    expect(usePlayerStore.getState().queue).toEqual([first, second]);
    expect(usePlayerStore.getState().queueKey).toBe(PLAYLIST);
  });
});

describe('hydrate', () => {
  it('restores the queue and offset without autoplay', () => {
    usePlayerStore.getState().hydrate({
      sourceQueue: [first],
      orderIds: [],
      shuffle: false,
      currentId: first.id,
      positionSeconds: 12,
      volume: 0.5
    });

    expect(usePlayerStore.getState().queue).toEqual([first]);
    expect(usePlayerStore.getState().currentId).toBe(first.id);
    expect(usePlayerStore.getState().positionSeconds).toBe(12);
    expect(usePlayerStore.getState().volume).toBe(0.5);
    expect(usePlayerStore.getState().isPlaying).toBe(false);
  });

  it('resumes the shuffled order the payload was written with', () => {
    usePlayerStore.getState().hydrate({
      sourceQueue: [first, second, third],
      orderIds: [third.id, first.id, second.id],
      shuffle: true,
      currentId: first.id,
      positionSeconds: 12,
      volume: 1
    });

    expect(usePlayerStore.getState().queue).toEqual([third, first, second]);
    expect(usePlayerStore.getState().shuffle).toBe(true);
    expect(usePlayerStore.getState().currentId).toBe(first.id);
    expect(usePlayerStore.getState().positionSeconds).toBe(12);
  });

  it('falls back to the playlist order when the saved order is not a permutation', () => {
    usePlayerStore.getState().hydrate({
      sourceQueue: [first, second],
      orderIds: [second.id],
      shuffle: true,
      currentId: first.id,
      positionSeconds: 0,
      volume: 1
    });

    expect(usePlayerStore.getState().queue).toEqual([first, second]);
    expect(usePlayerStore.getState().shuffle).toBe(false);
  });

  it('drops a current track the restored queue no longer holds', () => {
    usePlayerStore.getState().hydrate({
      sourceQueue: [second],
      orderIds: [],
      shuffle: false,
      currentId: first.id,
      positionSeconds: 42,
      volume: 1
    });

    expect(usePlayerStore.getState().queue).toEqual([second]);
    expect(usePlayerStore.getState().currentId).toBeNull();
    expect(usePlayerStore.getState().positionSeconds).toBe(0);
  });
});

describe('the queue derivations', () => {
  it('names the queue playlist from the core key', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first, second], first.id);

    expect(queuePlaylistId(usePlayerStore.getState())).toBe(PLAYLIST);

    usePlayerStore.getState().clear();

    expect(queuePlaylistId(usePlayerStore.getState())).toBeNull();
  });

  it('derives the current track, its index and whether one follows', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first, second], first.id);

    const state = usePlayerStore.getState();

    expect(currentTrack(state)).toEqual(first);
    expect(currentIndex(state)).toBe(0);
    expect(nextIndex(state)).toBe(1);
    expect(hasNext(state)).toBe(true);
  });
});

describe('the web wrappers', () => {
  it('does not reset the position when the current track plays again', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first, second], first.id);
    usePlayerStore.getState().setPosition(30);

    usePlayerStore.getState().play(first.id);

    expect(usePlayerStore.getState().positionSeconds).toBe(30);
    expect(usePlayerStore.getState().isPlaying).toBe(true);
  });

  it('removes the current track and stops', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first, second], first.id);

    usePlayerStore.getState().remove(first.id);

    expect(usePlayerStore.getState().currentId).toBeNull();
    expect(usePlayerStore.getState().isPlaying).toBe(false);
  });

  it('drops the current track and continues on the next one', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first, second], first.id);

    usePlayerStore.getState().dropAndAdvance(first.id);

    expect(usePlayerStore.getState().currentId).toBe(second.id);
    expect(usePlayerStore.getState().queue).toEqual([second]);
  });

  it('starts playing when the shuffle draws a leader', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    usePlayerStore
      .getState()
      .startQueue(PLAYLIST, [first, second, third], first.id);
    usePlayerStore.getState().setPlaying(false);

    usePlayerStore.getState().setShuffle(true);

    expect(usePlayerStore.getState().shuffle).toBe(true);
    expect(usePlayerStore.getState().isPlaying).toBe(true);
  });
});

describe('the seek request', () => {
  it('moves by the keyboard step', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first], first.id);

    usePlayerStore.getState().seekBy(SeekDirection.Forward);

    expect(usePlayerStore.getState().positionSeconds).toBe(5);

    usePlayerStore.getState().settleSeek();
    usePlayerStore.getState().seekBy(SeekDirection.Backward);

    expect(usePlayerStore.getState().positionSeconds).toBe(0);
  });

  it('moves by the Media Session step', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first], first.id);

    usePlayerStore.getState().seekByPage(SeekDirection.Forward);

    expect(usePlayerStore.getState().positionSeconds).toBe(10);
  });

  it('hands the request over once and settles it', () => {
    usePlayerStore.getState().startQueue(PLAYLIST, [first], first.id);
    usePlayerStore.getState().seekToFraction(2 / 3);

    expect(usePlayerStore.getState().positionSeconds).toBe(120);
    expect(usePlayerStore.getState().seekTo).toBe(120);
    expect(usePlayerStore.getState().consumeSeek()).toBe(120);
    expect(usePlayerStore.getState().seekTo).toBeNull();
    expect(usePlayerStore.getState().consumeSeek()).toBeNull();

    usePlayerStore.getState().setPosition(10);
    expect(usePlayerStore.getState().positionSeconds).toBe(120);

    usePlayerStore.getState().settleSeek();
    usePlayerStore.getState().setPosition(121);
    expect(usePlayerStore.getState().positionSeconds).toBe(121);
  });
});

describe('volume', () => {
  it('clamps the volume and refuses a non-number', () => {
    usePlayerStore.getState().setVolume(1.5);
    expect(usePlayerStore.getState().volume).toBe(1);

    usePlayerStore.getState().setVolume(-0.2);
    expect(usePlayerStore.getState().volume).toBe(0);

    usePlayerStore.getState().setVolume(Number.NaN);
    expect(usePlayerStore.getState().volume).toBe(1);
  });
});
