import { randomUUID } from 'node:crypto';
import { access, chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { and, eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import {
  AssociationOrigin,
  FailureKind,
  PlaylistSchema,
  PlaylistSort,
  PlaylistSyncStatus,
  PlaylistTrackListSchema,
  PlaylistTracksPageSchema,
  PlaylistWithCountsSchema,
  ShareLevel,
  TrackFileStatus,
  TrackSourceStatus,
  UserRole,
  createPageSchema
} from '@playliberty/contracts';

import type { TestContext } from '../../../app/testing/createTestContext.js';
import { createTestContext } from '../../../app/testing/createTestContext.js';
import {
  TEST_SOURCE_ID,
  createFakeYoutube,
  testEntry,
  testSource
} from '../../../app/testing/fakeYoutube.js';
import {
  associate,
  seedAccount,
  seedPin,
  seedPlaylist,
  seedShare,
  seedTrack
} from '../../../app/testing/fixtures.js';
import { TestPangolinClient } from '../../../app/testing/testPangolin.js';

import type { DatabaseHandle } from '../../../platform/database/client.js';
import {
  playlistPins,
  playlists,
  shares,
  suppressions,
  tracks
} from '../../../platform/database/schema.js';
import { addAssociation, removeAssociation } from '../associationService.js';

const PageSchema = createPageSchema(PlaylistWithCountsSchema);
const PlaylistTrackPageSchema = PlaylistTracksPageSchema;

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

/* The statements a piece of work makes the driver prepare, recorded rather than
 * counted: a total shows whether the page grew, a filter the query shape. */
function recordStatements(database: DatabaseHandle): {
  statements: string[];
  stop(): void;
} {
  const sqlite = database.sqlite as unknown as {
    prepare: (sql: string) => unknown;
  };
  const original = sqlite.prepare;
  const statements: string[] = [];

  sqlite.prepare = function (sql: string): unknown {
    statements.push(sql);
    return original.call(this, sql);
  };

  return {
    statements,
    stop: (): void => {
      sqlite.prepare = original;
    }
  };
}

/* Associations are created through the service, the only path that maintains
 * the stored count; an inserted row would show 0 and prove nothing. */
function addTrackAt(
  database: DatabaseHandle,
  playlistId: string,
  trackId: string,
  position: number,
  origin: AssociationOrigin = AssociationOrigin.Remote
): void {
  const outcome = addAssociation(database, {
    playlistId,
    trackId,
    origin,
    position
  });

  expect(outcome).toBe('added');
}

function addTrack(
  database: DatabaseHandle,
  playlistId: string,
  trackId: string
): void {
  addTrackAt(database, playlistId, trackId, 0);
}

/* What the associations table holds, so a stored count can be checked. */
function countAssociations(
  database: DatabaseHandle,
  playlistId: string
): number {
  const row = database.db
    .select({ total: sql<number>`count(*)` })
    .from(sql`association`)
    .where(sql`playlist_id = ${playlistId}`)
    .get();

  return row?.total ?? 0;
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
      'remote-user-id': pangolinUserId
    }
  });
}

function patch(
  url: string,
  pangolinUserId: string,
  payload: Record<string, unknown>
) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.app.inject({
    method: 'PATCH',
    url,
    headers: {
      'remote-user': pangolinUserId,
      'remote-user-id': pangolinUserId,
      'x-playliberty-client': 'test'
    },
    payload
  });
}

function del(url: string, pangolinUserId: string) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.app.inject({
    method: 'DELETE',
    url,
    headers: {
      'remote-user': pangolinUserId,
      'remote-user-id': pangolinUserId,
      'x-playliberty-client': 'test'
    }
  });
}

function selectPlaylist(playlistId: string) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.database.db
    .select()
    .from(playlists)
    .where(eq(playlists.id, playlistId))
    .get();
}

async function fileExists(absolutePath: string): Promise<boolean> {
  return access(absolutePath).then(
    () => true,
    () => false
  );
}

function selectTrack(trackId: string) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.database.db
    .select()
    .from(tracks)
    .where(eq(tracks.id, trackId))
    .get();
}

function hasSuppression(playlistId: string, videoId: string): boolean {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return (
    context.database.db
      .select()
      .from(suppressions)
      .where(
        and(
          eq(suppressions.playlistId, playlistId),
          eq(suppressions.videoId, videoId)
        )
      )
      .get() !== undefined
  );
}

/* The pin rows one playlist holds, so a cascade or a second pin is held against
 * the table. */
function pinCount(playlistId: string): number {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  const row = context.database.db
    .select({ total: sql<number>`count(*)` })
    .from(playlistPins)
    .where(eq(playlistPins.playlistId, playlistId))
    .get();

  return row?.total ?? 0;
}

function selectPin(accountId: string, playlistId: string) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.database.db
    .select()
    .from(playlistPins)
    .where(
      and(
        eq(playlistPins.accountId, accountId),
        eq(playlistPins.playlistId, playlistId)
      )
    )
    .get();
}

