import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { TrackFileStatus } from '@playliberty/contracts';

import type { DatabaseHandle } from '../../../../platform/database/client.js';
import { createDatabase } from '../../../../platform/database/client.js';
import { runMigrations } from '../../../../platform/database/migrate/migrate.js';
import type { TrackRow } from '../../../../platform/database/schema.js';
import {
  accounts,
  associations,
  playlists,
  tracks
} from '../../../../platform/database/schema.js';
import type { CleanInstance } from '../cleanInstance.js';
import { CLEAN_INSTANCE } from '../cleanInstance.js';

const AUDIO_FIXTURE = new URL(
  '../../e2eYoutube/fixtures/test-audio-long.m4a',
  import.meta.url
);
const THUMBNAIL_FIXTURE = new URL(
  '../../e2eYoutube/fixtures/test-thumbnail.jpg',
  import.meta.url
);

/* The fixture's sync must stay observable, so the fake lists after a delay. */
const LIST_DELAY_MS = 1500;

interface ScenarioEntry {
  videoId: string;
  title: string;
  durationSeconds?: number;
}

interface ScenarioSource {
  title: string;
  entries: ScenarioEntry[];
}

interface DerivedScenario {
  sources: Record<string, ScenarioSource>;
  downloads?: Record<string, 'fail'>;
  audioFixture: 'long';
  listDelayMs: number;
}

/* The scenario sits beside the run database, where the harness points the
 * server's fake script. */
export function derivedScenarioPath(databasePath: string): string {
  return join(dirname(resolve(databasePath)), 'scenario.json');
}

export interface LoadCleanInstanceOptions {
  databasePath: string;
  mediaRoot: string;
  fixture?: CleanInstance;
  scenarioPath?: string;
}

/* Every load is a reset: the database and the media tree are run artifacts,
 * and a second load must leave the same instance, not a duplicate. */
export async function loadCleanInstance(
  options: LoadCleanInstanceOptions
): Promise<void> {
  const databasePath = resolve(options.databasePath);
  const mediaRoot = resolve(options.mediaRoot);
  const scenarioPath =
    options.scenarioPath === undefined
      ? derivedScenarioPath(databasePath)
      : resolve(options.scenarioPath);
  const fixture = options.fixture ?? CLEAN_INSTANCE;

  await resetInstance(databasePath, mediaRoot, scenarioPath);

  const database = createDatabase(databasePath);

  try {
    runMigrations(database);
    replayRows(database, fixture);
    assertForeignKeys(database);
    await materializeMedia(mediaRoot, fixture);
    await writeScenario(scenarioPath, fixture);
  } finally {
    database.sqlite.close();
  }
}

async function resetInstance(
  databasePath: string,
  mediaRoot: string,
  scenarioPath: string
): Promise<void> {
  await Promise.all([
    rm(databasePath, { force: true }),
    rm(`${databasePath}-wal`, { force: true }),
    rm(`${databasePath}-shm`, { force: true }),
    rm(mediaRoot, { recursive: true, force: true }),
    rm(scenarioPath, { force: true })
  ]);

  await mkdir(dirname(databasePath), { recursive: true });
  await mkdir(mediaRoot, { recursive: true });
}

/* The fixture is committed rows; foreign keys are off so the replay order is
 * the loader's, then checked before the instance is accepted. */
function replayRows(database: DatabaseHandle, fixture: CleanInstance): void {
  database.sqlite.pragma('foreign_keys = OFF');

  database.unitOfWork(() => {
    database.db.insert(accounts).values(fixture.accounts).run();
    database.db.insert(playlists).values(fixture.playlists).run();
    database.db.insert(tracks).values(fixture.tracks).run();
    database.db.insert(associations).values(fixture.associations).run();
  });

  database.sqlite.pragma('foreign_keys = ON');
}

function assertForeignKeys(database: DatabaseHandle): void {
  const violations = database.sqlite.pragma('foreign_key_check');

  if (!Array.isArray(violations)) {
    throw new Error('The foreign key check did not answer rows.');
  }

  if (violations.length > 0) {
    throw new Error(
      `The clean instance has ${String(violations.length)} foreign key violations.`
    );
  }
}

