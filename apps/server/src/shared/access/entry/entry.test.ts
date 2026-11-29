import type { FastifyRequest } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RoleAction, ShareLevel, UserRole } from '@playliberty/contracts';

import type { TestContext } from '../../../app/testing/createTestContext.js';
import { createTestContext } from '../../../app/testing/createTestContext.js';
import {
  associate,
  seedAccount,
  seedPlaylist,
  seedShare,
  seedTrack
} from '../../../app/testing/fixtures.js';

import type { DatabaseHandle } from '../../../platform/database/client.js';
import { Refusal } from '../../refusal.js';
import {
  AccessNeed,
  EntryOutcome,
  RoleEntryOutcome,
  createEntry,
  playlistGrant,
  trackGrant
} from './entry.js';
import type { PlaylistGrant, RoleSource } from './entry.js';

/* The entry seam is structural: a grant comes only from the access module, and
 * the role source gates the action. */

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

function seedCast(): {
  owner: string;
  reader: string;
  writer: string;
  stranger: string;
  playlistId: string;
  trackId: string;
} {
  const db = database();
  const owner = seedAccount(db, { displayName: 'Owner' }).accountId;
  const reader = seedAccount(db, { displayName: 'Reader' }).accountId;
  const writer = seedAccount(db, { displayName: 'Writer' }).accountId;
  const stranger = seedAccount(db, { displayName: 'Stranger' }).accountId;
  const { playlistId } = seedPlaylist(db, owner);
  const { trackId } = seedTrack(db, { filePath: 'media/ee/song.m4a' });

  associate(db, playlistId, trackId);

  seedShare(db, playlistId, reader, { level: ShareLevel.Read });
  seedShare(db, playlistId, writer, { level: ShareLevel.Write });

  return { owner, reader, writer, stranger, playlistId, trackId };
}

function entrypoint(readRole: RoleSource['read']) {
  return createEntry({
    database: database(),
    roleSource: { read: readRole }
  });
}

const request = {} as FastifyRequest;

describe('the playlist entry seam', () => {
  const MATRIX = [
    { level: 'owner', read: true, write: true, own: true },
    { level: 'write', read: true, write: true, own: false },
    { level: 'read', read: true, write: false, own: false },
    { level: 'stranger', read: false, write: false, own: false }
  ] as const;

  it.each(MATRIX)(
    'answers $level for read, write and owner',
    async ({ level, read, write, own }) => {
      context = await createTestContext();
      const cast = seedCast();
      const accountId =
        level === 'owner'
          ? cast.owner
          : level === 'write'
            ? cast.writer
            : level === 'read'
              ? cast.reader
              : cast.stranger;

      for (const [need, granted] of [
        [AccessNeed.Read, read],
        [AccessNeed.Write, write],
        [AccessNeed.Owner, own]
      ] as const) {
        const entry = playlistGrant(
          database(),
          cast.playlistId,
          accountId,
          need
        );
        const refusal =
          need === AccessNeed.Read
            ? Refusal.PlaylistNotFoundRead
            : need === AccessNeed.Write
              ? Refusal.PlaylistNotFoundWrite
              : Refusal.PlaylistNotFoundManage;

        if (granted) {
          expect(entry.outcome).toBe(EntryOutcome.Granted);

          if (entry.outcome === EntryOutcome.Granted) {
            expect(entry.grant.access).toBe(level);
            expect(entry.grant.accountId).toBe(accountId);
            expect(entry.grant.playlistId).toBe(cast.playlistId);
            expect(entry.grant.refusal).toBe(refusal);
          }
        } else {
          expect(entry).toEqual({
            outcome: EntryOutcome.Denied,
            refusal
          });
        }
      }
    }
  );
});

describe('the track entry seam', () => {
  it('grants a track write to the owner and a write collaborator and no one else', async () => {
    context = await createTestContext();
    const cast = seedCast();

    for (const accountId of [cast.owner, cast.writer]) {
      const entry = trackGrant(database(), cast.trackId, accountId);

      expect(entry.outcome).toBe(EntryOutcome.Granted);

      if (entry.outcome === EntryOutcome.Granted) {
        expect(entry.grant.trackId).toBe(cast.trackId);
        expect(entry.grant.accountId).toBe(accountId);
      }
    }

    for (const accountId of [cast.reader, cast.stranger]) {
      expect(trackGrant(database(), cast.trackId, accountId)).toEqual({
        outcome: EntryOutcome.Denied,
        refusal: Refusal.TrackNotFound
      });
    }
  });
});

