import {
  type SourceResolver,
  usePlaybackAudio
} from './playback/usePlaybackAudio/usePlaybackAudio';
import type { StreamFailureClassifier } from './streamFailure/streamFailure';

export interface PlayerAudioProps {
  readonly resolveSource: SourceResolver;
  readonly classifyFailure: StreamFailureClassifier;
}

/** The player's mounting point, so its status updates stay off the app shell. */
export default function PlayerAudio({
  resolveSource,
  classifyFailure
}: PlayerAudioProps) {
  usePlaybackAudio(resolveSource, classifyFailure);

  return null;
}
