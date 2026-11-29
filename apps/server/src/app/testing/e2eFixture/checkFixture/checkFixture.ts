import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

import {
  FailureKind,
  PlaylistSyncStatus,
  Provider,
  TrackFileStatus,
  UserRole
} from '@playliberty/contracts';

import type { DatabaseHandle } from '../../../../platform/database/client.js';
import { createDatabase } from '../../../../platform/database/client.js';
import {
  accessTokens,
  accounts,
  associations,
  egressConfigs,
  playlistPins,
  playlists,
  refreshFamilies,
  refreshTokens,
  shares,
  syncRuns,
  tracks
} from '../../../../platform/database/schema.js';
import type { TrackRow } from '../../../../platform/database/schema.js';
import type { CleanInstance } from '../cleanInstance.js';
import { CLEAN_INSTANCE } from '../cleanInstance.js';
import {
  derivedScenarioPath,
  loadCleanInstance
} from '../loadCleanInstance/loadCleanInstance.js';

/* The contract is restated here, not read from the fixture: a checker that
 * trusts the fixture cannot catch a mutated one. */
interface ExpectedAccount {
  id: string;
  pangolinUserId: string;
  displayName: string;
  email: string;
  role: UserRole;
}

interface ExpectedPlaylist {
  id: string;
  name: string;
  provider: Provider;
  sourcePlaylistId: string;
  sourceUrl: string;
  syncStatus: PlaylistSyncStatus;
  skipNonMusic: boolean;
  trackCount: number;
}

interface ExpectedTrack {
  id: string;
  provider: Provider;
  videoId: string;
  title: string;
  durationSeconds: number;
  skipNonMusic: boolean;
  fileStatus: TrackFileStatus;
  failureKind: FailureKind | null;
}

interface ExpectedAssociation {
  playlistId: string;
  trackId: string;
  position: number;
}

const EXPECTED_ACCOUNTS: readonly ExpectedAccount[] = [
  {
    id: 'f0000000-0000-4000-8000-000000000001',
    pangolinUserId: 'dev-user',
    displayName: 'Dev User',
    email: 'dev@playliberty.local',
    role: UserRole.Admin
  },
  {
    id: 'f0000000-0000-4000-8000-000000000002',
    pangolinUserId: 'ci-partner',
    displayName: 'CI Partner',
    email: 'ci-partner@playliberty.test',
    role: UserRole.Member
  },
  {
    id: 'f0000000-0000-4000-8000-000000000003',
    pangolinUserId: 'ci-demo',
    displayName: 'CI Demo',
    email: 'ci-demo@playliberty.test',
    role: UserRole.Demo
  }
];

const EXPECTED_PLAYLISTS: readonly ExpectedPlaylist[] = [
  {
    id: 'f0000000-0000-4000-8000-000000000101',
    name: 'CI Jazz',
    provider: Provider.Youtube,
    sourcePlaylistId: 'CImobJazz01',
    sourceUrl: 'https://www.youtube.com/playlist?list=CImobJazz01',
    syncStatus: PlaylistSyncStatus.Idle,
    skipNonMusic: true,
    trackCount: 5
  },
  {
    id: 'f0000000-0000-4000-8000-000000000102',
    name: 'CI Rest',
    provider: Provider.Youtube,
    sourcePlaylistId: 'CImobRest01',
    sourceUrl: 'https://www.youtube.com/playlist?list=CImobRest01',
    syncStatus: PlaylistSyncStatus.Idle,
    skipNonMusic: true,
    trackCount: 2
  },
  {
    id: 'f0000000-0000-4000-8000-000000000103',
    name: 'CI Source',
    provider: Provider.Youtube,
    sourcePlaylistId: 'CImobAdd01',
    sourceUrl: 'https://www.youtube.com/playlist?list=CImobAdd01',
    syncStatus: PlaylistSyncStatus.Idle,
    skipNonMusic: true,
    trackCount: 1
  }
];

