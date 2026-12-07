import { randomUUID } from 'node:crypto';

import { eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AddTrackOutcome,
  AddTrackResultSchema,
  AssociationOrigin,
  ShareLevel,
  SyncRunStatus,
  TrackFileStatus,
  TrackSchema,
  UserRole
} from '@playliberty/contracts';
import type { IYoutubeClient } from '@playliberty/youtube';

import type { TestContext } from '../../../app/testing/createTestContext.js';
import { createTestContext } from '../../../app/testing/createTestContext.js';
import {
  TEST_SOURCE_ID,
  createFakeYoutube,
  testEntry,
  testSource,
  testVideo
} from '../../../app/testing/fakeYoutube.js';
import {
  associate,
  seedAccount,
  seedPlaylist,
  seedShare,
  seedStoredTrack,
  seedTrack
} from '../../../app/testing/fixtures.js';
import { TestPangolinClient } from '../../../app/testing/testPangolin.js';

import type { DatabaseHandle } from '../../../platform/database/client.js';
import {
  associations,
  playlists,
  syncRuns,
  tracks
} from '../../../platform/database/schema.js';
import { addAssociation } from '../../playlists/associationService.js';

const VIDEO_ID = 'dQw4w9WgXcQ';
const VIDEO_URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`;
const PLAYLIST_URL = 'https://www.youtube.com/playlist?list=PL1234567890abcdef';

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

function database(): DatabaseHandle {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.database;
}

function post(
  url: string,
  pangolinUserId: string,
  payload: Record<string, unknown>
) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.app.inject({
    method: 'POST',
    url,
    headers: {
      'remote-user': pangolinUserId,
      'remote-user-id': pangolinUserId,
      'x-playliberty-client': 'test'
    },
    payload
  });
}

function get(url: string, pangolinUserId: string) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.app.inject({
    method: 'GET',
    url,
    headers: {
      'remote-user': pangolinUserId,
      'remote-user-id': pangolinUserId,
      'x-playliberty-client': 'test'
    }
  });
}

function countTracks(): number {
  return (
    database()
      .db.select({ total: sql<number>`count(*)` })
      .from(tracks)
      .get()?.total ?? 0
  );
}

function countAssociations(): number {
  return (
    database()
      .db.select({ total: sql<number>`count(*)` })
      .from(associations)
      .get()?.total ?? 0
  );
}

function playlistTrackCount(playlistId: string): number {
  return (
    database()
      .db.select({ trackCount: playlists.trackCount })
      .from(playlists)
      .where(eq(playlists.id, playlistId))
      .get()?.trackCount ?? -1
  );
}

const invalidPayloads: [string, Record<string, unknown>, string][] = [
  [
    'a playlist URL',
    { url: PLAYLIST_URL, playlistIds: ['p'] },
    'unprocessable_request'
  ],
  ['an empty list', { url: VIDEO_URL, playlistIds: [] }, 'validation_failed'],
  [
    'a malformed URL',
    { url: 'not a url', playlistIds: ['p'] },
    'validation_failed'
  ],
  [
    'more than a hundred ids',
    { url: VIDEO_URL, playlistIds: Array.from({ length: 101 }, () => 'p') },
    'validation_failed'
  ]
];

describe('POST /tracks', () => {
  it('adds one track and one manual association to each writable playlist, in order', async () => {
    const kick = vi.fn();
    context = await createTestContext(
      {},
      {
        youtube: createFakeYoutube(testVideo(VIDEO_ID)),
        kickDownloads: kick
      }
    );
    const owner = seedAccount(database());
    const playlistIds = [
      seedPlaylist(database(), owner.accountId).playlistId,
      seedPlaylist(database(), owner.accountId).playlistId,
      seedPlaylist(database(), owner.accountId).playlistId
    ];

    const response = await post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds
    });

    expect(response.statusCode).toBe(200);
    const result = AddTrackResultSchema.parse(response.json());
    expect(result.results).toEqual(
      playlistIds.map(playlistId => ({
        playlistId,
        outcome: AddTrackOutcome.Added
      }))
    );

    // One track, however many playlists asked for it.
    expect(countTracks()).toBe(1);
    const track = database().db.select().from(tracks).get();
    expect(track?.fileStatus).toBe(TrackFileStatus.Pending);
    expect(track?.title).toBe(`Track ${VIDEO_ID}`);

    for (const playlistId of playlistIds) {
      const playlist = database()
        .db.select()
        .from(playlists)
        .where(eq(playlists.id, playlistId))
        .get();
      expect(playlist?.trackCount).toBe(1);

      const association = database()
        .db.select()
        .from(associations)
        .where(eq(associations.playlistId, playlistId))
        .get();
      expect(association?.origin).toBe(AssociationOrigin.Manual);
      expect(association?.position).toBe(0);
    }

    /* The queued track is downloaded now, not at the worker's next tick. */
    expect(kick).toHaveBeenCalledTimes(1);
  });

  it('records the first writable playlist value on the track it creates', async () => {
    context = await createTestContext(
      {},
      { youtube: createFakeYoutube(testVideo(VIDEO_ID)) }
    );
    const caller = seedAccount(database());
    const other = seedAccount(database());
    // Refused playlist first, writable second: the value comes from the first
    // *writable* id, not the first id.
    const readOnly = seedPlaylist(database(), other.accountId, {
      skipNonMusic: true
    }).playlistId;
    seedShare(database(), readOnly, caller.accountId, {
      level: ShareLevel.Read
    });
    const writable = seedPlaylist(database(), caller.accountId, {
      skipNonMusic: false
    }).playlistId;

    const response = await post('/api/v1/tracks', caller.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [readOnly, writable]
    });

    expect(AddTrackResultSchema.parse(response.json()).results).toEqual([
      { playlistId: readOnly, outcome: AddTrackOutcome.Refused },
      { playlistId: writable, outcome: AddTrackOutcome.Added }
    ]);

    const track = database().db.select().from(tracks).get();
    expect(track?.skipNonMusic).toBe(false);
  });

  it('reports a refusal per playlist while the writable playlists in the same batch succeed', async () => {
    context = await createTestContext(
      {},
      { youtube: createFakeYoutube(testVideo(VIDEO_ID)) }
    );
    const caller = seedAccount(database());
    const other = seedAccount(database());
    const writable = seedPlaylist(database(), caller.accountId).playlistId;
    const readOnly = seedPlaylist(database(), other.accountId).playlistId;
    seedShare(database(), readOnly, caller.accountId, {
      level: ShareLevel.Read
    });
    const missing = randomUUID();

    const response = await post('/api/v1/tracks', caller.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [writable, readOnly, missing]
    });

    const result = AddTrackResultSchema.parse(response.json());
    // One outcome per id, in the order the ids were sent.
    expect(result.results).toEqual([
      { playlistId: writable, outcome: AddTrackOutcome.Added },
      { playlistId: readOnly, outcome: AddTrackOutcome.Refused },
      { playlistId: missing, outcome: AddTrackOutcome.Refused }
    ]);

    // A refused playlist it can see and a missing one are one answer, not two.
    expect(result.results[1]?.outcome).toBe(result.results[2]?.outcome);

    const writablePlaylist = database()
      .db.select()
      .from(playlists)
      .where(eq(playlists.id, writable))
      .get();
    expect(writablePlaylist?.trackCount).toBe(1);

    const readOnlyPlaylist = database()
      .db.select()
      .from(playlists)
      .where(eq(playlists.id, readOnly))
      .get();
    expect(readOnlyPlaylist?.trackCount).toBe(0);
    expect(
      database()
        .db.select()
        .from(associations)
        .where(eq(associations.playlistId, readOnly))
        .get()
    ).toBeUndefined();
  });

  it('rolls the whole batch back when one association cannot be written', async () => {
    let doomed = '';
    const fake = createFakeYoutube(testVideo(VIDEO_ID));
    const youtube = {
      ...fake,
      listSource: async () => {
        /* The access check already passed; the playlist goes before its
         * association is written, so the batch fails halfway. */
        database().db.delete(playlists).where(eq(playlists.id, doomed)).run();

        return fake.listSource(VIDEO_URL);
      }
    };
    const kick = vi.fn();
    context = await createTestContext({}, { youtube, kickDownloads: kick });
    const owner = seedAccount(database());
    const writable = seedPlaylist(database(), owner.accountId).playlistId;
    doomed = seedPlaylist(database(), owner.accountId).playlistId;

    const response = await post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [writable, doomed]
    });

    expect(response.statusCode).toBe(500);
    // The track, the first association and its count all roll back together.
    expect(countTracks()).toBe(0);
    expect(countAssociations()).toBe(0);
    expect(playlistTrackCount(writable)).toBe(0);
    // No work survived, so the worker is not woken.
    expect(kick).not.toHaveBeenCalled();
  });

  it('reports a playlist that already holds the video as already_present and succeeds', async () => {
    // No source is queued: the track exists, so the route must not read it.
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const holding = seedPlaylist(database(), owner.accountId).playlistId;
    const fresh = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), { videoId: VIDEO_ID });
    expect(
      addAssociation(database(), {
        playlistId: holding,
        trackId,
        origin: AssociationOrigin.Remote,
        position: 0
      })
    ).toBe('added');

    const response = await post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [holding, fresh]
    });

    const result = AddTrackResultSchema.parse(response.json());
    expect(result.results).toEqual([
      { playlistId: holding, outcome: AddTrackOutcome.AlreadyPresent },
      { playlistId: fresh, outcome: AddTrackOutcome.Added }
    ]);

    expect(
      database()
        .db.select()
        .from(playlists)
        .where(eq(playlists.id, holding))
        .get()?.trackCount
    ).toBe(1);
    expect(
      database()
        .db.select()
        .from(playlists)
        .where(eq(playlists.id, fresh))
        .get()?.trackCount
    ).toBe(1);
  });

  it.each(invalidPayloads)(
    'refuses %s with 422 and creates nothing',
    async (_name, payload, code) => {
      context = await createTestContext(
        {},
        { youtube: createFakeYoutube(testVideo(VIDEO_ID)) }
      );
      const owner = seedAccount(database());

      const response = await post(
        '/api/v1/tracks',
        owner.pangolinUserId,
        payload
      );

      expect(response.statusCode).toBe(422);
      expect(response.json()).toMatchObject({ code });
      expect(countTracks()).toBe(0);
      expect(countAssociations()).toBe(0);
    }
  );

  it('reuses an existing stored track untouched and does not read the source again', async () => {
    // No source is queued, so a read would throw and fail the request.
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Stored
    });

    const response = await post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [playlistId]
    });

    expect(response.statusCode).toBe(200);
    const result = AddTrackResultSchema.parse(response.json());
    expect(result.results).toEqual([
      { playlistId, outcome: AddTrackOutcome.Added }
    ]);
    expect(countTracks()).toBe(1);
    expect(
      database().db.select().from(tracks).where(eq(tracks.id, trackId)).get()
        ?.fileStatus
    ).toBe(TrackFileStatus.Stored);
  });

  it('reuses an existing failed track untouched rather than re-queuing it', async () => {
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Failed
    });

    await post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [playlistId]
    });

    expect(countTracks()).toBe(1);
    expect(
      database().db.select().from(tracks).where(eq(tracks.id, trackId)).get()
        ?.fileStatus
    ).toBe(TrackFileStatus.Failed);
  });

  it('appends the new association and leaves an existing position alone', async () => {
    context = await createTestContext(
      {},
      { youtube: createFakeYoutube(testVideo(VIDEO_ID)) }
    );
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId: existingTrack } = seedTrack(database(), {
      videoId: 'existingVideo'
    });
    expect(
      addAssociation(database(), {
        playlistId,
        trackId: existingTrack,
        origin: AssociationOrigin.Remote,
        position: 3
      })
    ).toBe('added');

    await post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [playlistId]
    });

    const rows = database()
      .db.select()
      .from(associations)
      .where(eq(associations.playlistId, playlistId))
      .all();
    expect(rows.find(row => row.trackId === existingTrack)?.position).toBe(3);
    expect(rows.find(row => row.trackId !== existingTrack)?.position).toBe(4);
    expect(
      database()
        .db.select()
        .from(playlists)
        .where(eq(playlists.id, playlistId))
        .get()?.trackCount
    ).toBe(2);
  });

  it('no longer serves the nested per-playlist add route', async () => {
    context = await createTestContext(
      {},
      { youtube: createFakeYoutube(testVideo(VIDEO_ID)) }
    );
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;

    const response = await post(
      `/api/v1/playlists/${playlistId}/tracks`,
      owner.pangolinUserId,
      { url: VIDEO_URL }
    );

    expect(response.statusCode).toBe(404);
  });
});

describe('the listing gate', () => {
  /* Holds the first source read open and records every URL read, so a test can
   * see whether the waiter reached the adapter. */
  function gatedYoutube(): {
    youtube: IYoutubeClient;
    listedUrls: string[];
    firstListed: Promise<void>;
    releaseFirst: () => void;
  } {
    const firstListed = Promise.withResolvers<void>();
    const releaseFirst = Promise.withResolvers<void>();
    const listedUrls: string[] = [];

    return {
      listedUrls,
      firstListed: firstListed.promise,
      releaseFirst: () => releaseFirst.resolve(),
      youtube: {
        listSource: async (url: string) => {
          listedUrls.push(url);

          if (listedUrls.length === 1) {
            firstListed.resolve();
            await releaseFirst.promise;
          }

          return url === VIDEO_URL
            ? testVideo(VIDEO_ID)
            : testSource([testEntry('a')]);
        },
        downloadTrack: async (): Promise<never> => {
          throw new Error('a listing must not download');
        },
        fetchThumbnail: async (): Promise<never> => {
          throw new Error('a listing must not fetch a thumbnail');
        }
      }
    };
  }

  async function nextTurn(): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<void>();
    setImmediate(resolve);
    await promise;
  }

  function postSync(playlistId: string, pangolinUserId: string) {
    if (context === undefined) {
      throw new Error('the test context is not created');
    }

    return context.app.inject({
      method: 'POST',
      url: `/api/v1/playlists/${playlistId}/sync`,
      headers: {
        'remote-user': pangolinUserId,
        'remote-user-id': pangolinUserId,
        'x-playliberty-client': 'test'
      }
    });
  }

  async function syncRunFinished(
    playlistId: string,
    pangolinUserId: string
  ): Promise<void> {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const response = await get(
        `/api/v1/playlists/${playlistId}/sync-runs/latest`,
        pangolinUserId
      );

      if (
        response.statusCode === 200 &&
        response.json<{ status: string }>().status !== SyncRunStatus.Running
      ) {
        return;
      }

      await nextTurn();
    }

    throw new Error('the sync run did not finish');
  }

  it('makes a batch add wait for the sync listing to finish', async () => {
    const gated = gatedYoutube();
    context = await createTestContext(
      { LIST_CONCURRENCY: '1' },
      { youtube: gated.youtube }
    );
    const owner = seedAccount(database());
    const syncing = seedPlaylist(database(), owner.accountId, {
      sourceUrl: PLAYLIST_URL,
      sourcePlaylistId: TEST_SOURCE_ID
    });
    const writable = seedPlaylist(database(), owner.accountId).playlistId;

    expect(
      (await postSync(syncing.playlistId, owner.pangolinUserId)).statusCode
    ).toBe(202);
    await gated.firstListed;

    const adding = post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [writable]
    });

    // Park the add at the gate: without the shared slot it would list now.
    for (let turn = 0; turn < 20; turn += 1) {
      await nextTurn();
    }
    expect(gated.listedUrls).toEqual([PLAYLIST_URL]);

    gated.releaseFirst();

    const response = await adding;
    expect(response.statusCode).toBe(200);
    expect(gated.listedUrls).toEqual([PLAYLIST_URL, VIDEO_URL]);
    expect(AddTrackResultSchema.parse(response.json()).results).toEqual([
      { playlistId: writable, outcome: AddTrackOutcome.Added }
    ]);

    await syncRunFinished(syncing.playlistId, owner.pangolinUserId);
  });

  it('makes no listing when no playlist in the batch is writable', async () => {
    const listedUrls: string[] = [];
    const youtube = {
      ...createFakeYoutube(),
      listSource: async (url: string) => {
        listedUrls.push(url);
        throw new Error('an add with no writable playlist must not list');
      }
    };
    context = await createTestContext({}, { youtube });
    const caller = seedAccount(database());
    const other = seedAccount(database());
    const readOnly = seedPlaylist(database(), other.accountId).playlistId;
    seedShare(database(), readOnly, caller.accountId, {
      level: ShareLevel.Read
    });
    const missing = randomUUID();

    const response = await post('/api/v1/tracks', caller.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [readOnly, missing]
    });

    expect(response.statusCode).toBe(200);
    expect(AddTrackResultSchema.parse(response.json()).results).toEqual([
      { playlistId: readOnly, outcome: AddTrackOutcome.Refused },
      { playlistId: missing, outcome: AddTrackOutcome.Refused }
    ]);
    expect(listedUrls).toEqual([]);
  });

  it('shares the cap so a sync waits for a batch add listing', async () => {
    const gated = gatedYoutube();
    context = await createTestContext(
      { LIST_CONCURRENCY: '1' },
      { youtube: gated.youtube }
    );
    const owner = seedAccount(database());
    const syncing = seedPlaylist(database(), owner.accountId, {
      sourceUrl: PLAYLIST_URL,
      sourcePlaylistId: TEST_SOURCE_ID
    });
    const writable = seedPlaylist(database(), owner.accountId).playlistId;

    const adding = post('/api/v1/tracks', owner.pangolinUserId, {
      url: VIDEO_URL,
      playlistIds: [writable]
    });
    await gated.firstListed;
    expect(gated.listedUrls).toEqual([VIDEO_URL]);

    expect(
      (await postSync(syncing.playlistId, owner.pangolinUserId)).statusCode
    ).toBe(202);
    // Park the sync at the gate: without the shared slot it would list now.
    for (let turn = 0; turn < 20; turn += 1) {
      await nextTurn();
    }
    expect(gated.listedUrls).toEqual([VIDEO_URL]);

    gated.releaseFirst();

    expect((await adding).statusCode).toBe(200);
    await syncRunFinished(syncing.playlistId, owner.pangolinUserId);
    expect(gated.listedUrls).toEqual([VIDEO_URL, PLAYLIST_URL]);
  });
});

describe('POST /tracks/:id/retry', () => {
  it('returns a failed track to pending, clears its reason and wakes the worker', async () => {
    const kick = vi.fn();
    context = await createTestContext(
      {},
      { youtube: createFakeYoutube(), kickDownloads: kick }
    );
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'yt-dlp exited with code 1'
    });
    associate(database(), playlistId, trackId);

    const response = await post(
      `/api/v1/tracks/${trackId}/retry`,
      owner.pangolinUserId,
      {}
    );

    expect(response.statusCode).toBe(200);
    /* The re-queued track is downloaded now, not at the worker's next tick. */
    expect(kick).toHaveBeenCalledTimes(1);
    const track = TrackSchema.parse(response.json());
    expect(track.fileStatus).toBe(TrackFileStatus.Pending);
    expect(track.failureReason).toBeNull();

    const row = database()
      .db.select()
      .from(tracks)
      .where(eq(tracks.id, trackId))
      .get();
    expect(row?.fileStatus).toBe(TrackFileStatus.Pending);
    expect(row?.failureReason).toBeNull();
  });

  it('lets a write collaborator of a playlist holding the track retry it', async () => {
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'boom'
    });
    associate(database(), playlistId, trackId);
    const writer = seedAccount(database());
    seedShare(database(), playlistId, writer.accountId, {
      level: ShareLevel.Write
    });

    const response = await post(
      `/api/v1/tracks/${trackId}/retry`,
      writer.pangolinUserId,
      {}
    );

    expect(response.statusCode).toBe(200);
    expect(TrackSchema.parse(response.json()).fileStatus).toBe(
      TrackFileStatus.Pending
    );
  });

  it('starts no sync and creates no run', async () => {
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'boom'
    });
    associate(database(), playlistId, trackId);

    await post(`/api/v1/tracks/${trackId}/retry`, owner.pangolinUserId, {});

    expect(
      database()
        .db.select({ total: sql<number>`count(*)` })
        .from(syncRuns)
        .get()?.total
    ).toBe(0);
  });

  it.each([TrackFileStatus.Stored])(
    'refuses a %s track and leaves its state alone',
    async fileStatus => {
      const kick = vi.fn();
      context = await createTestContext(
        {},
        { youtube: createFakeYoutube(), kickDownloads: kick }
      );
      const owner = seedAccount(database());
      const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
      const { trackId } = seedTrack(database(), {
        videoId: VIDEO_ID,
        fileStatus
      });
      associate(database(), playlistId, trackId);

      const response = await post(
        `/api/v1/tracks/${trackId}/retry`,
        owner.pangolinUserId,
        {}
      );

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ code: 'track_not_retryable' });
      expect(kick).not.toHaveBeenCalled();
      expect(
        database().db.select().from(tracks).where(eq(tracks.id, trackId)).get()
          ?.fileStatus
      ).toBe(fileStatus);
    }
  );

  it('answers 404 for a read collaborator, a stranger, an orphan track and a missing track', async () => {
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'boom'
    });
    associate(database(), playlistId, trackId);
    const reader = seedAccount(database());
    seedShare(database(), playlistId, reader.accountId, {
      level: ShareLevel.Read
    });
    const stranger = seedAccount(database());
    const { trackId: orphan } = seedTrack(database(), {
      videoId: 'orphanVideo',
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'boom'
    });
    const missing = randomUUID();

    const attempts: [string, string][] = [
      [trackId, reader.pangolinUserId],
      [trackId, stranger.pangolinUserId],
      [orphan, owner.pangolinUserId],
      [missing, owner.pangolinUserId]
    ];

    for (const [targetTrack, pangolinUserId] of attempts) {
      const response = await post(
        `/api/v1/tracks/${targetTrack}/retry`,
        pangolinUserId,
        {}
      );

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ code: 'track_not_found' });
    }

    // No refused attempt retried the failed track.
    expect(
      database().db.select().from(tracks).where(eq(tracks.id, trackId)).get()
        ?.fileStatus
    ).toBe(TrackFileStatus.Failed);
  });
});

describe('POST /tracks/:id/fetch-whole', () => {
  it.each([TrackFileStatus.Failed])(
    'flips the policy to false and returns a %s track to pending',
    async fileStatus => {
      const kick = vi.fn();
      context = await createTestContext(
        {},
        { youtube: createFakeYoutube(), kickDownloads: kick }
      );
      const owner = seedAccount(database());
      const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
      const { trackId } = seedTrack(database(), {
        videoId: VIDEO_ID,
        fileStatus,
        failureReason: 'a reason',
        skipNonMusic: true
      });
      associate(database(), playlistId, trackId);

      const response = await post(
        `/api/v1/tracks/${trackId}/fetch-whole`,
        owner.pangolinUserId,
        {}
      );

      expect(response.statusCode).toBe(200);
      /* The track is fetched now, not at the worker's next tick. */
      expect(kick).toHaveBeenCalledTimes(1);
      const track = TrackSchema.parse(response.json());
      expect(track.fileStatus).toBe(TrackFileStatus.Pending);
      expect(track.skipNonMusic).toBe(false);
      expect(track.failureReason).toBeNull();

      const row = database()
        .db.select()
        .from(tracks)
        .where(eq(tracks.id, trackId))
        .get();
      expect(row?.fileStatus).toBe(TrackFileStatus.Pending);
      expect(row?.skipNonMusic).toBe(false);
    }
  );

  it('lets a write collaborator of a playlist holding the track fetch it whole', async () => {
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'boom',
      skipNonMusic: true
    });
    associate(database(), playlistId, trackId);
    const writer = seedAccount(database());
    seedShare(database(), playlistId, writer.accountId, {
      level: ShareLevel.Write
    });

    const response = await post(
      `/api/v1/tracks/${trackId}/fetch-whole`,
      writer.pangolinUserId,
      {}
    );

    expect(response.statusCode).toBe(200);
    expect(TrackSchema.parse(response.json()).skipNonMusic).toBe(false);
  });

  it.each([TrackFileStatus.Stored])(
    'refuses a %s track and leaves it alone',
    async fileStatus => {
      const kick = vi.fn();
      context = await createTestContext(
        {},
        { youtube: createFakeYoutube(), kickDownloads: kick }
      );
      const owner = seedAccount(database());
      const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
      const { trackId } = seedTrack(database(), {
        videoId: VIDEO_ID,
        fileStatus,
        failureReason: null,
        skipNonMusic: true
      });
      associate(database(), playlistId, trackId);

      const response = await post(
        `/api/v1/tracks/${trackId}/fetch-whole`,
        owner.pangolinUserId,
        {}
      );

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ code: 'track_not_fetchable' });
      expect(kick).not.toHaveBeenCalled();
      const row = database()
        .db.select()
        .from(tracks)
        .where(eq(tracks.id, trackId))
        .get();
      expect(row?.fileStatus).toBe(fileStatus);
      /* A stored track's shared file is never re-cut behind the others. */
      expect(row?.skipNonMusic).toBe(true);
    }
  );

  it('answers 404 for a read collaborator, a stranger, an orphan track and a missing track', async () => {
    context = await createTestContext({}, { youtube: createFakeYoutube() });
    const owner = seedAccount(database());
    const playlistId = seedPlaylist(database(), owner.accountId).playlistId;
    const { trackId } = seedTrack(database(), {
      videoId: VIDEO_ID,
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'boom',
      skipNonMusic: true
    });
    associate(database(), playlistId, trackId);
    const reader = seedAccount(database());
    seedShare(database(), playlistId, reader.accountId, {
      level: ShareLevel.Read
    });
    const stranger = seedAccount(database());
    const { trackId: orphan } = seedTrack(database(), {
      videoId: 'orphanVideo',
      fileStatus: TrackFileStatus.Failed,
      failureReason: 'boom',
      skipNonMusic: true
    });
    const missing = randomUUID();

    const attempts: [string, string][] = [
      [trackId, reader.pangolinUserId],
      [trackId, stranger.pangolinUserId],
      [orphan, owner.pangolinUserId],
      [missing, owner.pangolinUserId]
    ];

    for (const [targetTrack, pangolinUserId] of attempts) {
      const response = await post(
        `/api/v1/tracks/${targetTrack}/fetch-whole`,
        pangolinUserId,
        {}
      );

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ code: 'track_not_found' });
    }

    // No refused attempt changed the track.
    const row = database()
      .db.select()
      .from(tracks)
      .where(eq(tracks.id, trackId))
      .get();
    expect(row?.fileStatus).toBe(TrackFileStatus.Failed);
    expect(row?.skipNonMusic).toBe(true);
  });
});

/* Cache headers are a contract: media stays out of a shared cache, and reuse
 * is the browser's. Read off a real response so a regression shows here. */
describe('media cache headers', () => {
  it('caches a stored track audio privately for a week', async () => {
    context = await createTestContext();
    const {
      account: { pangolinUserId },
      track: { trackId }
    } = await seedStoredTrack(context, { videoId: 'cache-video-audio' });

    const response = await get(
      `/api/v1/tracks/${trackId}/stream`,
      pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('private, max-age=604800');
  });

  it('caches a stored track thumbnail privately for a month', async () => {
    context = await createTestContext();
    const {
      account: { pangolinUserId },
      track: { trackId }
    } = await seedStoredTrack(context, { videoId: 'cache-video-thumbnail' });

    const response = await get(
      `/api/v1/tracks/${trackId}/thumbnail`,
      pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('private, max-age=2592000');
  });

  it('never stores a refusal', async () => {
    context = await createTestContext();
    const owner = seedAccount(database());

    const response = await get(
      '/api/v1/tracks/missing/stream',
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store');
  });
});

describe('GET /tracks/:id', () => {
  it('reads a stored track for an account with no association', async () => {
    context = await createTestContext();
    const {
      track: { trackId }
    } = await seedStoredTrack(context, { videoId: 'shared-read' });
    const stranger = seedAccount(database());

    const response = await get(
      `/api/v1/tracks/${trackId}`,
      stranger.pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    const track = TrackSchema.parse(response.json());
    expect(track.id).toBe(trackId);
    expect(track.fileStatus).toBe(TrackFileStatus.Stored);
    /* The media path stays off the wire. */
    expect(response.json()).not.toHaveProperty('filePath');
    expect(response.json()).not.toHaveProperty('thumbnailUrl');
  });

  it('answers 404 for a missing track', async () => {
    context = await createTestContext();
    const owner = seedAccount(database());

    const response = await get(
      `/api/v1/tracks/${randomUUID()}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'track_not_found' });
  });

  it('streams and thumbnails a stored track for an account with no association', async () => {
    context = await createTestContext();
    const {
      track: { trackId }
    } = await seedStoredTrack(context, { videoId: 'shared-media' });
    const stranger = seedAccount(database());

    const stream = await get(
      `/api/v1/tracks/${trackId}/stream`,
      stranger.pangolinUserId
    );
    expect(stream.statusCode).toBe(200);

    const thumbnail = await get(
      `/api/v1/tracks/${trackId}/thumbnail`,
      stranger.pangolinUserId
    );
    expect(thumbnail.statusCode).toBe(200);
  });

  it('refuses the stream of a track with no stored media, whatever the access', async () => {
    context = await createTestContext();
    const { trackId } = seedTrack(database(), {
      fileStatus: TrackFileStatus.Pending
    });
    const stranger = seedAccount(database());

    const response = await get(
      `/api/v1/tracks/${trackId}/stream`,
      stranger.pangolinUserId
    );

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: 'track_not_stored' });
  });
});