describe('GET /playlists', () => {
  it('returns a page whose items parse against the contract', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      name: 'Evening',
      skipNonMusic: false
    });
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);

    const response = await get('/api/v1/playlists', owner.pangolinUserId);

    expect(response.statusCode).toBe(200);
    const page = PageSchema.parse(response.json());
    expect(page.total).toBe(1);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.name).toBe('Evening');
    expect(page.items[0]?.trackCount).toBe(2);
    expect(page.items[0]?.coverUpdatedAt).toBeNull();
    /* The library list carries the setting too, not just the single read. */
    expect(page.items[0]?.skipNonMusic).toBe(false);
  });

  it('reports a playlist with no associations as 0 rather than null', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    seedPlaylist(context.database, owner.accountId);

    const response = await get('/api/v1/playlists', owner.pangolinUserId);

    const page = PageSchema.parse(response.json());
    expect(page.items[0]?.trackCount).toBe(0);
    expect(page.items[0]?.trackCount).not.toBeNull();
  });

  it('counts associations whose track is unavailable or removed from the source', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, { fileStatus: TrackFileStatus.Unavailable })
        .trackId
    );
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, { sourceStatus: TrackSourceStatus.Removed })
        .trackId
    );
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, { fileStatus: TrackFileStatus.Pending })
        .trackId
    );

    const response = await get('/api/v1/playlists', owner.pangolinUserId);

    const page = PageSchema.parse(response.json());
    expect(page.items[0]?.trackCount).toBe(3);
  });

  it('counts pending tracks, because the count is a total and not a promise', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    for (let index = 0; index < 4; index += 1) {
      addTrack(
        context.database,
        playlistId,
        seedTrack(context.database, { fileStatus: TrackFileStatus.Pending })
          .trackId
      );
    }
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, { fileStatus: TrackFileStatus.Stored })
        .trackId
    );

    const response = await get('/api/v1/playlists', owner.pangolinUserId);

    const page = PageSchema.parse(response.json());
    expect(page.items[0]?.trackCount).toBe(5);
  });

  it('carries every playlist its own file-status counts, which the page does not narrow', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const mixed = seedPlaylist(context.database, owner.accountId, {
      name: 'Mixed',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    const whole = seedPlaylist(context.database, owner.accountId, {
      name: 'Whole',
      createdAt: '2026-09-02T10:00:00.000Z'
    });
    addTrack(
      context.database,
      mixed.playlistId,
      seedTrack(context.database).trackId
    );
    addTrack(
      context.database,
      mixed.playlistId,
      seedTrack(context.database).trackId
    );
    addTrack(
      context.database,
      mixed.playlistId,
      seedTrack(context.database, { fileStatus: TrackFileStatus.Failed })
        .trackId
    );
    addTrack(
      context.database,
      mixed.playlistId,
      seedTrack(context.database, { fileStatus: TrackFileStatus.Pending })
        .trackId
    );
    addTrack(
      context.database,
      whole.playlistId,
      seedTrack(context.database).trackId
    );

    /* One row at a time, so a count that followed the page would come up short.
     * The name order decides the pages: "Mixed" before "Whole". */
    const secondPage = PageSchema.parse(
      (
        await get('/api/v1/playlists?limit=1&offset=1', owner.pangolinUserId)
      ).json()
    );

    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.items[0]?.id).toBe(whole.playlistId);
    expect(secondPage.items[0]?.counts).toEqual({
      stored: 1,
      pending: 0,
      downloading: 0,
      failed: 0,
      unavailable: 0
    });

    const firstPage = PageSchema.parse(
      (
        await get('/api/v1/playlists?limit=1&offset=0', owner.pangolinUserId)
      ).json()
    );
    const listed = firstPage.items[0];

    expect(listed?.id).toBe(mixed.playlistId);
    expect(listed?.counts).toEqual({
      stored: 2,
      pending: 1,
      downloading: 0,
      failed: 1,
      unavailable: 0
    });
    /* The five buckets are the playlist's own count, the mark's sum. */
    expect(
      Object.values(listed?.counts ?? {}).reduce((sum, count) => sum + count, 0)
    ).toBe(listed?.trackCount);
  });

  it('carries every playlist its retained count, zero when nothing is retained', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const retained = seedPlaylist(context.database, owner.accountId, {
      name: 'Retained',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    const clear = seedPlaylist(context.database, owner.accountId, {
      name: 'Clear',
      createdAt: '2026-09-02T10:00:00.000Z'
    });
    addTrack(
      context.database,
      retained.playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Stored,
        sourceStatus: TrackSourceStatus.Removed
      }).trackId
    );
    addTrack(
      context.database,
      retained.playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Stored,
        sourceStatus: TrackSourceStatus.Removed
      }).trackId
    );
    /* Stored but still at the source: not retained. */
    addTrack(
      context.database,
      retained.playlistId,
      seedTrack(context.database).trackId
    );
    /* Never stored, so the retention promise does not cover it. */
    addTrack(
      context.database,
      clear.playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Failed,
        sourceStatus: TrackSourceStatus.Removed
      }).trackId
    );

    /* One page, so a figure filled per row would still come out right; the
     * statement-count test below proves the count is not a lookup per row. */
    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );
    const byId = new Map(page.items.map(item => [item.id, item]));

    expect(byId.get(retained.playlistId)?.remoteRemoved).toBe(2);
    expect(byId.get(clear.playlistId)?.remoteRemoved).toBe(0);
  });

  it('paginates with a stable order and a total that ignores the page', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    /* Seeded against the name order, so a page that came back in insertion
     * order would fail here rather than pass for the wrong reason. */
    for (const [index, name] of ['Charlie', 'Alpha', 'Bravo'].entries()) {
      seedPlaylist(context.database, owner.accountId, {
        name,
        createdAt: `2026-09-0${index + 1}T10:00:00.000Z`
      });
    }

    const firstPage = PageSchema.parse(
      (
        await get('/api/v1/playlists?limit=2&offset=0', owner.pangolinUserId)
      ).json()
    );
    const secondPage = PageSchema.parse(
      (
        await get('/api/v1/playlists?limit=2&offset=2', owner.pangolinUserId)
      ).json()
    );

    expect(firstPage.total).toBe(3);
    expect(secondPage.total).toBe(3);
    expect(firstPage.items.map(item => item.name)).toEqual(['Alpha', 'Bravo']);
    expect(secondPage.items.map(item => item.name)).toEqual(['Charlie']);
  });

  it("returns the account's pins first, then the rest, each group in name order", async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const pinnedLater = seedPlaylist(context.database, owner.accountId, {
      name: 'Night Drive',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    const pinnedEarlier = seedPlaylist(context.database, owner.accountId, {
      name: 'Afternoon Drive',
      createdAt: '2026-09-02T10:00:00.000Z'
    });
    seedPlaylist(context.database, owner.accountId, {
      name: 'Zebra',
      createdAt: '2026-09-04T10:00:00.000Z'
    });
    seedPlaylist(context.database, owner.accountId, {
      name: 'Antelope',
      createdAt: '2026-09-03T10:00:00.000Z'
    });
    /* Night Drive was pinned most recently and Zebra created most recently, so
     * either order fails: both groups are in name order, the pins first. */
    seedPin(context.database, owner.accountId, pinnedEarlier.playlistId, {
      pinnedAt: '2026-10-01T10:00:00.000Z'
    });
    seedPin(context.database, owner.accountId, pinnedLater.playlistId, {
      pinnedAt: '2026-10-02T10:00:00.000Z'
    });

    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );

    expect(page.items.map(item => item.name)).toEqual([
      'Afternoon Drive',
      'Night Drive',
      'Antelope',
      'Zebra'
    ]);
    /* The flag rides on every item, pinned or not, so the client groups on it
     * rather than sorting. */
    expect(page.items.map(item => item.pinned)).toEqual([
      true,
      true,
      false,
      false
    ]);
    // A pin moves a row within the page rather than adding one.
    expect(page.total).toBe(4);
  });

  it('leads the rest with a playlist whose first sync is still running', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const pinned = seedPlaylist(context.database, owner.accountId, {
      name: 'Pinned',
      createdAt: '2026-09-04T10:00:00.000Z'
    });
    seedPlaylist(context.database, owner.accountId, {
      name: 'Alpha',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    /* The first sync names the row after its source id; 'PL...' would sort in
     * the middle without the processing rank. */
    seedPlaylist(context.database, owner.accountId, {
      name: 'PLstillrunning',
      syncStatus: PlaylistSyncStatus.Syncing,
      createdAt: '2026-09-03T10:00:00.000Z'
    });
    seedPlaylist(context.database, owner.accountId, {
      name: 'Zebra',
      createdAt: '2026-09-02T10:00:00.000Z'
    });
    seedPin(context.database, owner.accountId, pinned.playlistId, {
      pinnedAt: '2026-10-01T10:00:00.000Z'
    });

    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );

    expect(page.items.map(item => item.name)).toEqual([
      'Pinned',
      'PLstillrunning',
      'Alpha',
      'Zebra'
    ]);
  });

  it('pages across the pins and the rest in the same order', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const pinned = seedPlaylist(context.database, owner.accountId, {
      name: 'Bravo',
      createdAt: '2026-09-02T10:00:00.000Z'
    });
    seedPlaylist(context.database, owner.accountId, {
      name: 'Alpha',
      createdAt: '2026-09-03T10:00:00.000Z'
    });
    seedPlaylist(context.database, owner.accountId, {
      name: 'Charlie',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    seedPin(context.database, owner.accountId, pinned.playlistId, {
      pinnedAt: '2026-10-01T10:00:00.000Z'
    });

    const firstPage = PageSchema.parse(
      (
        await get('/api/v1/playlists?limit=2&offset=0', owner.pangolinUserId)
      ).json()
    );
    const secondPage = PageSchema.parse(
      (
        await get('/api/v1/playlists?limit=2&offset=2', owner.pangolinUserId)
      ).json()
    );

    /* The pinned row leads whatever its name, and the rest stay in name order
     * across the page boundary. */
    expect(firstPage.items.map(item => item.name)).toEqual(['Bravo', 'Alpha']);
    expect(secondPage.items.map(item => item.name)).toEqual(['Charlie']);
  });

  it('lists a playlist shared to the account alongside the ones it owns', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    seedPlaylist(context.database, owner.accountId, {
      name: 'Mine',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    const { playlistId: sharedId } = seedPlaylist(
      context.database,
      owner.accountId,
      {
        name: 'Shared',
        createdAt: '2026-09-02T10:00:00.000Z'
      }
    );
    const stranger = seedAccount(context.database);
    seedShare(context.database, sharedId, stranger.accountId, {
      level: ShareLevel.Read
    });

    const page = PageSchema.parse(
      (await get('/api/v1/playlists', stranger.pangolinUserId)).json()
    );

    expect(page.total).toBe(1);
    expect(page.items[0]?.name).toBe('Shared');
    expect(page.items[0]?.ownerAccountId).toBe(owner.accountId);
  });

  it('does not list a playlist the account cannot see', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const page = PageSchema.parse(
      (await get('/api/v1/playlists', stranger.pangolinUserId)).json()
    );

    expect(page.total).toBe(0);
    expect(page.items).toEqual([]);
  });

  it('rejects a query string the page schema refuses', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);

    const response = await get(
      '/api/v1/playlists?limit=0&offset=0',
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      code: 'validation_failed',
      params: { path: 'limit' }
    });
  });
});

