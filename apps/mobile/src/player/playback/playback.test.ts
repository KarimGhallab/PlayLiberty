import { beforeEach, describe, expect, it } from '@jest/globals';

import type { PlayerPlaylist, PlayerTrack } from '../playerTrack';
import { usePlayerStore } from './playback';

const playlist: PlayerPlaylist = {
  id: 'playlist-1',
  name: 'Rain On The Window',
  coverUpdatedAt: 'v1',
  coverTrackId: 'a'
};

const track: PlayerTrack = {
  id: 'a',
  title: 'First Song',
  durationSeconds: 100,
  thumbnailPath: null
};

beforeEach(() => {
  usePlayerStore.getState().clear();
});

describe('the mobile playback state', () => {
  it('starts the queue with the playlist metadata', () => {
    usePlayerStore.getState().start([track], playlist, track.id);

    const state = usePlayerStore.getState();

    expect(state.queue).toEqual([track]);
    expect(state.queueKey).toBe('playlist-1');
    expect(state.playlistName).toBe('Rain On The Window');
    expect(state.playlistCoverUpdatedAt).toBe('v1');
    expect(state.playlistCoverTrackId).toBe('a');
    expect(state.currentId).toBe('a');
    expect(state.isPlaying).toBe(true);
  });

  it('starts a bare track without a playlist', () => {
    usePlayerStore.getState().start([track], playlist, track.id);
    usePlayerStore.getState().startBareTrack(track);

    const state = usePlayerStore.getState();

    expect(state.queue).toEqual([track]);
    expect(state.queueKey).toBeNull();
    expect(state.playlistName).toBeNull();
    expect(state.playlistCoverUpdatedAt).toBeNull();
    expect(state.playlistCoverTrackId).toBeNull();
  });

  it('clears the failure when the track plays again', () => {
    usePlayerStore.getState().start([track], playlist, track.id);
    usePlayerStore.getState().failPlayback(track.id);

    expect(usePlayerStore.getState().playbackFailureId).toBe(track.id);
    expect(usePlayerStore.getState().isPlaying).toBe(false);

    usePlayerStore.getState().setPlaying(true);

    expect(usePlayerStore.getState().playbackFailureId).toBeNull();
    expect(usePlayerStore.getState().isPlaying).toBe(true);
  });

  it('shows and dismisses the failure notice', () => {
    usePlayerStore.getState().start([track], playlist, track.id);
    usePlayerStore.getState().failPlayback(track.id);
    usePlayerStore.getState().dismissPlaybackFailure();

    expect(usePlayerStore.getState().playbackFailureId).toBeNull();
  });

  it('shows and dismisses the background notice', () => {
    usePlayerStore.getState().showBackgroundNotice();
    expect(usePlayerStore.getState().backgroundNotice).toBe(true);

    usePlayerStore.getState().dismissBackgroundNotice();
    expect(usePlayerStore.getState().backgroundNotice).toBe(false);
  });

  it('clears the queue and every client field', () => {
    usePlayerStore.getState().start([track], playlist, track.id);
    usePlayerStore.getState().showBackgroundNotice();
    usePlayerStore.getState().clear();

    const state = usePlayerStore.getState();

    expect(state.queue).toEqual([]);
    expect(state.currentId).toBeNull();
    expect(state.queueKey).toBeNull();
    expect(state.playlistName).toBeNull();
    expect(state.backgroundNotice).toBe(false);
    expect(state.isPlaying).toBe(false);
  });
});