const EXPECTED_TRACKS: readonly ExpectedTrack[] = [
  {
    id: 'f0000000-0000-4000-8000-000000000201',
    provider: Provider.Youtube,
    videoId: 'cimobjaz01',
    title: 'So What',
    skipNonMusic: true,
    durationSeconds: 545,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  },
  {
    id: 'f0000000-0000-4000-8000-000000000202',
    provider: Provider.Youtube,
    videoId: 'cimobjaz02',
    title: 'Kind Of Blue',
    skipNonMusic: true,
    durationSeconds: 420,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  },
  {
    id: 'f0000000-0000-4000-8000-000000000203',
    provider: Provider.Youtube,
    videoId: 'cimobjaz03',
    title: 'Blue In Green',
    skipNonMusic: true,
    durationSeconds: 337,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  },
  {
    id: 'f0000000-0000-4000-8000-000000000204',
    provider: Provider.Youtube,
    videoId: 'cimobjaz04',
    title: 'All Blues',
    skipNonMusic: true,
    durationSeconds: 690,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  },
  {
    id: 'f0000000-0000-4000-8000-000000000205',
    provider: Provider.Youtube,
    videoId: 'cimobjaz05',
    title: 'Blue Train',
    skipNonMusic: true,
    durationSeconds: 640,
    fileStatus: TrackFileStatus.Failed,
    failureKind: FailureKind.Unknown
  },
  {
    id: 'f0000000-0000-4000-8000-000000000206',
    provider: Provider.Youtube,
    videoId: 'cimobres01',
    title: 'Naima',
    skipNonMusic: true,
    durationSeconds: 290,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  },
  {
    id: 'f0000000-0000-4000-8000-000000000207',
    provider: Provider.Youtube,
    videoId: 'cimobres02',
    title: 'Equinox',
    skipNonMusic: true,
    durationSeconds: 400,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  },
  {
    id: 'f0000000-0000-4000-8000-000000000208',
    provider: Provider.Youtube,
    videoId: 'cimobadd01',
    title: 'Maiden Voyage',
    skipNonMusic: true,
    durationSeconds: 480,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  },
  {
    id: 'f0000000-0000-4000-8000-000000000209',
    provider: Provider.Youtube,
    videoId: 'cimobvid01',
    title: 'Freddie Freeloader',
    skipNonMusic: true,
    durationSeconds: 590,
    fileStatus: TrackFileStatus.Stored,
    failureKind: null
  }
];

const EXPECTED_ASSOCIATIONS: readonly ExpectedAssociation[] = [
  {
    playlistId: 'f0000000-0000-4000-8000-000000000101',
    trackId: 'f0000000-0000-4000-8000-000000000201',
    position: 0
  },
  {
    playlistId: 'f0000000-0000-4000-8000-000000000101',
    trackId: 'f0000000-0000-4000-8000-000000000202',
    position: 1
  },
  {
    playlistId: 'f0000000-0000-4000-8000-000000000101',
    trackId: 'f0000000-0000-4000-8000-000000000203',
    position: 2
  },
  {
    playlistId: 'f0000000-0000-4000-8000-000000000101',
    trackId: 'f0000000-0000-4000-8000-000000000204',
    position: 3
  },
  {
    playlistId: 'f0000000-0000-4000-8000-000000000101',
    trackId: 'f0000000-0000-4000-8000-000000000205',
    position: 4
  },
  {
    playlistId: 'f0000000-0000-4000-8000-000000000102',
    trackId: 'f0000000-0000-4000-8000-000000000206',
    position: 0
  },
  {
    playlistId: 'f0000000-0000-4000-8000-000000000102',
    trackId: 'f0000000-0000-4000-8000-000000000207',
    position: 1
  },
  {
    playlistId: 'f0000000-0000-4000-8000-000000000103',
    trackId: 'f0000000-0000-4000-8000-000000000208',
    position: 0
  }
];

export const CONTRACT_LITERALS: readonly string[] = [
  'CI Jazz',
  'CI Partner',
  'CI Rest',
  'So What',
  'Kind Of Blue',
  'Freddie Freeloader',
  'https://www.youtube.com/playlist?list=CImobAdd01',
  'https://www.youtube.com/watch?v=cimobvid01',
  'f0000000-0000-4000-8000-000000000101',
  'f0000000-0000-4000-8000-000000000202',
  '02-CH-264',
  '03-US-480',
  'The exit refused the switch.'
];

export const DEVICE_CONTRACT_LITERALS: readonly string[] = ['CI Jazz'];