describe('GET /playlists/:id', () => {
  it('returns the playlist with its count', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      skipNonMusic: false
    });
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);

    const response = await get(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    const playlist = PlaylistSchema.parse(response.json());
    expect(playlist.id).toBe(playlistId);
    expect(playlist.trackCount).toBe(1);
    expect(playlist.coverUpdatedAt).toBeNull();
    /* The setting crosses the wire, so a client can show it. */
    expect(playlist.skipNonMusic).toBe(false);
  });

  it('agrees with the list route about the same playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);

    const read = PlaylistSchema.parse(
      (
        await get(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId)
      ).json()
    );
    const listed = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );

    expect(read.trackCount).toBe(
      listed.items.find(item => item.id === playlistId)?.trackCount
    );
  });

  it('answers 404 for a playlist that does not exist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);

    const response = await get(
      `/api/v1/playlists/${randomUUID()}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it('answers 404 rather than 403 for a playlist the account cannot see', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const response = await get(
      `/api/v1/playlists/${playlistId}`,
      stranger.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it('answers a denial and a vanished playlist with the same document', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const denied = await get(
      `/api/v1/playlists/${playlistId}`,
      stranger.pangolinUserId
    );
    const missing = await get(
      `/api/v1/playlists/${randomUUID()}`,
      stranger.pangolinUserId
    );

    expect(denied.body).toBe(missing.body);
  });

  it('returns a shared playlist to a collaborator', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    const response = await get(
      `/api/v1/playlists/${playlistId}`,
      reader.pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    expect(PlaylistSchema.parse(response.json()).trackCount).toBe(1);
  });
});

describe("the requesting account's access to a playlist", () => {
  it('tells the owner of an unshared playlist that it is theirs and that nobody else has it', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const playlist = PlaylistSchema.parse(
      (
        await get(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId)
      ).json()
    );

    // No shares: this playlist is the owner's alone.
    expect(playlist.access).toBe('owner');
    expect(playlist.hasShares).toBe(false);
  });

  it('tells the owner of a shared playlist that they still hold the keys', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    const playlist = PlaylistSchema.parse(
      (
        await get(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId)
      ).json()
    );

    // The header's padlock-and-arrow pair: reachable and distinct from
    // owner-and-not-shared.
    expect(playlist.access).toBe('owner');
    expect(playlist.hasShares).toBe(true);
  });

  it.each([ShareLevel.Read, ShareLevel.Write])(
    'reports a %s collaborator at that level, and never as the owner',
    async level => {
      context = await createTestContext();
      const owner = seedAccount(context.database);
      const { playlistId } = seedPlaylist(context.database, owner.accountId);
      const collaborator = seedAccount(context.database);
      seedShare(context.database, playlistId, collaborator.accountId, {
        level
      });

      const playlist = PlaylistSchema.parse(
        (
          await get(
            `/api/v1/playlists/${playlistId}`,
            collaborator.pangolinUserId
          )
        ).json()
      );

      // A playlist a collaborator holds is shared by definition, so hasShares
      // adds nothing; access distinguishes the two levels.
      expect(playlist.access).toBe(level);
      expect(playlist.access).not.toBe('owner');
      expect(playlist.hasShares).toBe(true);
    }
  );

  it('gives the owner and the collaborator different access to the same playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const writer = seedAccount(context.database);
    seedShare(context.database, playlistId, writer.accountId, {
      level: ShareLevel.Write
    });

    const asOwner = PlaylistSchema.parse(
      (
        await get(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId)
      ).json()
    );
    const asCollaborator = PlaylistSchema.parse(
      (
        await get(`/api/v1/playlists/${playlistId}`, writer.pangolinUserId)
      ).json()
    );

    // Same playlist and body, two answers: access is a property of the request,
    // not of the row.
    expect(asOwner.id).toBe(asCollaborator.id);
    expect(asOwner.access).toBe('owner');
    expect(asCollaborator.access).toBe(ShareLevel.Write);
    // And hasShares is the one that does not change with the asker.
    expect(asOwner.hasShares).toBe(asCollaborator.hasShares);
  });

  it('lists an owned playlist and a shared one with different access in one page', async () => {
    context = await createTestContext();
    // One account owning one playlist and holding a share on another: only a
    // page with both can catch access hardcoded to either.
    const reader = seedAccount(context.database);
    const other = seedAccount(context.database);
    seedPlaylist(context.database, reader.accountId, {
      name: 'Mine',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    const { playlistId: sharedId } = seedPlaylist(
      context.database,
      other.accountId,
      {
        name: 'Theirs',
        createdAt: '2026-09-02T10:00:00.000Z'
      }
    );
    seedShare(context.database, sharedId, reader.accountId, {
      level: ShareLevel.Read
    });

    const page = PageSchema.parse(
      (await get('/api/v1/playlists', reader.pangolinUserId)).json()
    );

    // This stops access being hardcoded to owner on the list route: visibleTo
    // returns owned or shared, so a page holds both.
    expect(page.items.map(item => [item.name, item.access])).toEqual([
      ['Mine', 'owner'],
      ['Theirs', ShareLevel.Read]
    ]);
    // The two fields are not one fact twice: access differs between the rows
    // while hasShares is true for one and false for the other.
    expect(page.items.map(item => item.hasShares)).toEqual([false, true]);
  });

  it('answers 404 for a playlist neither owned nor shared, and says nothing about shares', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const response = await get(
      `/api/v1/playlists/${playlistId}`,
      stranger.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body).toMatchObject({ code: 'playlist_not_found' });
    // The disclosure is that the playlist is not there; naming whether it is
    // shared, or who holds it, would confirm it exists.
    expect(JSON.stringify(body)).not.toContain('access');
    expect(JSON.stringify(body)).not.toContain('hasShares');
  });

  it('prepares the same number of statements for a page of one and a page of six', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    seedPlaylist(context.database, owner.accountId);

    const recordingOneRow = recordStatements(context.database);
    const oneRow = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );
    recordingOneRow.stop();

    for (let index = 0; index < 5; index += 1) {
      seedPlaylist(context.database, owner.accountId);
    }
    const recordingSixRows = recordStatements(context.database);
    const sixRows = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );
    recordingSixRows.stop();

    // The page really did grow, or the equality below would be free.
    expect(oneRow.items).toHaveLength(1);
    expect(sixRows.items).toHaveLength(6);

    // The whole of "no N+1", asserted without reading SQL: a per-row lookup
    // adds a statement per playlist, so a six-row page fails.
    expect(recordingSixRows.statements.length).toBe(
      recordingOneRow.statements.length
    );
  });

  it('omits a visible playlist whose access did not resolve, rather than reporting it as owned', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    seedPlaylist(context.database, owner.accountId);

    /* The visible query still answers the row; the access resolver is forced to
     * miss it, the drift the projection must fail closed on. */
    const sqlite = context.database.sqlite as unknown as {
      prepare: (sql: string) => unknown;
    };
    const original = sqlite.prepare;
    sqlite.prepare = function (sql: string): unknown {
      if (sql.includes('as playlist_id')) {
        return { all: () => [] };
      }

      return original.call(this, sql);
    };

    try {
      const page = PageSchema.parse(
        (await get('/api/v1/playlists', owner.pangolinUserId)).json()
      );

      expect(page.items).toEqual([]);
    } finally {
      sqlite.prepare = original;
    }
  });
});

describe('the stored track count', () => {
  it('matches the number of association rows after adds and removes', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: first } = seedTrack(context.database);
    const { trackId: second } = seedTrack(context.database);

    addTrack(context.database, playlistId, first);
    addTrack(context.database, playlistId, second);
    removeAssociation(context.database, { playlistId, trackId: first });

    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );

    expect(page.items[0]?.trackCount).toBe(
      countAssociations(context.database, playlistId)
    );
    expect(page.items[0]?.trackCount).toBe(1);
  });

  it('does not count an association that is already there twice', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId } = seedTrack(context.database);
    addTrack(context.database, playlistId, trackId);

    const repeat = addAssociation(context.database, {
      playlistId,
      trackId,
      origin: AssociationOrigin.Manual,
      position: 1
    });

    expect(repeat).toBe('already_present');
    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );
    expect(page.items[0]?.trackCount).toBe(1);
  });

  it('does not go below zero when a track is removed twice', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId } = seedTrack(context.database);
    addTrack(context.database, playlistId, trackId);

    const first = removeAssociation(context.database, { playlistId, trackId });
    const second = removeAssociation(context.database, { playlistId, trackId });

    expect(first).toBe('removed');
    expect(second).toBe('absent');
    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );
    expect(page.items[0]?.trackCount).toBe(0);
  });

  it('keeps two playlists counts independent', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId: first } = seedPlaylist(
      context.database,
      owner.accountId,
      {
        name: 'First',
        createdAt: '2026-09-02T10:00:00.000Z'
      }
    );
    const { playlistId: second } = seedPlaylist(
      context.database,
      owner.accountId,
      {
        name: 'Second',
        createdAt: '2026-09-01T10:00:00.000Z'
      }
    );
    addTrack(context.database, first, seedTrack(context.database).trackId);
    addTrack(context.database, first, seedTrack(context.database).trackId);
    addTrack(context.database, first, seedTrack(context.database).trackId);
    addTrack(context.database, second, seedTrack(context.database).trackId);

    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );

    expect(page.items.map(item => [item.name, item.trackCount])).toEqual([
      ['First', 3],
      ['Second', 1]
    ]);
  });
});

describe('GET /playlists/:id/tracks', () => {
  it('returns the associations in position order, each with its origin and position', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: third } = seedTrack(context.database);
    const { trackId: first } = seedTrack(context.database, {
      skipNonMusic: false
    });
    const { trackId: second } = seedTrack(context.database);

    // Inserted out of position order, so an implementation that returned
    // insertion order would fail here.
    addTrackAt(
      context.database,
      playlistId,
      third,
      3,
      AssociationOrigin.Manual
    );
    addTrackAt(context.database, playlistId, first, 0);
    addTrackAt(context.database, playlistId, second, 1);

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    const page = PlaylistTrackPageSchema.parse(response.json());
    expect(page.total).toBe(3);
    expect(page.items.map(item => item.track.id)).toEqual([
      first,
      second,
      third
    ]);
    expect(page.items.map(item => item.position)).toEqual([0, 1, 3]);
    expect(page.items.map(item => item.origin)).toEqual([
      AssociationOrigin.Remote,
      AssociationOrigin.Remote,
      AssociationOrigin.Manual
    ]);
    /* The recorded policy crosses the wire, so a client can show why a track is
     * full length. */
    expect(page.items[0]?.track.skipNonMusic).toBe(false);
    expect(page.items[1]?.track.skipNonMusic).toBe(true);
  });

  it('never returns a track the playlist does not associate', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { playlistId: otherId } = seedPlaylist(
      context.database,
      owner.accountId
    );
    const { trackId: mine } = seedTrack(context.database);
    const { trackId: theirs } = seedTrack(context.database);
    addTrack(context.database, playlistId, mine);
    addTrack(context.database, otherId, theirs);

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    expect(page.items.map(item => item.track.id)).toEqual([mine]);
    expect(page.total).toBe(1);
  });

  it('returns a track held by two playlists once', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId: first } = seedPlaylist(
      context.database,
      owner.accountId
    );
    const { playlistId: second } = seedPlaylist(
      context.database,
      owner.accountId
    );
    const { trackId: shared } = seedTrack(context.database);
    addTrack(context.database, first, shared);
    addTrack(context.database, second, shared);

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(`/api/v1/playlists/${first}/tracks`, owner.pangolinUserId)
      ).json()
    );

    expect(page.items.map(item => item.track.id)).toEqual([shared]);
    expect(page.total).toBe(1);
  });

  it('returns associations that share a position in the same order across two calls', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: firstInserted } = seedTrack(context.database);
    const { trackId: secondInserted } = seedTrack(context.database);
    // Position is assigned by the writers, so two associations in one run can
    // share it; insertion order is the tiebreak.
    addTrackAt(context.database, playlistId, firstInserted, 5);
    addTrackAt(context.database, playlistId, secondInserted, 5);

    const url = `/api/v1/playlists/${playlistId}/tracks`;
    const firstPage = PlaylistTrackPageSchema.parse(
      (await get(url, owner.pangolinUserId)).json()
    );
    const secondPage = PlaylistTrackPageSchema.parse(
      (await get(url, owner.pangolinUserId)).json()
    );

    expect(firstPage.items.map(item => item.track.id)).toEqual([
      firstInserted,
      secondInserted
    ]);
    expect(secondPage.items.map(item => item.track.id)).toEqual(
      firstPage.items.map(item => item.track.id)
    );
  });

  it('answers a playlist with no associations as an empty page, not an error', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    const page = PlaylistTrackPageSchema.parse(response.json());
    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
  });

  it('answers 404 rather than 403 for a playlist the account cannot see', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      stranger.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it('answers 404 for a playlist that does not exist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);

    const response = await get(
      `/api/v1/playlists/${randomUUID()}/tracks`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it('returns the requested window with the true total and a short last page', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    for (let index = 0; index < 5; index += 1) {
      addTrackAt(
        context.database,
        playlistId,
        seedTrack(context.database).trackId,
        index
      );
    }

    const firstPage = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks?limit=2&offset=0`,
          owner.pangolinUserId
        )
      ).json()
    );
    const lastPage = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks?limit=2&offset=4`,
          owner.pangolinUserId
        )
      ).json()
    );

    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.total).toBe(5);
    expect(lastPage.items).toHaveLength(1);
    expect(lastPage.total).toBe(5);
  });

  it('changes nothing when it reads', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);

    const before = countAssociations(context.database, playlistId);
    const recording = recordStatements(context.database);
    await get(`/api/v1/playlists/${playlistId}/tracks`, owner.pangolinUserId);
    recording.stop();

    // The route reads state and writes none: the identity hook upserts the
    // account, but nothing touches the playlist's own tables.
    const writes = recording.statements.filter(
      statement =>
        /^\s*(insert|update|delete)\b/i.test(statement) &&
        /"(association|playlist|track)"/i.test(statement)
    );
    expect(writes).toEqual([]);
    expect(countAssociations(context.database, playlistId)).toBe(before);
  });

  it('rejects a query string the page schema refuses', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks?limit=0`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'validation_failed' });
  });

  it.each([ShareLevel.Read, ShareLevel.Write])(
    'returns the playlist to a %s collaborator',
    async level => {
      context = await createTestContext();
      const owner = seedAccount(context.database);
      const { playlistId } = seedPlaylist(context.database, owner.accountId);
      addTrack(
        context.database,
        playlistId,
        seedTrack(context.database).trackId
      );
      const collaborator = seedAccount(context.database);
      seedShare(context.database, playlistId, collaborator.accountId, {
        level
      });

      const response = await get(
        `/api/v1/playlists/${playlistId}/tracks`,
        collaborator.pangolinUserId
      );

      expect(response.statusCode).toBe(200);
      const page = PlaylistTrackPageSchema.parse(response.json());
      expect(page.items).toHaveLength(1);
      expect(page.total).toBe(1);
    }
  );

  it('answers 404 after a share is revoked, the same as never having had one', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);
    const collaborator = seedAccount(context.database);
    seedShare(context.database, playlistId, collaborator.accountId, {
      level: ShareLevel.Read
    });

    const before = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      collaborator.pangolinUserId
    );
    expect(before.statusCode).toBe(200);

    context.database.db
      .delete(shares)
      .where(sql`playlist_id = ${playlistId}`)
      .run();

    const after = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      collaborator.pangolinUserId
    );

    expect(after.statusCode).toBe(404);
    expect(after.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it.each([
    TrackFileStatus.Pending,
    TrackFileStatus.Downloading,
    TrackFileStatus.Stored,
    TrackFileStatus.Failed,
    TrackFileStatus.Unavailable
  ])('returns a track in the %s file state', async fileStatus => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, { fileStatus }).trackId
    );

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    expect(page.items[0]?.track.fileStatus).toBe(fileStatus);
  });

  it.each([TrackSourceStatus.Available, TrackSourceStatus.Removed])(
    'returns a track in the %s source state',
    async sourceStatus => {
      context = await createTestContext();
      const owner = seedAccount(context.database);
      const { playlistId } = seedPlaylist(context.database, owner.accountId);
      addTrack(
        context.database,
        playlistId,
        seedTrack(context.database, { sourceStatus }).trackId
      );

      const page = PlaylistTrackPageSchema.parse(
        (
          await get(
            `/api/v1/playlists/${playlistId}/tracks`,
            owner.pangolinUserId
          )
        ).json()
      );

      expect(page.items[0]?.track.sourceStatus).toBe(sourceStatus);
    }
  );

  it('returns a failed track with its reason', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Failed,
        failureKind: FailureKind.Unknown,
        failureReason: 'yt-dlp exited with code 1'
      }).trackId
    );

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    expect(page.items[0]?.track.fileStatus).toBe(TrackFileStatus.Failed);
    expect(page.items[0]?.track.failureKind).toBe(FailureKind.Unknown);
    expect(page.items[0]?.track.failureReason).toBe(
      'yt-dlp exited with code 1'
    );
  });

  it('returns a failure reason as stored, however long', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const reason = `the download failed while fetching the stream: ${'x'.repeat(300)}`;
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Failed,
        failureReason: reason
      }).trackId
    );

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    // Not truncated here: the row bounds a long reason, and this route returns
    // what the download wrote.
    expect(page.items[0]?.track.failureReason).toBe(reason);
  });

  it('returns a null thumbnail and a null duration as nulls, not absent keys', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(
      context.database,
      playlistId,
      seedTrack(context.database, {
        thumbnailPath: null,
        durationSeconds: null
      }).trackId
    );

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    const track = page.items[0]?.track;
    expect(track?.thumbnailPath).toBeNull();
    expect(track?.durationSeconds).toBeNull();
  });
});