async function materializeMedia(
  mediaRoot: string,
  fixture: CleanInstance
): Promise<void> {
  for (const track of fixture.tracks) {
    if (track.filePath !== null) {
      await copyTrackMedia(mediaRoot, track, track.filePath, 'media/');
    }

    if (track.thumbnailPath !== null) {
      await copyTrackMedia(
        mediaRoot,
        track,
        track.thumbnailPath,
        'thumbnails/'
      );
    }
  }
}

/* The path's own directory is the base fixture it selects: a path under no
 * known directory cannot be materialized, so the load stops rather than
 * booting a row the server cannot serve. */
async function copyTrackMedia(
  mediaRoot: string,
  track: TrackRow,
  relativePath: string,
  directory: 'media/' | 'thumbnails/'
): Promise<void> {
  if (!relativePath.startsWith(directory)) {
    throw new Error(
      `The track "${track.id}" has the path "${relativePath}", which is not under ${directory}.`
    );
  }

  const destination = resolve(mediaRoot, relativePath);

  if (!destination.startsWith(`${mediaRoot}/`)) {
    throw new Error(
      `The track "${track.id}" has the path "${relativePath}", which escapes ${mediaRoot}.`
    );
  }

  await mkdir(dirname(destination), { recursive: true });
  await copyFile(
    directory === 'media/' ? AUDIO_FIXTURE : THUMBNAIL_FIXTURE,
    destination
  );
}

async function writeScenario(
  scenarioPath: string,
  fixture: CleanInstance
): Promise<void> {
  await mkdir(dirname(scenarioPath), { recursive: true });
  await writeFile(
    scenarioPath,
    `${JSON.stringify(deriveScenario(fixture), null, 2)}\n`,
    'utf8'
  );
}

/* The fake reads each playlist by source id, so the derived sources follow the
 * rows: associations in position order, then the tracks in no playlist. */
function deriveScenario(fixture: CleanInstance): DerivedScenario {
  const tracksById = new Map(fixture.tracks.map(track => [track.id, track]));
  const associated = new Set<string>();
  const sources: Record<string, ScenarioSource> = {};
  const downloads: Record<string, 'fail'> = {};

  for (const playlist of fixture.playlists) {
    const entries = fixture.associations
      .filter(association => association.playlistId === playlist.id)
      .sort((left, right) => left.position - right.position)
      .map(association => {
        const track = tracksById.get(association.trackId);

        if (track === undefined) {
          throw new Error(
            `The association "${association.id}" names no track.`
          );
        }

        associated.add(track.id);

        return scenarioEntryOf(track);
      });

    sources[playlist.sourcePlaylistId] = {
      title: playlist.name,
      entries
    };
  }

  for (const track of fixture.tracks) {
    if (!associated.has(track.id)) {
      sources[track.videoId] = {
        title: track.title,
        entries: [scenarioEntryOf(track)]
      };
    }

    if (track.fileStatus === TrackFileStatus.Failed) {
      downloads[track.videoId] = 'fail';
    }
  }

  return {
    sources,
    ...(Object.keys(downloads).length === 0 ? {} : { downloads }),
    audioFixture: 'long',
    listDelayMs: LIST_DELAY_MS
  };
}

function scenarioEntryOf(track: TrackRow): ScenarioEntry {
  return {
    videoId: track.videoId,
    title: track.title,
    ...(track.durationSeconds === null
      ? {}
      : { durationSeconds: track.durationSeconds })
  };
}

function pathArgument(name: string): string {
  const value = optionalPathArgument(name);

  if (value === undefined) {
    throw new Error(
      `Missing ${name}. Usage: loadCleanInstance --database <path> --media <root> [--scenario <path>]`
    );
  }

  return value;
}

function optionalPathArgument(name: string): string | undefined {
  const index = process.argv.indexOf(name);

  return index === -1 ? undefined : process.argv[index + 1];
}

if (import.meta.main) {
  try {
    const databasePath = pathArgument('--database');
    const mediaRoot = pathArgument('--media');
    const scenarioPath = optionalPathArgument('--scenario');

    await loadCleanInstance({ databasePath, mediaRoot, scenarioPath });
    console.log(
      `Loaded the clean instance into ${resolve(databasePath)} and wrote ${scenarioPath ?? derivedScenarioPath(databasePath)}.`
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
