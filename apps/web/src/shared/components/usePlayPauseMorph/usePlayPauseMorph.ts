import { useLayoutEffect, useRef, useState } from 'react';

/*
 * The morph's transition, reported as the `data-run` the strip animates on:
 * forward play-to-pause, reverse pause-to-play, first render excluded.
 */

/** The directions a morph can play, matching the stylesheet's attribute. */
export type MorphRun = '' | 'reverse';

export function usePlayPauseMorph(playing: boolean): {
  readonly run: MorphRun | undefined;
  readonly endRun: () => void;
} {
  const previous = useRef(playing);
  const [run, setRun] = useState<MorphRun | undefined>(undefined);

  useLayoutEffect(() => {
    if (previous.current === playing) {
      return;
    }

    previous.current = playing;
    setRun(playing ? '' : 'reverse');
  }, [playing]);

  return { run, endRun: () => setRun(undefined) };
}