/* The state filter is a query parameter, so it narrows the page and its total,
 * never the counts: a count is what is available to filter to. */
describe('the state filter and the counts', () => {
  it('narrows the page and its total to the state asked for', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: stored } = seedTrack(context.database);
    const { trackId: failed } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Failed
    });

    addTrackAt(context.database, playlistId, stored, 0);
    addTrackAt(context.database, playlistId, failed, 1);

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks?state=failed`,
          owner.pangolinUserId
        )
      ).json()
    );

    expect(page.items.map(item => item.track.id)).toEqual([failed]);
    expect(page.items.map(item => item.track.fileStatus)).toEqual([
      TrackFileStatus.Failed
    ]);
    // The total is the filtered total, so the paging walk stops at the rows the
    // filter kept.
    expect(page.total).toBe(1);
  });

  it('returns every state when none is asked for', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: stored } = seedTrack(context.database);
    const { trackId: failed } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Failed
    });
    const { trackId: pending } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Pending
    });

    addTrackAt(context.database, playlistId, stored, 0);
    addTrackAt(context.database, playlistId, failed, 1);
    addTrackAt(context.database, playlistId, pending, 2);

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    expect(page.items.map(item => item.track.id)).toEqual([
      stored,
      failed,
      pending
    ]);
    expect(page.total).toBe(3);
  });

  it('counts the whole playlist and does not follow the filter', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database).trackId,
      0
    );
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database).trackId,
      1
    );
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database, { fileStatus: TrackFileStatus.Failed })
        .trackId,
      2
    );

    const unfiltered = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );
    const filtered = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks?state=failed`,
          owner.pangolinUserId
        )
      ).json()
    );

    const counts = {
      stored: 2,
      pending: 0,
      downloading: 0,
      failed: 1,
      unavailable: 0
    };

    expect(unfiltered.counts).toEqual(counts);
    // Same counts under the filter: a count is what is available to filter to,
    // not the rows kept.
    expect(filtered.counts).toEqual(counts);
    expect(unfiltered.total).toBe(3);
    expect(filtered.total).toBe(1);
  });

  it('counts a stored track whose source removed it as stored', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Stored,
        sourceStatus: TrackSourceStatus.Removed
      }).trackId,
      0
    );

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    // The source status is an overlay, not a bucket: the five counts are file
    // states, so a removed-but-stored track is a stored track here.
    expect(page.counts.stored).toBe(1);
    expect(page.counts.unavailable).toBe(0);
  });

  it('counts the stored tracks whose source removed them beside the buckets', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Stored,
        sourceStatus: TrackSourceStatus.Removed
      }).trackId,
      0
    );
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database).trackId,
      1
    );
    /* Never stored, so the retention promise does not cover it. */
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Failed,
        sourceStatus: TrackSourceStatus.Removed
      }).trackId,
      2
    );
    addTrackAt(
      context.database,
      playlistId,
      seedTrack(context.database, {
        fileStatus: TrackFileStatus.Unavailable,
        sourceStatus: TrackSourceStatus.Removed
      }).trackId,
      3
    );

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks`,
          owner.pangolinUserId
        )
      ).json()
    );

    /* The promise is stored plus removed; a removed source that was never
     * stored is the Unavailable bucket's news, not this figure. */
    expect(page.remoteRemoved).toBe(1);
    /* The five buckets still sum to the playlist's size, so the figure above is
     * a subset of stored and not a sixth bucket. */
    expect(
      Object.values(page.counts).reduce((sum, count) => sum + count, 0)
    ).toBe(4);
  });

  it('narrows to the stored tracks whose source removed them and totals that figure', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: retained } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Removed
    });
    const { trackId: retainedSecond } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Removed
    });
    /* Stored but still at the source: not this view. */
    const { trackId: available } = seedTrack(context.database);
    /* Removed but never stored: the loss is the Unavailable row's news. */
    const { trackId: failed } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Failed,
      sourceStatus: TrackSourceStatus.Removed
    });
    const { trackId: unavailable } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Unavailable,
      sourceStatus: TrackSourceStatus.Removed
    });

    addTrackAt(context.database, playlistId, retained, 0);
    addTrackAt(context.database, playlistId, retainedSecond, 1);
    addTrackAt(context.database, playlistId, available, 2);
    addTrackAt(context.database, playlistId, failed, 3);
    addTrackAt(context.database, playlistId, unavailable, 4);

    const page = PlaylistTrackPageSchema.parse(
      (
        await get(
          `/api/v1/playlists/${playlistId}/tracks?state=remoteRemoved`,
          owner.pangolinUserId
        )
      ).json()
    );

    expect(page.items.map(item => item.track.id)).toEqual([
      retained,
      retainedSecond
    ]);
    // The total is the retained figure the page already reports.
    expect(page.total).toBe(2);
    expect(page.remoteRemoved).toBe(2);
    // The five buckets do not follow the filter, and still sum the playlist.
    expect(page.counts).toEqual({
      stored: 3,
      pending: 0,
      downloading: 0,
      failed: 1,
      unavailable: 1
    });
    expect(
      Object.values(page.counts).reduce((sum, count) => sum + count, 0)
    ).toBe(5);

    const playlistRead = PlaylistSchema.parse(
      (
        await get(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId)
      ).json()
    );
    expect(
      Object.values(page.counts).reduce((sum, count) => sum + count, 0)
    ).toBe(playlistRead.trackCount);
  });

  it('refuses a state it does not know', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks?state=broken`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'validation_failed' });
  });
});

