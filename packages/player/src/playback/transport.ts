/* The commands the core sends to an audio element. A client loads the track,
 * plays or pauses it, and settles a seek before the next status report. */
export interface PlaybackTransport<Token = undefined> {
  load(trackId: string, token?: Token): boolean;
  play(): void;
  pause(): void;
  seek(seconds: number): Promise<void>;
}
