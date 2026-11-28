import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FailureKind, TrackFileStatus, UserRole } from '@playliberty/contracts';

import type { DatabaseHandle } from '../../../../platform/database/client.js';
import { createDatabase } from '../../../../platform/database/client.js';
import {
  accounts,
  associations,
  playlists,
  tracks
} from '../../../../platform/database/schema.js';
import type { CleanInstance } from '../cleanInstance.js';
import { CLEAN_INSTANCE } from '../cleanInstance.js';
import { derivedScenarioPath, loadCleanInstance } from './loadCleanInstance.js';

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'playliberty-clean-instance-'));
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

interface InstancePaths {
  databasePath: string;
  mediaRoot: string;
}

function instancePaths(name: string): InstancePaths {
  return {
    databasePath: join(directory, name, 'playliberty.db'),
    mediaRoot: join(directory, name, 'media')
  };
}

function tableRows(database: DatabaseHandle): Record<string, unknown[]> {
  return {
    accounts: database.sqlite
      .prepare('select * from account order by id')
      .all(),
    playlists: database.sqlite
      .prepare('select * from playlist order by id')
      .all(),
    tracks: database.sqlite.prepare('select * from track order by id').all(),
    associations: database.sqlite
      .prepare('select * from association order by id')
      .all()
  };
}

async function count(database: DatabaseHandle, table: string): Promise<number> {
  const row = database.sqlite
    .prepare(`select count(*) as count from ${table}`)
    .get() as { count: number };

  return row.count;
}

