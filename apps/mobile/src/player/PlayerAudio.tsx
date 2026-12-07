import { usePlayerStore } from './playback/playback';
import {
  type SourceResolver,
  usePlaybackAudio
} from './playback/usePlaybackAudio/usePlaybackAudio';
import type { StreamFailureClassifier } from './streamFailure/streamFailure';

export interface PlayerAudioProps {
  readonly resolveSource: SourceResolver;
  readonly classifyFailure: StreamFailureClassifier;
}

function ActivePlayerAudio({
  resolveSource,
  classifyFailure
}: PlayerAudioProps) {
  usePlaybackAudio(resolveSource, classifyFailure);

  return null;
}

/* The audio player is absent at rest so expo-audio does not publish an empty
 * media session the watch can bind to before playback starts. */
export default function PlayerAudio(props: PlayerAudioProps) {
  const currentId = usePlayerStore(state => state.currentId);

  return currentId === null ? null : <ActivePlayerAudio {...props} />;
}
