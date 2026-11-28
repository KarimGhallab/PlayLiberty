import {
  type AudioSource,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus
} from 'expo-audio';
import { useEffect, useMemo, useRef } from 'react';

import type { PlaybackTransport } from '@playliberty/player';

import type { AccessToken } from '../../../api/credentialed/credentialed';
import { endRefusedSession } from '../../../auth/endRefusedSession';
import type { StreamFailureClassifier } from '../../streamFailure/streamFailure';
import { usePlayerStore } from '../playback';

export type SourceResolver = (
  trackId: string,
  token?: AccessToken
) => AudioSource | null;

/* One player for one queue. The store owns the state; this hook is the expo
 * adapter: it loads, plays, seeks and reports, and never writes the playhead
 * while a seek is settling. */

export function usePlaybackAudio(
  resolveSource: SourceResolver,
  classifyFailure: StreamFailureClassifier
): void {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const currentId = usePlayerStore(state => state.currentId);
  const isPlaying = usePlayerStore(state => state.isPlaying);
  const seekTo = usePlayerStore(state => state.seekTo);
  const advance = usePlayerStore(state => state.advance);
  const setPosition = usePlayerStore(state => state.setPosition);
  const consumeSeek = usePlayerStore(state => state.consumeSeek);
  const settleSeek = usePlayerStore(state => state.settleSeek);
  const loadedId = useRef<string | null>(null);
  const finished = useRef(false);
  const healthyId = useRef<string | null>(null);
  const classified = useRef<{ id: string; error: string } | null>(null);
  const observedPlaying = useRef(false);

  const transport = useMemo<PlaybackTransport<AccessToken>>(
    () => ({
      load: (trackId, token) => {
        const source = resolveSource(trackId, token);

        if (source === null) {
          return false;
        }

        player.replace(source);
        return true;
      },
      play: () => player.play(),
      pause: () => player.pause(),
      seek: target => player.seekTo(target)
    }),
    [player, resolveSource]
  );

  useEffect(() => {
    void setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix'
    });
  }, []);

  useEffect(() => {
    observedPlaying.current = false;
  }, [currentId]);

  useEffect(() => {
    if (currentId === null) {
      if (loadedId.current !== null) {
        transport.pause();
        loadedId.current = null;
      }

      return;
    }

    if (loadedId.current === currentId) {
      return;
    }

    if (!transport.load(currentId)) {
      /* The session may still be reading; leave the track unloaded to retry. */
      transport.pause();
      loadedId.current = null;
      return;
    }

    loadedId.current = currentId;
  }, [currentId, transport]);

  /* The store hands a seek over once. The element stays the reporter, but a
   * status tick during the seek is not the target the user chose. */
  useEffect(() => {
    if (seekTo === null) {
      return;
    }

    const target = consumeSeek();

    if (target === null) {
      return;
    }

    void transport
      .seek(target)
      .catch(() => undefined)
      .finally(() => settleSeek());
  }, [consumeSeek, seekTo, settleSeek, transport]);

  useEffect(() => {
    if (currentId === null) {
      return;
    }

    if (isPlaying) {
      transport.play();
      return;
    }

    transport.pause();
  }, [currentId, isPlaying, transport]);

  useEffect(() => {
    if (usePlayerStore.getState().currentId === null) {
      return;
    }

    setPosition(status.currentTime);
  }, [setPosition, status.currentTime]);

  /* Only an error from a source that had loaded is this track's failure; a
   * stale error from the previous source is not read onto the new track. */
  useEffect(() => {
    if (status.error === null) {
      healthyId.current = currentId;
      classified.current = null;
    }
  }, [currentId, status.error]);

  useEffect(() => {
    if (status.error === null || currentId === null) {
      return;
    }

    if (healthyId.current !== currentId) {
      return;
    }

    const previous = classified.current;

    if (
      previous !== null &&
      previous.id === currentId &&
      previous.error === status.error
    ) {
      return;
    }

    const failedId = currentId;

    classified.current = { id: failedId, error: status.error };

    void classifyFailure(failedId).then(failure => {
      if (usePlayerStore.getState().currentId !== failedId) {
        return;
      }

      if (failure.kind === 'session') {
        usePlayerStore.getState().clear();
        endRefusedSession();
        return;
      }

      if (failure.kind === 'gone') {
        usePlayerStore.getState().drop(failedId);
        return;
      }

      if (failure.kind === 'retry') {
        if (!transport.load(failedId, failure.token)) {
          usePlayerStore.getState().failPlayback(failedId);
          return;
        }

        loadedId.current = failedId;
        healthyId.current = failedId;
        transport.play();
        usePlayerStore.getState().setPlaying(true);
        return;
      }

      usePlayerStore.getState().failPlayback(failedId);
    });
  }, [classifyFailure, currentId, status.error, transport]);

  /* The platform owns a focus pause and its resume; the store follows the
   * player's settled status so the bar cannot claim a track is still playing. */
  useEffect(() => {
    if (status.isBuffering || status.error !== null) {
      return;
    }

    if (status.playing) {
      observedPlaying.current = true;
      usePlayerStore.getState().setPlaying(true);
      return;
    }

    if (observedPlaying.current) {
      observedPlaying.current = false;
      usePlayerStore.getState().setPlaying(false);
    }
  }, [status.error, status.isBuffering, status.playing]);

  /* The status pulses once per ended track; the guard keeps a late pulse from
   * advancing again after the next track has already loaded. */
  useEffect(() => {
    if (!status.didJustFinish) {
      finished.current = false;
      return;
    }

    if (finished.current || currentId === null) {
      return;
    }

    finished.current = true;
    advance();
  }, [advance, currentId, status.didJustFinish]);
}