const DEFAULT_ROOT = fileURLToPath(
  new URL('../../../../../../../', import.meta.url)
);

const ScenarioEntrySchema = z.object({
  videoId: z.string(),
  title: z.string(),
  durationSeconds: z.number().optional()
});

const ScenarioSchema = z.object({
  sources: z.record(
    z.string(),
    z.object({ title: z.string(), entries: z.array(ScenarioEntrySchema) })
  ),
  downloads: z.record(z.string(), z.enum(['ok', 'fail', 'gone'])).optional(),
  audioFixture: z.enum(['short', 'long']).optional(),
  listDelayMs: z.number().optional()
});

/* The server's fixed collator: the gallery's order must not follow the host. */
const BY_NAME = new Intl.Collator('en', { sensitivity: 'base' });

export interface CheckFixtureOptions {
  fixture?: CleanInstance;
  root?: string;
}

export async function checkFixture(
  options: CheckFixtureOptions = {}
): Promise<string[]> {
  const root = options.root ?? DEFAULT_ROOT;
  const fixture = options.fixture ?? CLEAN_INSTANCE;
  const errors = await checkFlowLiterals(root);
  const directory = await mkdtemp(join(tmpdir(), 'playliberty-fixture-check-'));

  try {
    const databasePath = join(directory, 'playliberty.db');
    const mediaRoot = join(directory, 'media');

    try {
      await loadCleanInstance({ databasePath, mediaRoot, fixture });
    } catch (error) {
      errors.push(
        `The fixture loader failed: ${error instanceof Error ? error.message : String(error)}`
      );
      return errors;
    }

    const database = createDatabase(databasePath);

    try {
      errors.push(...(await checkDatabase(database, mediaRoot)));
      errors.push(...(await checkScenario(derivedScenarioPath(databasePath))));
    } finally {
      database.sqlite.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }

  return errors;
}

export async function checkDatabase(
  database: DatabaseHandle,
  mediaRoot: string
): Promise<string[]> {
  const errors: string[] = [];
  const accountRows = database.db.select().from(accounts).all();
  const playlistRows = database.db.select().from(playlists).all();
  const trackRows = database.db.select().from(tracks).all();
  const associationRows = database.db.select().from(associations).all();

  checkRows(errors, 'account', accountRows, EXPECTED_ACCOUNTS);
  checkRows(errors, 'playlist', playlistRows, EXPECTED_PLAYLISTS);
  checkRows(errors, 'track', trackRows, EXPECTED_TRACKS);

  if (associationRows.length !== EXPECTED_ASSOCIATIONS.length) {
    errors.push(
      `The instance holds ${String(associationRows.length)} associations, expected ${String(EXPECTED_ASSOCIATIONS.length)}.`
    );
  }

  for (const expected of EXPECTED_ASSOCIATIONS) {
    const row = associationRows.find(
      association =>
        association.playlistId === expected.playlistId &&
        association.trackId === expected.trackId
    );

    if (row === undefined) {
      errors.push(
        `The association ${expected.playlistId} -> ${expected.trackId} is missing.`
      );
      continue;
    }

    mismatch(errors, `The association ${row.id}`, row, {
      position: expected.position
    });
  }

  const unassociated = EXPECTED_TRACKS.find(
    track =>
      !EXPECTED_ASSOCIATIONS.some(
        association => association.trackId === track.id
      )
  );

  if (
    unassociated !== undefined &&
    associationRows.some(row => row.trackId === unassociated.id)
  ) {
    errors.push(
      `The unassociated track ${unassociated.videoId} has an association.`
    );
  }

  for (const expected of EXPECTED_PLAYLISTS) {
    const count = associationRows.filter(
      row => row.playlistId === expected.id
    ).length;

    if (count !== expected.trackCount) {
      errors.push(
        `The playlist ${expected.name} holds ${String(count)} associations, expected ${String(expected.trackCount)}.`
      );
    }
  }

  checkForbiddenRows(errors, database);
  await checkMedia(errors, trackRows, mediaRoot);

  const names = playlistRows.map(row => row.name).sort(BY_NAME.compare);

  if (names[1] !== 'CI Rest') {
    errors.push(
      `The rest order is ${names.join(', ')}; CI Rest must sort at index 1.`
    );
  }

  return errors;
}

export async function checkScenario(scenarioPath: string): Promise<string[]> {
  const errors: string[] = [];
  const parsed = ScenarioSchema.safeParse(await readJson(scenarioPath));

  if (!parsed.success) {
    return [`The derived scenario ${scenarioPath} is missing or invalid.`];
  }

  const scenario = parsed.data;
  const contractSources = expectedSources();
  const sourceKeys = Object.keys(scenario.sources).sort();
  const expectedKeys = Object.keys(contractSources).sort();

  if (sourceKeys.join(',') !== expectedKeys.join(',')) {
    errors.push(
      `The derived scenario has sources ${sourceKeys.join(', ') || 'none'}, expected ${expectedKeys.join(', ')}.`
    );
  }

  for (const [key, expected] of Object.entries(contractSources)) {
    const actual = scenario.sources[key];

    if (actual === undefined) {
      errors.push(`The derived scenario is missing the source ${key}.`);
      continue;
    }

    if (actual.title !== expected.title) {
      errors.push(
        `The derived source ${key} has the title ${String(actual.title)}, expected ${expected.title}.`
      );
    }

    if (!sameJson(actual.entries, expected.entries)) {
      errors.push(
        `The derived source ${key} does not list the expected entries.`
      );
    }
  }

  if (!sameJson(scenario.downloads, { cimobjaz05: 'fail' })) {
    errors.push('The derived scenario does not map the failed download.');
  }

  if (scenario.audioFixture !== 'long') {
    errors.push('The derived scenario does not select the long audio fixture.');
  }

  if (scenario.listDelayMs !== 1500) {
    errors.push('The derived scenario does not delay the listing by 1500 ms.');
  }

  return errors;
}

export async function checkFlowLiterals(root: string): Promise<string[]> {
  const errors: string[] = [];

  for (const directory of [
    {
      path: join(root, 'e2e/mobile/flows'),
      label: 'flows',
      literals: CONTRACT_LITERALS
    },
    {
      path: join(root, 'e2e/mobile/flows-device'),
      label: 'flows-device',
      literals: DEVICE_CONTRACT_LITERALS
    }
  ]) {
    const names = await readdir(directory.path).catch(() => null);

    if (names === null) {
      errors.push(`The ${directory.label} directory is missing.`);
      continue;
    }

    const text = (
      await Promise.all(
        names
          .filter(name => /[.]ya?ml$/.test(name))
          .map(name => readFile(join(directory.path, name), 'utf8'))
      )
    ).join('\n');
    const placeholder = /\$\{[^}]+\}/.exec(text);

    if (placeholder !== null) {
      errors.push(
        `The ${directory.label} still carries the placeholder ${placeholder[0]}.`
      );
    }

    for (const literal of directory.literals) {
      if (!text.includes(literal)) {
        errors.push(
          `The ${directory.label} is missing the contract literal "${literal}".`
        );
      }
    }
  }

  return errors;
}