describe('GET /playlists/:id/queue', () => {
  it('returns every association in position order, whatever its file status', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: third } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Failed
    });
    const { trackId: first } = seedTrack(context.database);
    const { trackId: second } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Pending
    });

    // Inserted out of position order, so insertion order would fail here.
    addTrackAt(context.database, playlistId, third, 3);
    addTrackAt(context.database, playlistId, first, 0);
    addTrackAt(context.database, playlistId, second, 1);

    const response = await get(
      `/api/v1/playlists/${playlistId}/queue`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    const list = PlaylistTrackListSchema.parse(response.json());
    // Every status is returned, not only the playable ones: the client's
    // `buildQueue` is the one place the playability rule lives.
    expect(list.items.map(item => item.track.id)).toEqual([
      first,
      second,
      third
    ]);
    expect(list.items.map(item => item.track.fileStatus)).toEqual([
      TrackFileStatus.Stored,
      TrackFileStatus.Pending,
      TrackFileStatus.Failed
    ]);
    expect(list.items.map(item => item.position)).toEqual([0, 1, 3]);
  });

  it('answers a playlist with no associations as an empty list, not an error', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await get(
      `/api/v1/playlists/${playlistId}/queue`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(200);
    expect(PlaylistTrackListSchema.parse(response.json()).items).toEqual([]);
  });

  it('answers 404 rather than 403 for a playlist the account cannot see', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const response = await get(
      `/api/v1/playlists/${playlistId}/queue`,
      stranger.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it('answers 404 for a playlist that does not exist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);

    const response = await get(
      `/api/v1/playlists/${randomUUID()}/queue`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it.each([ShareLevel.Read, ShareLevel.Write])(
    'returns the whole list to a %s collaborator',
    async level => {
      context = await createTestContext();
      const owner = seedAccount(context.database);
      const { playlistId } = seedPlaylist(context.database, owner.accountId);
      addTrack(
        context.database,
        playlistId,
        seedTrack(context.database).trackId
      );
      const collaborator = seedAccount(context.database);
      seedShare(context.database, playlistId, collaborator.accountId, {
        level
      });

      const response = await get(
        `/api/v1/playlists/${playlistId}/queue`,
        collaborator.pangolinUserId
      );

      expect(response.statusCode).toBe(200);
      expect(PlaylistTrackListSchema.parse(response.json()).items).toHaveLength(
        1
      );
    }
  );
});

/*
 * The order a playlist's tracks are read in: the dates are explicit, so two
 * added in one instant share a timestamp and position is the tiebreak.
 */
describe("the order a playlist's tracks are read in", () => {
  const EARLY = '2026-01-01T00:00:00.000Z';
  const MIDDLE = '2026-06-01T00:00:00.000Z';
  const LATE = '2026-12-01T00:00:00.000Z';

  function seedOutOfPositionOrder(
    database: DatabaseHandle,
    playlistId: string
  ): { first: string; second: string; third: string } {
    const { trackId: first } = seedTrack(database);
    const { trackId: second } = seedTrack(database);
    const { trackId: third } = seedTrack(database);

    // Inserted out of position order, so insertion order fails a date sort.
    associate(database, playlistId, third, { position: 3, addedAt: MIDDLE });
    associate(database, playlistId, first, { position: 0, addedAt: LATE });
    associate(database, playlistId, second, { position: 1, addedAt: EARLY });

    return { first, second, third };
  }

  it('reads newest first once that sort is saved', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const order = seedOutOfPositionOrder(context.database, playlistId);

    await patch(`/api/v1/playlists/${playlistId}/sort`, owner.pangolinUserId, {
      sort: PlaylistSort.NewestFirst
    });

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      owner.pangolinUserId
    );

    expect(
      PlaylistTrackPageSchema.parse(response.json()).items.map(
        item => item.track.id
      )
    ).toEqual([order.first, order.third, order.second]);
  });

  it('reads oldest first once that sort is saved', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const order = seedOutOfPositionOrder(context.database, playlistId);

    await patch(`/api/v1/playlists/${playlistId}/sort`, owner.pangolinUserId, {
      sort: PlaylistSort.OldestFirst
    });

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      owner.pangolinUserId
    );

    expect(
      PlaylistTrackPageSchema.parse(response.json()).items.map(
        item => item.track.id
      )
    ).toEqual([order.second, order.third, order.first]);
  });

  it("breaks a tie by the playlist's own position", async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      sort: PlaylistSort.NewestFirst
    });
    const { trackId: first } = seedTrack(context.database);
    const { trackId: second } = seedTrack(context.database);

    // One instant, so only the position can order them.
    associate(context.database, playlistId, second, {
      position: 1,
      addedAt: EARLY
    });
    associate(context.database, playlistId, first, {
      position: 0,
      addedAt: EARLY
    });

    const response = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      owner.pangolinUserId
    );

    expect(
      PlaylistTrackPageSchema.parse(response.json()).items.map(
        item => item.track.id
      )
    ).toEqual([first, second]);
  });

  it('answers the queue in the same order as the list', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      sort: PlaylistSort.OldestFirst
    });
    seedOutOfPositionOrder(context.database, playlistId);

    const list = await get(
      `/api/v1/playlists/${playlistId}/tracks`,
      owner.pangolinUserId
    );
    const queue = await get(
      `/api/v1/playlists/${playlistId}/queue`,
      owner.pangolinUserId
    );

    const listIds = PlaylistTrackPageSchema.parse(list.json()).items.map(
      item => item.track.id
    );
    const queueIds = PlaylistTrackListSchema.parse(queue.json()).items.map(
      item => item.track.id
    );

    expect(queueIds).toEqual(listIds);
  });
});

