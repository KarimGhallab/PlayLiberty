import { describe, expect, it } from 'vitest';

import type { Playlist } from '@playliberty/contracts';

import {
  CoverFailure,
  PlayerCoverFailure,
  coverChainKey,
  nextCoverFailure,
  nextPlayerCoverFailure,
  playerCoverKey,
  selectPlayerCover,
  selectPlaylistCover
} from './coverChain.js';

function playlist(
  values: Pick<Playlist, 'coverUpdatedAt' | 'coverTrackId'>
): Pick<Playlist, 'coverUpdatedAt' | 'coverTrackId'> {
  return values;
}

const BOTH = playlist({
  coverUpdatedAt: '2026-11-06T00:00:00.000Z',
  coverTrackId: 'track-1'
});

describe('selectPlaylistCover', () => {
  it('takes the custom cover first, with its version', () => {
    expect(selectPlaylistCover(BOTH, CoverFailure.None)).toEqual({
      level: 'custom',
      version: '2026-11-06T00:00:00.000Z'
    });
  });

  it('falls to the track thumbnail when the custom cover failed, with its version', () => {
    expect(selectPlaylistCover(BOTH, CoverFailure.Custom)).toEqual({
      level: 'track',
      version: 'track-1'
    });
  });

  it('ends at the sleeve after the track thumbnail failed', () => {
    expect(selectPlaylistCover(BOTH, CoverFailure.Track)).toEqual({
      level: 'sleeve',
      version: null
    });
  });

  it('skips the custom level when the surface does not draw it', () => {
    expect(
      selectPlaylistCover(BOTH, CoverFailure.None, { includeCustom: false })
    ).toEqual({
      level: 'track',
      version: 'track-1'
    });
  });

  it('falls straight to the sleeve without a cover or a first track', () => {
    expect(
      selectPlaylistCover(
        playlist({ coverUpdatedAt: null, coverTrackId: null }),
        CoverFailure.None
      )
    ).toEqual({ level: 'sleeve', version: null });
  });
});

describe('nextCoverFailure', () => {
  it('records the level that failed', () => {
    expect(nextCoverFailure('custom', CoverFailure.None)).toBe(
      CoverFailure.Custom
    );
    expect(nextCoverFailure('track', CoverFailure.Custom)).toBe(
      CoverFailure.Track
    );
  });

  it('leaves the state alone at the sleeve', () => {
    expect(nextCoverFailure('sleeve', CoverFailure.Track)).toBe(
      CoverFailure.Track
    );
  });
});

describe('coverChainKey', () => {
  it('changes on either a new custom version or a new first track', () => {
    expect(coverChainKey(BOTH)).not.toBe(
      coverChainKey({ ...BOTH, coverUpdatedAt: '2026-11-07T00:00:00.000Z' })
    );
    expect(coverChainKey(BOTH)).not.toBe(
      coverChainKey({ ...BOTH, coverTrackId: 'track-2' })
    );
  });
});

const PLAYER = {
  coverUpdatedAt: '2026-11-06T00:00:00.000Z',
  coverTrackId: 'track-1',
  playingTrackId: 'track-9',
  playingTrackHasThumbnail: true
} as const;

describe('selectPlayerCover', () => {
  it('takes the custom cover first, with its version', () => {
    expect(selectPlayerCover(PLAYER, PlayerCoverFailure.None)).toEqual({
      level: 'custom',
      version: '2026-11-06T00:00:00.000Z'
    });
  });

  it('falls to the cover track after the custom cover failed', () => {
    expect(selectPlayerCover(PLAYER, PlayerCoverFailure.Custom)).toEqual({
      level: 'track',
      version: null
    });
  });

  it('falls to the playing track after the cover track failed', () => {
    expect(selectPlayerCover(PLAYER, PlayerCoverFailure.Track)).toEqual({
      level: 'playing',
      version: null
    });
  });

  it('ends at the sleeve after the playing track failed', () => {
    expect(selectPlayerCover(PLAYER, PlayerCoverFailure.Playing)).toEqual({
      level: 'sleeve',
      version: null
    });
  });

  it('uses the playing track when the playlist has no cover', () => {
    expect(
      selectPlayerCover(
        {
          ...PLAYER,
          coverUpdatedAt: null,
          coverTrackId: null
        },
        PlayerCoverFailure.None
      )
    ).toEqual({ level: 'playing', version: null });
  });

  it('skips the playing track without a thumbnail', () => {
    expect(
      selectPlayerCover(
        {
          ...PLAYER,
          coverUpdatedAt: null,
          coverTrackId: null,
          playingTrackHasThumbnail: false
        },
        PlayerCoverFailure.None
      )
    ).toEqual({ level: 'sleeve', version: null });
  });
});

describe('nextPlayerCoverFailure', () => {
  it('records the level that failed', () => {
    expect(nextPlayerCoverFailure('custom', PlayerCoverFailure.None)).toBe(
      PlayerCoverFailure.Custom
    );
    expect(nextPlayerCoverFailure('track', PlayerCoverFailure.Custom)).toBe(
      PlayerCoverFailure.Track
    );
    expect(nextPlayerCoverFailure('playing', PlayerCoverFailure.Track)).toBe(
      PlayerCoverFailure.Playing
    );
  });

  it('leaves the state alone at the sleeve', () => {
    expect(nextPlayerCoverFailure('sleeve', PlayerCoverFailure.Playing)).toBe(
      PlayerCoverFailure.Playing
    );
  });
});

describe('playerCoverKey', () => {
  it('changes on a new track, a new thumbnail or a new playlist cover', () => {
    expect(playerCoverKey(PLAYER)).not.toBe(
      playerCoverKey({ ...PLAYER, playingTrackId: 'track-10' })
    );
    expect(playerCoverKey(PLAYER)).not.toBe(
      playerCoverKey({ ...PLAYER, playingTrackHasThumbnail: false })
    );
    expect(playerCoverKey(PLAYER)).not.toBe(
      playerCoverKey({ ...PLAYER, coverUpdatedAt: '2026-11-07T00:00:00.000Z' })
    );
  });
});