/* The expected scenario is the contract's own graph, so a mutated row cannot
 * make its own derived source acceptable. */
function expectedSources(): Record<
  string,
  {
    title: string;
    entries: { videoId: string; title: string; durationSeconds: number }[];
  }
> {
  const byId = new Map(EXPECTED_TRACKS.map(track => [track.id, track]));
  const associated = new Set(
    EXPECTED_ASSOCIATIONS.map(association => association.trackId)
  );
  const sources: Record<
    string,
    {
      title: string;
      entries: { videoId: string; title: string; durationSeconds: number }[];
    }
  > = {};

  for (const playlist of EXPECTED_PLAYLISTS) {
    sources[playlist.sourcePlaylistId] = {
      title: playlist.name,
      entries: EXPECTED_ASSOCIATIONS.filter(
        association => association.playlistId === playlist.id
      )
        .sort((left, right) => left.position - right.position)
        .map(association => {
          const track = byId.get(association.trackId);

          if (track === undefined) {
            throw new Error(
              `The contract association ${association.trackId} names no track.`
            );
          }

          return entryOf(track);
        })
    };
  }

  for (const track of EXPECTED_TRACKS) {
    if (!associated.has(track.id)) {
      sources[track.videoId] = {
        title: track.title,
        entries: [entryOf(track)]
      };
    }
  }

  return sources;
}