describe('the clean instance loader', () => {
  it('replays the contract rows and materializes their media', async () => {
    const target = instancePaths('contract');

    await loadCleanInstance(target);

    const database = createDatabase(target.databasePath);

    try {
      expect(database.sqlite.pragma('foreign_key_check')).toEqual([]);

      const dev = database.db
        .select()
        .from(accounts)
        .where(eq(accounts.pangolinUserId, 'dev-user'))
        .get();
      expect(dev).toMatchObject({
        id: 'f0000000-0000-4000-8000-000000000001',
        displayName: 'Dev User',
        email: 'dev@playliberty.local',
        role: UserRole.Admin
      });

      const demo = database.db
        .select()
        .from(accounts)
        .where(eq(accounts.pangolinUserId, 'ci-demo'))
        .get();
      expect(demo).toMatchObject({
        id: 'f0000000-0000-4000-8000-000000000003',
        displayName: 'CI Demo',
        email: 'ci-demo@playliberty.test',
        role: UserRole.Demo
      });

      const playlistRows = database.db
        .select()
        .from(playlists)
        .orderBy(playlists.name)
        .all();
      expect(
        playlistRows.map(playlist => [
          playlist.name,
          playlist.sourcePlaylistId,
          playlist.trackCount
        ])
      ).toEqual([
        ['CI Jazz', 'CImobJazz01', 5],
        ['CI Rest', 'CImobRest01', 2],
        ['CI Source', 'CImobAdd01', 1]
      ]);

      const failed = database.db
        .select()
        .from(tracks)
        .where(eq(tracks.videoId, 'cimobjaz05'))
        .get();
      expect(failed).toMatchObject({
        title: 'Blue Train',
        durationSeconds: 640,
        fileStatus: TrackFileStatus.Failed,
        filePath: null,
        thumbnailPath: null,
        failureKind: FailureKind.Unknown
      });

      expect(
        database.db
          .select()
          .from(associations)
          .where(
            eq(associations.trackId, 'f0000000-0000-4000-8000-000000000209')
          )
          .get()
      ).toBeUndefined();
      expect(await count(database, 'account')).toBe(3);
      expect(await count(database, 'playlist')).toBe(3);
      expect(await count(database, 'track')).toBe(9);
      expect(await count(database, 'association')).toBe(8);

      for (const table of [
        'share',
        'playlist_pin',
        'egress_config',
        'refresh_family',
        'refresh_token',
        'access_token',
        'sync_run'
      ]) {
        expect(await count(database, table)).toBe(0);
      }
    } finally {
      database.sqlite.close();
    }

    for (const track of CLEAN_INSTANCE.tracks) {
      if (track.filePath !== null) {
        await expect(
          stat(join(target.mediaRoot, track.filePath))
        ).resolves.toMatchObject({ size: expect.any(Number) });
      }

      if (track.thumbnailPath !== null) {
        await expect(
          stat(join(target.mediaRoot, track.thumbnailPath))
        ).resolves.toMatchObject({ size: expect.any(Number) });
      }
    }

    await expect(
      stat(join(target.mediaRoot, 'media/ci/cimobjaz05.m4a'))
    ).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(
      stat(join(target.mediaRoot, 'thumbnails/ci/cimobjaz05.jpg'))
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('derives the fake scenario from the loaded rows', async () => {
    const target = instancePaths('scenario');

    await loadCleanInstance(target);

    const scenario = JSON.parse(
      await readFile(derivedScenarioPath(target.databasePath), 'utf8')
    );

    expect(Object.keys(scenario.sources)).toEqual([
      'CImobJazz01',
      'CImobRest01',
      'CImobAdd01',
      'cimobvid01'
    ]);
    expect(scenario.sources.CImobJazz01).toEqual({
      title: 'CI Jazz',
      entries: [
        { videoId: 'cimobjaz01', title: 'So What', durationSeconds: 545 },
        {
          videoId: 'cimobjaz02',
          title: 'Kind Of Blue',
          durationSeconds: 420
        },
        { videoId: 'cimobjaz03', title: 'Blue In Green', durationSeconds: 337 },
        { videoId: 'cimobjaz04', title: 'All Blues', durationSeconds: 690 },
        { videoId: 'cimobjaz05', title: 'Blue Train', durationSeconds: 640 }
      ]
    });
    expect(scenario.sources.CImobAdd01.entries).toEqual([
      { videoId: 'cimobadd01', title: 'Maiden Voyage', durationSeconds: 480 }
    ]);
    expect(scenario.sources.cimobvid01.entries).toEqual([
      {
        videoId: 'cimobvid01',
        title: 'Freddie Freeloader',
        durationSeconds: 590
      }
    ]);
    expect(scenario.downloads).toEqual({ cimobjaz05: 'fail' });
    expect(scenario.audioFixture).toBe('long');
    expect(scenario.listDelayMs).toBe(1500);
  });

  it('rebuilds the same instance when run again', async () => {
    const target = instancePaths('reset');

    await loadCleanInstance(target);

    const first = createDatabase(target.databasePath);
    first.db
      .update(tracks)
      .set({ title: 'Mutated' })
      .where(eq(tracks.videoId, 'cimobjaz01'))
      .run();
    first.sqlite.close();
    await rm(join(target.mediaRoot, 'media/ci/cimobjaz01.m4a'));
    await writeFile(derivedScenarioPath(target.databasePath), '{}', 'utf8');

    await loadCleanInstance(target);

    const second = createDatabase(target.databasePath);

    try {
      expect(
        second.db
          .select({ title: tracks.title })
          .from(tracks)
          .where(eq(tracks.videoId, 'cimobjaz01'))
          .get()
      ).toEqual({ title: 'So What' });
      expect(await count(second, 'account')).toBe(3);
      expect(second.sqlite.pragma('foreign_key_check')).toEqual([]);
    } finally {
      second.sqlite.close();
    }

    await expect(
      stat(join(target.mediaRoot, 'media/ci/cimobjaz01.m4a'))
    ).resolves.toMatchObject({ size: expect.any(Number) });
    expect(
      JSON.parse(
        await readFile(derivedScenarioPath(target.databasePath), 'utf8')
      )
    ).toMatchObject({ listDelayMs: 1500 });
  });

  it('produces the same rows and media layout in two directories', async () => {
    const firstTarget = instancePaths('first');
    const secondTarget = instancePaths('second');

    await loadCleanInstance(firstTarget);
    await loadCleanInstance(secondTarget);

    const first = createDatabase(firstTarget.databasePath);
    const second = createDatabase(secondTarget.databasePath);

    try {
      expect(tableRows(second)).toEqual(tableRows(first));
    } finally {
      first.sqlite.close();
      second.sqlite.close();
    }

    expect(await mediaLayout(secondTarget.mediaRoot)).toEqual(
      await mediaLayout(firstTarget.mediaRoot)
    );
  });

  it('fails when a path names no base fixture', async () => {
    const target = instancePaths('bad-path');
    const mutated: CleanInstance = {
      ...CLEAN_INSTANCE,
      tracks: CLEAN_INSTANCE.tracks.map(track =>
        track.videoId === 'cimobjaz01'
          ? { ...track, filePath: 'covers/cimobjaz01.m4a' }
          : track
      )
    };

    await expect(
      loadCleanInstance({ ...target, fixture: mutated })
    ).rejects.toThrow(/not under media/);
  });
});

async function mediaLayout(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true });

  return entries.sort();
}