describe('PATCH /playlists/:id', () => {
  it('renames as the owner and stores the trimmed name', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      name: 'Before'
    });

    const response = await patch(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId,
      { name: '  Evening Jazz  ' }
    );

    expect(response.statusCode).toBe(200);
    expect(PlaylistSchema.parse(response.json()).name).toBe('Evening Jazz');
    expect(
      context.database.db
        .select()
        .from(playlists)
        .where(eq(playlists.id, playlistId))
        .get()?.name
    ).toBe('Evening Jazz');
  });

  it('refuses a name that is empty after trimming and leaves the playlist alone', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      name: 'Kept'
    });

    const response = await patch(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId,
      { name: '   ' }
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'validation_failed' });
    expect(
      context.database.db
        .select()
        .from(playlists)
        .where(eq(playlists.id, playlistId))
        .get()?.name
    ).toBe('Kept');
  });

  it('refuses a name longer than two hundred characters', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await patch(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId,
      { name: 'x'.repeat(201) }
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'validation_failed' });
  });

  it('answers 404 for a write collaborator, a read collaborator, a stranger and a missing playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      name: 'Kept'
    });
    const writer = seedAccount(context.database);
    seedShare(context.database, playlistId, writer.accountId, {
      level: ShareLevel.Write
    });
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });
    const stranger = seedAccount(context.database);

    const attempts: [string, string][] = [
      [playlistId, writer.pangolinUserId],
      [playlistId, reader.pangolinUserId],
      [playlistId, stranger.pangolinUserId],
      [randomUUID(), owner.pangolinUserId]
    ];

    for (const [targetId, pangolinUserId] of attempts) {
      const response = await patch(
        `/api/v1/playlists/${targetId}`,
        pangolinUserId,
        { name: 'Renamed' }
      );

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
    }

    expect(
      context.database.db
        .select()
        .from(playlists)
        .where(eq(playlists.id, playlistId))
        .get()?.name
    ).toBe('Kept');
  });

  it('changes the name and the updated timestamp and nothing else', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      name: 'Before',
      sourceUrl: 'https://www.youtube.com/playlist?list=PL1234567890abcdef',
      lastSyncedAt: '2020-06-01T00:00:00.000Z',
      syncStatus: PlaylistSyncStatus.Error,
      skipNonMusic: false
    });
    context.database.db
      .update(playlists)
      .set({ updatedAt: '2020-01-01T00:00:00.000Z' })
      .where(eq(playlists.id, playlistId))
      .run();
    const before = context.database.db
      .select()
      .from(playlists)
      .where(eq(playlists.id, playlistId))
      .get();

    await patch(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId, {
      name: 'After'
    });

    const after = context.database.db
      .select()
      .from(playlists)
      .where(eq(playlists.id, playlistId))
      .get();

    expect(after?.name).toBe('After');
    expect(after?.updatedAt).not.toBe(before?.updatedAt);
    expect(after?.sourceUrl).toBe(before?.sourceUrl);
    expect(after?.lastSyncedAt).toBe(before?.lastSyncedAt);
    expect(after?.syncStatus).toBe(before?.syncStatus);
    /* Renaming cannot change the setting; only the skip-non-music route can. */
    expect(after?.skipNonMusic).toBe(false);
  });

  it('names the first association as the cover', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: first } = seedTrack(context.database);
    const { trackId: second } = seedTrack(context.database);
    addAssociation(context.database, {
      playlistId,
      trackId: second,
      origin: AssociationOrigin.Remote,
      position: 1
    });
    addAssociation(context.database, {
      playlistId,
      trackId: first,
      origin: AssociationOrigin.Remote,
      position: 0
    });

    const response = await get(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId
    );

    /* The cover is the first track by position, not the last one added. */
    expect(PlaylistSchema.parse(response.json()).coverTrackId).toBe(first);
  });

  it('answers the same cover from the detail and the page when two associations share the lowest position', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId: first } = seedTrack(context.database);
    const { trackId: second } = seedTrack(context.database);
    associate(context.database, playlistId, first, { position: 0 });
    associate(context.database, playlistId, second, { position: 0 });

    const detail = PlaylistSchema.parse(
      (
        await get(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId)
      ).json()
    );
    const page = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );

    /* The tie resolves by rowid, so the association written first is the cover
     * and both reads answer the same id. */
    expect(detail.coverTrackId).toBe(first);
    expect(page.items[0]?.coverTrackId).toBe(first);
  });
});

describe('PATCH /playlists/:id/skip-non-music', () => {
  it('flips the setting for the owner and returns the playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      skipNonMusic: true
    });

    const response = await patch(
      `/api/v1/playlists/${playlistId}/skip-non-music`,
      owner.pangolinUserId,
      { skipNonMusic: false }
    );

    expect(response.statusCode).toBe(200);
    expect(PlaylistSchema.parse(response.json()).skipNonMusic).toBe(false);
    expect(
      context.database.db
        .select()
        .from(playlists)
        .where(eq(playlists.id, playlistId))
        .get()?.skipNonMusic
    ).toBe(false);
  });

  it('lets a write collaborator change it and refuses a read collaborator', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      skipNonMusic: true
    });
    const writer = seedAccount(context.database);
    seedShare(context.database, playlistId, writer.accountId, {
      level: ShareLevel.Write
    });
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    const writerResponse = await patch(
      `/api/v1/playlists/${playlistId}/skip-non-music`,
      writer.pangolinUserId,
      { skipNonMusic: false }
    );
    expect(writerResponse.statusCode).toBe(200);

    const readerResponse = await patch(
      `/api/v1/playlists/${playlistId}/skip-non-music`,
      reader.pangolinUserId,
      { skipNonMusic: true }
    );
    expect(readerResponse.statusCode).toBe(404);
    expect(readerResponse.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it('answers 404 for a stranger and a missing playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const attempts: [string, string][] = [
      [playlistId, stranger.pangolinUserId],
      [randomUUID(), owner.pangolinUserId]
    ];

    for (const [targetId, pangolinUserId] of attempts) {
      const response = await patch(
        `/api/v1/playlists/${targetId}/skip-non-music`,
        pangolinUserId,
        { skipNonMusic: false }
      );

      expect(response.statusCode).toBe(404);
    }
  });

  it('refuses a body that is not a boolean', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await patch(
      `/api/v1/playlists/${playlistId}/skip-non-music`,
      owner.pangolinUserId,
      { skipNonMusic: 'yes' }
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'validation_failed' });
  });

  it('does not change a track that was already created', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      skipNonMusic: true
    });
    // The track snapshotted the setting it was born with.
    const { trackId } = seedTrack(context.database, { skipNonMusic: false });
    addTrack(context.database, playlistId, trackId);

    await patch(
      `/api/v1/playlists/${playlistId}/skip-non-music`,
      owner.pangolinUserId,
      { skipNonMusic: true }
    );

    expect(
      context.database.db
        .select()
        .from(tracks)
        .where(eq(tracks.id, trackId))
        .get()?.skipNonMusic
    ).toBe(false);
  });
});

describe('PATCH /playlists/:id/sort', () => {
  it('saves the sort for the owner and returns the playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await patch(
      `/api/v1/playlists/${playlistId}/sort`,
      owner.pangolinUserId,
      { sort: PlaylistSort.NewestFirst }
    );

    expect(response.statusCode).toBe(200);
    expect(PlaylistSchema.parse(response.json()).sort).toBe(
      PlaylistSort.NewestFirst
    );
    expect(selectPlaylist(playlistId)?.sort).toBe(PlaylistSort.NewestFirst);
  });

  it("stores the playlist's own order as the absence", async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      sort: PlaylistSort.NewestFirst
    });

    const response = await patch(
      `/api/v1/playlists/${playlistId}/sort`,
      owner.pangolinUserId,
      { sort: PlaylistSort.Playlist }
    );

    expect(PlaylistSchema.parse(response.json()).sort).toBe(
      PlaylistSort.Playlist
    );
    expect(selectPlaylist(playlistId)?.sort).toBeNull();
  });

  it('lets a write collaborator change it and refuses a read collaborator', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const writer = seedAccount(context.database);
    seedShare(context.database, playlistId, writer.accountId, {
      level: ShareLevel.Write
    });
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    const writerResponse = await patch(
      `/api/v1/playlists/${playlistId}/sort`,
      writer.pangolinUserId,
      { sort: PlaylistSort.OldestFirst }
    );
    expect(writerResponse.statusCode).toBe(200);

    const readerResponse = await patch(
      `/api/v1/playlists/${playlistId}/sort`,
      reader.pangolinUserId,
      { sort: PlaylistSort.NewestFirst }
    );
    expect(readerResponse.statusCode).toBe(404);
    expect(readerResponse.json()).toMatchObject({ code: 'playlist_not_found' });
  });

  it('answers 404 for a stranger and a missing playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const attempts: [string, string][] = [
      [playlistId, stranger.pangolinUserId],
      [randomUUID(), owner.pangolinUserId]
    ];

    for (const [targetId, pangolinUserId] of attempts) {
      const response = await patch(
        `/api/v1/playlists/${targetId}/sort`,
        pangolinUserId,
        { sort: PlaylistSort.NewestFirst }
      );

      expect(response.statusCode).toBe(404);
    }
  });

  it('refuses a value that is not a known sort', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await patch(
      `/api/v1/playlists/${playlistId}/sort`,
      owner.pangolinUserId,
      { sort: 'alphabetical' }
    );

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'validation_failed' });
  });
});

/*
 * The pin is the account's own placement, so the check is the read need: a read
 * collaborator may pin, and one account's pin never moves another's gallery.
 */