function entryOf(track: ExpectedTrack) {
  return {
    videoId: track.videoId,
    title: track.title,
    durationSeconds: track.durationSeconds
  };
}

function checkRows<Row extends { id: string }>(
  errors: string[],
  noun: string,
  rows: readonly Row[],
  expectedRows: readonly (Partial<Row> & { id: string })[]
): void {
  if (rows.length !== expectedRows.length) {
    errors.push(
      `The instance holds ${String(rows.length)} ${noun} rows, expected ${String(expectedRows.length)}.`
    );
  }

  const byId = new Map(rows.map(row => [row.id, row]));

  for (const expected of expectedRows) {
    const row = byId.get(expected.id);

    if (row === undefined) {
      errors.push(`The ${noun} ${expected.id} is missing.`);
      continue;
    }

    mismatch(errors, `The ${noun} ${expected.id}`, row, expected);
  }
}

function mismatch<Row extends object>(
  errors: string[],
  label: string,
  row: Row,
  expected: Partial<Row>
): void {
  for (const key of Object.keys(expected) as (keyof Row)[]) {
    if (row[key] !== expected[key]) {
      errors.push(
        `${label} has ${String(key)} ${JSON.stringify(row[key])}, expected ${JSON.stringify(expected[key])}.`
      );
    }
  }
}

function checkForbiddenRows(errors: string[], database: DatabaseHandle): void {
  const forbidden = [
    { name: 'share', rows: database.db.select().from(shares).all() },
    {
      name: 'playlist_pin',
      rows: database.db.select().from(playlistPins).all()
    },
    {
      name: 'egress_config',
      rows: database.db.select().from(egressConfigs).all()
    },
    {
      name: 'refresh_family',
      rows: database.db.select().from(refreshFamilies).all()
    },
    {
      name: 'refresh_token',
      rows: database.db.select().from(refreshTokens).all()
    },
    {
      name: 'access_token',
      rows: database.db.select().from(accessTokens).all()
    },
    { name: 'sync_run', rows: database.db.select().from(syncRuns).all() }
  ];

  for (const table of forbidden) {
    if (table.rows.length > 0) {
      errors.push(
        `The instance holds ${String(table.rows.length)} ${table.name} rows, expected none.`
      );
    }
  }
}

async function checkMedia(
  errors: string[],
  rows: readonly TrackRow[],
  mediaRoot: string
): Promise<void> {
  const byId = new Map(rows.map(row => [row.id, row]));

  for (const expected of EXPECTED_TRACKS) {
    const row = byId.get(expected.id);

    if (row === undefined) {
      continue;
    }

    if (expected.fileStatus === TrackFileStatus.Failed) {
      if (row.filePath !== null || row.thumbnailPath !== null) {
        errors.push(
          `The failed track ${expected.videoId} carries media paths.`
        );
      }

      continue;
    }

    const audioPath = `media/${expected.videoId.slice(0, 2)}/${expected.videoId}.m4a`;
    const thumbnailPath = `thumbnails/${expected.videoId.slice(0, 2)}/${expected.videoId}.jpg`;

    if (row.filePath !== audioPath) {
      errors.push(
        `The stored track ${expected.videoId} has the audio path ${String(row.filePath)}, expected ${audioPath}.`
      );
    } else if (!(await isFile(join(mediaRoot, audioPath)))) {
      errors.push(`The stored track ${expected.videoId} has no audio file.`);
    }

    if (row.thumbnailPath !== thumbnailPath) {
      errors.push(
        `The stored track ${expected.videoId} has the thumbnail path ${String(row.thumbnailPath)}, expected ${thumbnailPath}.`
      );
    } else if (!(await isFile(join(mediaRoot, thumbnailPath)))) {
      errors.push(
        `The stored track ${expected.videoId} has no thumbnail file.`
      );
    }
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
}

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

if (import.meta.main) {
  const errors = await checkFixture();

  if (errors.length === 0) {
    console.log('fixtures:check passed');
  } else {
    for (const error of errors) {
      console.error(`- ${error}`);
    }

    process.exitCode = 1;
  }
}