describe('the role entry seam', () => {
  it('reads the fresh role through the source', async () => {
    context = await createTestContext();
    const readRole = vi.fn(async () => UserRole.Member);
    const access = entrypoint(readRole);

    expect(await access.readRole(request)).toBe(UserRole.Member);
    expect(readRole).toHaveBeenCalledWith(request);
  });

  it('does not read the role when access is denied', async () => {
    context = await createTestContext();
    const cast = seedCast();
    const readRole = vi.fn(async () => UserRole.Member);
    const handler = vi.fn(() => 'renamed');

    const entry = await entrypoint(readRole).playlistRoleEntry(
      request,
      cast.playlistId,
      cast.stranger,
      AccessNeed.Write,
      RoleAction.ManagePlaylist,
      handler
    );

    expect(entry).toEqual({
      outcome: RoleEntryOutcome.Denied,
      refusal: Refusal.PlaylistNotFoundWrite
    });
    expect(readRole).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it('returns forbidden before it runs the handler', async () => {
    context = await createTestContext();
    const cast = seedCast();
    const readRole = vi.fn(async () => UserRole.Demo);
    const handler = vi.fn(() => 'renamed');

    const entry = await entrypoint(readRole).playlistRoleEntry(
      request,
      cast.playlistId,
      cast.owner,
      AccessNeed.Write,
      RoleAction.ManagePlaylist,
      handler
    );

    expect(entry).toEqual({
      outcome: RoleEntryOutcome.Forbidden,
      role: UserRole.Demo
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it('hands the resolved access and role to the handler', async () => {
    context = await createTestContext();
    const cast = seedCast();
    const readRole = vi.fn(async () => UserRole.Member);
    const handler = vi.fn((grant: PlaylistGrant) => grant.access);

    const entry = await entrypoint(readRole).playlistRoleEntry(
      request,
      cast.playlistId,
      cast.owner,
      AccessNeed.Write,
      RoleAction.ManagePlaylist,
      handler
    );

    expect(entry).toEqual({
      outcome: RoleEntryOutcome.Granted,
      value: 'owner',
      role: UserRole.Member
    });
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        access: 'owner',
        accountId: cast.owner,
        playlistId: cast.playlistId
      })
    );
  });

  it('reports an unavailable role source', async () => {
    context = await createTestContext();
    const cast = seedCast();
    const readRole = vi.fn(async () => null);
    const handler = vi.fn(() => 'renamed');

    const entry = await entrypoint(readRole).playlistRoleEntry(
      request,
      cast.playlistId,
      cast.owner,
      AccessNeed.Write,
      RoleAction.ManagePlaylist,
      handler
    );

    expect(entry).toEqual({ outcome: RoleEntryOutcome.Unavailable });
    expect(handler).not.toHaveBeenCalled();
  });

  it('lets Demo sync a playlist it can write', async () => {
    context = await createTestContext();
    const cast = seedCast();
    const handler = vi.fn(() => 'started');

    const entry = await entrypoint(async () => UserRole.Demo).playlistRoleEntry(
      request,
      cast.playlistId,
      cast.owner,
      AccessNeed.Write,
      RoleAction.SyncPlaylist,
      handler
    );

    expect(entry).toEqual({
      outcome: RoleEntryOutcome.Granted,
      value: 'started',
      role: UserRole.Demo
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('refuses track curation to Demo', async () => {
    context = await createTestContext();
    const cast = seedCast();
    const handler = vi.fn(() => 'retried');

    const entry = await entrypoint(async () => UserRole.Demo).trackRoleEntry(
      request,
      cast.trackId,
      cast.owner,
      RoleAction.CurateTrack,
      handler
    );

    expect(entry).toEqual({
      outcome: RoleEntryOutcome.Forbidden,
      role: UserRole.Demo
    });
    expect(handler).not.toHaveBeenCalled();
  });
});