describe('PATCH /playlists/:id/pin', () => {
  it('pins for the account and returns the playlist flagged', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const response = await patch(
      `/api/v1/playlists/${playlistId}/pin`,
      owner.pangolinUserId,
      { pinned: true }
    );

    expect(response.statusCode).toBe(200);
    expect(PlaylistSchema.parse(response.json()).pinned).toBe(true);
    expect(selectPin(owner.accountId, playlistId)?.playlistId).toBe(playlistId);
  });

  it('lets a read collaborator pin and unpin a playlist it can only read', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    const pinned = await patch(
      `/api/v1/playlists/${playlistId}/pin`,
      reader.pangolinUserId,
      { pinned: true }
    );
    expect(pinned.statusCode).toBe(200);
    expect(PlaylistSchema.parse(pinned.json()).pinned).toBe(true);

    const unpinned = await patch(
      `/api/v1/playlists/${playlistId}/pin`,
      reader.pangolinUserId,
      { pinned: false }
    );
    expect(unpinned.statusCode).toBe(200);
    expect(PlaylistSchema.parse(unpinned.json()).pinned).toBe(false);
    expect(pinCount(playlistId)).toBe(0);
  });

  it('refreshes the instant on a second pin rather than failing', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    seedPin(context.database, owner.accountId, playlistId, {
      pinnedAt: '2020-01-01T00:00:00.000Z'
    });

    const response = await patch(
      `/api/v1/playlists/${playlistId}/pin`,
      owner.pangolinUserId,
      { pinned: true }
    );

    expect(response.statusCode).toBe(200);
    // The pair is the key, so a repeat pin is the same row, not a new one.
    expect(pinCount(playlistId)).toBe(1);
  });

  it('unpins and removes the row', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    seedPin(context.database, owner.accountId, playlistId);

    const response = await patch(
      `/api/v1/playlists/${playlistId}/pin`,
      owner.pangolinUserId,
      { pinned: false }
    );

    expect(response.statusCode).toBe(200);
    expect(PlaylistSchema.parse(response.json()).pinned).toBe(false);
    expect(pinCount(playlistId)).toBe(0);
  });

  it('answers 404 for a stranger and a missing playlist in both directions', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const stranger = seedAccount(context.database);

    const attempts: [string, string][] = [
      [playlistId, stranger.pangolinUserId],
      [randomUUID(), owner.pangolinUserId]
    ];

    for (const [targetId, pangolinUserId] of attempts) {
      for (const pinned of [true, false]) {
        const response = await patch(
          `/api/v1/playlists/${targetId}/pin`,
          pangolinUserId,
          { pinned }
        );

        expect(response.statusCode).toBe(404);
        expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
      }
    }
  });

  it('refuses a changed body that is not a boolean', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);

    const attempts: Record<string, unknown>[] = [{ pinned: 'yes' }, {}];

    for (const payload of attempts) {
      const response = await patch(
        `/api/v1/playlists/${playlistId}/pin`,
        owner.pangolinUserId,
        payload
      );

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'validation_failed' });
    }
  });

  it("keeps one account's pin out of another's gallery and lets both pin the same shared playlist", async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const reader = seedAccount(context.database);
    seedPlaylist(context.database, owner.accountId, {
      name: 'Mine',
      createdAt: '2026-09-01T10:00:00.000Z'
    });
    const { playlistId: sharedId } = seedPlaylist(
      context.database,
      owner.accountId,
      { name: 'Shared', createdAt: '2026-09-02T10:00:00.000Z' }
    );
    seedShare(context.database, sharedId, reader.accountId, {
      level: ShareLevel.Read
    });

    const readerPin = await patch(
      `/api/v1/playlists/${sharedId}/pin`,
      reader.pangolinUserId,
      { pinned: true }
    );
    expect(readerPin.statusCode).toBe(200);

    const readerPage = PageSchema.parse(
      (await get('/api/v1/playlists', reader.pangolinUserId)).json()
    );
    expect(readerPage.items.map(item => [item.name, item.pinned])).toEqual([
      ['Shared', true]
    ]);

    /* The owner's gallery is unchanged: the same name order and nothing pinned,
     * which is why the row is per account. */
    const ownerPage = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );
    expect(ownerPage.items.map(item => [item.name, item.pinned])).toEqual([
      ['Mine', false],
      ['Shared', false]
    ]);

    const ownerPin = await patch(
      `/api/v1/playlists/${sharedId}/pin`,
      owner.pangolinUserId,
      { pinned: true }
    );
    expect(ownerPin.statusCode).toBe(200);

    const ownerAfter = PageSchema.parse(
      (await get('/api/v1/playlists', owner.pangolinUserId)).json()
    );
    expect(ownerAfter.items.map(item => [item.name, item.pinned])).toEqual([
      ['Shared', true],
      ['Mine', false]
    ]);
    expect(pinCount(sharedId)).toBe(2);
  });

  it('takes its pins with it when the playlist is deleted', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });
    seedPin(context.database, owner.accountId, playlistId);
    seedPin(context.database, reader.accountId, playlistId);
    expect(pinCount(playlistId)).toBe(2);

    const response = await del(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(204);
    expect(pinCount(playlistId)).toBe(0);
  });

  it('hides a pin when a share is revoked and returns it when the share is granted again', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      name: 'Shared'
    });
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    await patch(`/api/v1/playlists/${playlistId}/pin`, reader.pangolinUserId, {
      pinned: true
    });

    context.database.db
      .delete(shares)
      .where(
        and(
          eq(shares.playlistId, playlistId),
          eq(shares.accountId, reader.accountId)
        )
      )
      .run();

    const hidden = PageSchema.parse(
      (await get('/api/v1/playlists', reader.pangolinUserId)).json()
    );
    expect(hidden.items).toEqual([]);
    // The placement is hidden, not swept: the row is still there to return.
    expect(pinCount(playlistId)).toBe(1);

    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    const restored = PageSchema.parse(
      (await get('/api/v1/playlists', reader.pangolinUserId)).json()
    );
    expect(restored.items.map(item => [item.name, item.pinned])).toEqual([
      ['Shared', true]
    ]);
  });
});