describe('the demo role ceiling', () => {
  it('refuses adding a track without creating it or an association', async () => {
    context = await createTestContext(
      {},
      {
        pangolin: new TestPangolinClient({ 'demo-user': UserRole.Demo }),
        youtube: createFakeYoutube(testVideo(VIDEO_ID))
      }
    );
    const demo = seedAccount(database(), { pangolinUserId: 'demo-user' });
    const { playlistId } = seedPlaylist(database(), demo.accountId);

    const response = await post('/api/v1/tracks', 'demo-user', {
      url: VIDEO_URL,
      playlistIds: [playlistId]
    });

    expect(response.statusCode).toBe(403);
    expect(countTracks()).toBe(0);
    expect(countAssociations()).toBe(0);
  });

  it('refuses retry and fetch whole without changing the track', async () => {
    context = await createTestContext(
      {},
      { pangolin: new TestPangolinClient({ 'demo-user': UserRole.Demo }) }
    );
    const demo = seedAccount(database(), { pangolinUserId: 'demo-user' });
    const { playlistId } = seedPlaylist(database(), demo.accountId);
    const { trackId } = seedTrack(database(), {
      fileStatus: TrackFileStatus.Failed
    });
    associate(database(), playlistId, trackId);

    const retried = await post(
      `/api/v1/tracks/${trackId}/retry`,
      'demo-user',
      {}
    );
    const fetched = await post(
      `/api/v1/tracks/${trackId}/fetch-whole`,
      'demo-user',
      {}
    );
    const track = database()
      .db.select({ fileStatus: tracks.fileStatus })
      .from(tracks)
      .where(eq(tracks.id, trackId))
      .get();

    expect(retried.statusCode).toBe(403);
    expect(fetched.statusCode).toBe(403);
    expect(track?.fileStatus).toBe(TrackFileStatus.Failed);
  });
});