describe('DELETE /playlists/:id', () => {
  it('deletes the playlist and its associations as the owner', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);
    addTrack(context.database, playlistId, seedTrack(context.database).trackId);

    const response = await del(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(204);
    expect(selectPlaylist(playlistId)).toBeUndefined();
    expect(countAssociations(context.database, playlistId)).toBe(0);
  });

  it('removes the custom cover file with the playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const coverPath = 'covers/cover-to-remove.webp';
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      coverPath,
      coverUpdatedAt: '2026-10-20T12:00:00.000Z'
    });
    const cover = join(context.mediaPaths.root, coverPath);
    await writeFile(cover, 'the-cover');

    const response = await del(
      `/api/v1/playlists/${playlistId}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(204);
    expect(selectPlaylist(playlistId)).toBeUndefined();
    await expect(fileExists(cover)).resolves.toBe(false);
  });

  it('keeps its answer when the cover file cannot be removed', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const coverPath = 'covers/blocked-cover.webp';
    const { playlistId } = seedPlaylist(context.database, owner.accountId, {
      coverPath,
      coverUpdatedAt: '2026-10-20T12:00:00.000Z'
    });
    const cover = join(context.mediaPaths.root, coverPath);
    await writeFile(cover, 'the-cover');
    await chmod(context.mediaPaths.coversDir, 0o500);

    try {
      const response = await del(
        `/api/v1/playlists/${playlistId}`,
        owner.pangolinUserId
      );

      expect(response.statusCode).toBe(204);
      expect(selectPlaylist(playlistId)).toBeUndefined();
      await expect(fileExists(cover)).resolves.toBe(true);
    } finally {
      await chmod(context.mediaPaths.coversDir, 0o700);
    }
  });

  it('leaves the stored files on disk for the prune to reclaim', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const relativePath = 'media/aa/keep.m4a';
    const { trackId } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Stored,
      filePath: relativePath
    });
    addTrack(context.database, playlistId, trackId);
    const storedPath = join(context.mediaPaths.root, relativePath);
    await mkdir(dirname(storedPath), { recursive: true });
    await writeFile(storedPath, 'stored-audio');

    await del(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId);

    // The playlist is gone; the file and the now-orphan track row are not, so
    // the weekly prune is what reclaims the disk.
    await expect(readFile(storedPath, 'utf8')).resolves.toBe('stored-audio');
    expect(selectTrack(trackId)).toBeDefined();
  });

  it('leaves another playlist that holds the same track untouched and playing', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId: doomed } = seedPlaylist(
      context.database,
      owner.accountId
    );
    const { playlistId: keeper } = seedPlaylist(
      context.database,
      owner.accountId
    );
    const relativePath = 'media/bb/song.m4a';
    const { trackId } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Stored,
      filePath: relativePath
    });
    addTrack(context.database, doomed, trackId);
    addTrack(context.database, keeper, trackId);
    const storedPath = join(context.mediaPaths.root, relativePath);
    await mkdir(dirname(storedPath), { recursive: true });
    await writeFile(storedPath, 'the-audio');

    await del(`/api/v1/playlists/${doomed}`, owner.pangolinUserId);

    expect(countAssociations(context.database, keeper)).toBe(1);
    expect(selectPlaylist(keeper)?.trackCount).toBe(1);
    expect(selectTrack(trackId)).toBeDefined();

    const response = await get(
      `/api/v1/tracks/${trackId}/stream`,
      owner.pangolinUserId
    );
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe('the-audio');
  });

  it('answers 404 for a write collaborator, a read collaborator, a stranger and a missing playlist', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const writer = seedAccount(context.database);
    seedShare(context.database, playlistId, writer.accountId, {
      level: ShareLevel.Write
    });
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });
    const stranger = seedAccount(context.database);

    const attempts: [string, string][] = [
      [playlistId, writer.pangolinUserId],
      [playlistId, reader.pangolinUserId],
      [playlistId, stranger.pangolinUserId],
      [randomUUID(), owner.pangolinUserId]
    ];

    for (const [targetId, pangolinUserId] of attempts) {
      const response = await del(
        `/api/v1/playlists/${targetId}`,
        pangolinUserId
      );

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
    }

    // Every refused attempt left the playlist where it was.
    expect(selectPlaylist(playlistId)).toBeDefined();
  });

  it('reads not-found from the moment it is deleted', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });

    expect(
      (await get(`/api/v1/playlists/${playlistId}`, reader.pangolinUserId))
        .statusCode
    ).toBe(200);

    await del(`/api/v1/playlists/${playlistId}`, owner.pangolinUserId);

    const after = await get(
      `/api/v1/playlists/${playlistId}`,
      reader.pangolinUserId
    );
    expect(after.statusCode).toBe(404);
  });
});

describe('DELETE /playlists/:id/tracks/:trackId', () => {
  it('removes the track for the owner, moves the count and writes a suppression', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId } = seedTrack(context.database);
    addTrack(context.database, playlistId, trackId);
    expect(selectPlaylist(playlistId)?.trackCount).toBe(1);

    const response = await del(
      `/api/v1/playlists/${playlistId}/tracks/${trackId}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(204);
    expect(countAssociations(context.database, playlistId)).toBe(0);
    expect(selectPlaylist(playlistId)?.trackCount).toBe(0);
    expect(
      hasSuppression(playlistId, selectTrack(trackId)?.videoId ?? '')
    ).toBe(true);
  });

  it('lets a write collaborator remove a track', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId } = seedTrack(context.database);
    addTrack(context.database, playlistId, trackId);
    const writer = seedAccount(context.database);
    seedShare(context.database, playlistId, writer.accountId, {
      level: ShareLevel.Write
    });

    const response = await del(
      `/api/v1/playlists/${playlistId}/tracks/${trackId}`,
      writer.pangolinUserId
    );

    expect(response.statusCode).toBe(204);
    expect(countAssociations(context.database, playlistId)).toBe(0);
    expect(
      hasSuppression(playlistId, selectTrack(trackId)?.videoId ?? '')
    ).toBe(true);
  });

  it('answers 404 for a read collaborator, a stranger, a missing playlist and an absent association, writing nothing', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId } = seedPlaylist(context.database, owner.accountId);
    const { trackId } = seedTrack(context.database);
    addTrack(context.database, playlistId, trackId);
    const { trackId: absentTrack } = seedTrack(context.database);
    const reader = seedAccount(context.database);
    seedShare(context.database, playlistId, reader.accountId, {
      level: ShareLevel.Read
    });
    const stranger = seedAccount(context.database);

    const attempts: [string, string, string][] = [
      [playlistId, trackId, reader.pangolinUserId],
      [playlistId, trackId, stranger.pangolinUserId],
      [randomUUID(), trackId, owner.pangolinUserId],
      [playlistId, absentTrack, owner.pangolinUserId]
    ];

    for (const [targetPlaylist, targetTrack, pangolinUserId] of attempts) {
      const response = await del(
        `/api/v1/playlists/${targetPlaylist}/tracks/${targetTrack}`,
        pangolinUserId
      );

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ code: 'playlist_not_found' });
    }

    // Every refused attempt left the association and the count where they were.
    expect(countAssociations(context.database, playlistId)).toBe(1);
    expect(selectPlaylist(playlistId)?.trackCount).toBe(1);
    expect(
      hasSuppression(playlistId, selectTrack(trackId)?.videoId ?? '')
    ).toBe(false);
  });

  it('leaves the track and its file for a playlist that still holds it', async () => {
    context = await createTestContext();
    const owner = seedAccount(context.database);
    const { playlistId: doomed } = seedPlaylist(
      context.database,
      owner.accountId
    );
    const { playlistId: keeper } = seedPlaylist(
      context.database,
      owner.accountId
    );
    const relativePath = 'media/cc/song.m4a';
    const { trackId } = seedTrack(context.database, {
      fileStatus: TrackFileStatus.Stored,
      filePath: relativePath
    });
    addTrack(context.database, doomed, trackId);
    addTrack(context.database, keeper, trackId);
    const storedPath = join(context.mediaPaths.root, relativePath);
    await mkdir(dirname(storedPath), { recursive: true });
    await writeFile(storedPath, 'the-audio');

    const response = await del(
      `/api/v1/playlists/${doomed}/tracks/${trackId}`,
      owner.pangolinUserId
    );

    expect(response.statusCode).toBe(204);
    expect(countAssociations(context.database, keeper)).toBe(1);
    expect(selectTrack(trackId)).toBeDefined();
    await expect(readFile(storedPath, 'utf8')).resolves.toBe('the-audio');

    const stream = await get(
      `/api/v1/tracks/${trackId}/stream`,
      owner.pangolinUserId
    );
    expect(stream.statusCode).toBe(200);
    expect(stream.body).toBe('the-audio');
  });
});

describe('the demo role ceiling', () => {
  it('refuses a create from a pasted source and writes no playlist', async () => {
    context = await createTestContext(
      {},
      { pangolin: new TestPangolinClient({ 'demo-user': UserRole.Demo }) }
    );
    seedAccount(context.database, { pangolinUserId: 'demo-user' });

    const response = await context.app.inject({
      method: 'POST',
      url: '/api/v1/playlists',
      headers: {
        'remote-user': 'demo-user',
        'remote-user-id': 'demo-user',
        'x-playliberty-client': 'test'
      },
      payload: { url: 'https://www.youtube.com/playlist?list=PLdemo' }
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      code: 'forbidden',
      detail: expect.stringContaining('demo')
    });
    expect(context.database.db.select().from(playlists).all()).toEqual([]);
  });

  it('refuses rename and delete without changing the row', async () => {
    context = await createTestContext(
      {},
      { pangolin: new TestPangolinClient({ 'demo-user': UserRole.Demo }) }
    );
    const demo = seedAccount(context.database, { pangolinUserId: 'demo-user' });
    const { playlistId } = seedPlaylist(context.database, demo.accountId, {
      name: 'Demo playlist'
    });

    const renamed = await patch(
      `/api/v1/playlists/${playlistId}`,
      'demo-user',
      {
        name: 'Changed'
      }
    );
    const deleted = await del(`/api/v1/playlists/${playlistId}`, 'demo-user');

    expect(renamed.statusCode).toBe(403);
    expect(deleted.statusCode).toBe(403);
    expect(selectPlaylist(playlistId)?.name).toBe('Demo playlist');
  });

  it('refuses removing a track without changing the association', async () => {
    context = await createTestContext(
      {},
      { pangolin: new TestPangolinClient({ 'demo-user': UserRole.Demo }) }
    );
    const demo = seedAccount(context.database, { pangolinUserId: 'demo-user' });
    const { playlistId } = seedPlaylist(context.database, demo.accountId);
    const { trackId } = seedTrack(context.database);
    addTrack(context.database, playlistId, trackId);

    const response = await del(
      `/api/v1/playlists/${playlistId}/tracks/${trackId}`,
      'demo-user'
    );

    expect(response.statusCode).toBe(403);
    expect(countAssociations(context.database, playlistId)).toBe(1);
  });

  it('syncs an owned playlist but still answers not-found on a read share', async () => {
    context = await createTestContext(
      {},
      {
        pangolin: new TestPangolinClient({ 'demo-user': UserRole.Demo }),
        youtube: createFakeYoutube(testSource([testEntry('demo1')]))
      }
    );
    const demo = seedAccount(context.database, { pangolinUserId: 'demo-user' });
    const owner = seedAccount(context.database, { displayName: 'Other owner' });
    const owned = seedPlaylist(context.database, demo.accountId, {
      sourcePlaylistId: TEST_SOURCE_ID,
      sourceUrl: 'https://www.youtube.com/playlist?list=PL1234567890abcdef'
    });
    const shared = seedPlaylist(context.database, owner.accountId);
    seedShare(context.database, shared.playlistId, demo.accountId, {
      level: ShareLevel.Read
    });
    const writeShared = seedPlaylist(context.database, owner.accountId);
    seedShare(context.database, writeShared.playlistId, demo.accountId, {
      level: ShareLevel.Write
    });

    const ownedResponse = await context.app.inject({
      method: 'POST',
      url: `/api/v1/playlists/${owned.playlistId}/sync`,
      headers: {
        'remote-user': 'demo-user',
        'remote-user-id': 'demo-user',
        'x-playliberty-client': 'test'
      }
    });
    const sharedResponse = await context.app.inject({
      method: 'POST',
      url: `/api/v1/playlists/${shared.playlistId}/sync`,
      headers: {
        'remote-user': 'demo-user',
        'remote-user-id': 'demo-user',
        'x-playliberty-client': 'test'
      }
    });
    const writeSharedResponse = await context.app.inject({
      method: 'POST',
      url: `/api/v1/playlists/${writeShared.playlistId}/sync`,
      headers: {
        'remote-user': 'demo-user',
        'remote-user-id': 'demo-user',
        'x-playliberty-client': 'test'
      }
    });

    expect(ownedResponse.statusCode).toBe(202);
    expect(writeSharedResponse.statusCode).toBe(202);
    expect(sharedResponse.statusCode).toBe(404);
  });
});
