import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { UserRole } from '@playliberty/contracts';

import { createDatabase } from '../../../../platform/database/client.js';
import { egressConfigs } from '../../../../platform/database/schema.js';
import type { CleanInstance } from '../cleanInstance.js';
import { CLEAN_INSTANCE } from '../cleanInstance.js';
import { loadCleanInstance } from '../loadCleanInstance/loadCleanInstance.js';
import {
  CONTRACT_LITERALS,
  checkDatabase,
  checkFixture,
  checkFlowLiterals
} from './checkFixture.js';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map(directory => rm(directory, { recursive: true, force: true }))
  );
});

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'playliberty-check-test-'));
  directories.push(directory);

  return directory;
}

function mutatedFixture(): CleanInstance {
  return structuredClone(CLEAN_INSTANCE);
}

function allErrors(errors: readonly string[]): string {
  return errors.join('\n');
}

describe('the fixture checker', () => {
  it('passes on the committed fixture', async () => {
    expect(await checkFixture()).toEqual([]);
  });

  it('fails on a missing account', async () => {
    const fixture = mutatedFixture();
    fixture.accounts = fixture.accounts.filter(
      account => account.pangolinUserId !== 'ci-partner'
    );

    const errors = await checkFixture({ fixture });

    expect(allErrors(errors)).toMatch(
      /account f0000000-0000-4000-8000-000000000002 is missing/
    );
  });

  it('fails on a wrong role', async () => {
    const fixture = mutatedFixture();
    fixture.accounts[0]!.role = UserRole.Member;

    const errors = await checkFixture({ fixture });

    expect(allErrors(errors)).toMatch(
      /account .*role "member", expected "admin"/
    );
  });

  it('fails on a stored track with no media mapping', async () => {
    const fixture = mutatedFixture();
    const track = fixture.tracks.find(entry => entry.videoId === 'cimobjaz01');

    if (track === undefined) {
      throw new Error('The fixture lost its first track.');
    }

    track.filePath = null;

    const errors = await checkFixture({ fixture });

    expect(allErrors(errors)).toMatch(
      /stored track cimobjaz01 has the audio path null/
    );
  });

  it('fails when a stored path names no base fixture', async () => {
    const fixture = mutatedFixture();
    const track = fixture.tracks.find(entry => entry.videoId === 'cimobjaz01');

    if (track === undefined) {
      throw new Error('The fixture lost its first track.');
    }

    track.filePath = 'covers/cimobjaz01.m4a';

    const errors = await checkFixture({ fixture });

    expect(allErrors(errors)).toMatch(/not under media/);
  });

  it('fails when the rest order moves CI Rest', async () => {
    const fixture = mutatedFixture();
    fixture.playlists[1]!.name = 'Zulu Rest';

    const errors = await checkFixture({ fixture });

    expect(allErrors(errors)).toMatch(
      /rest order .*CI Rest must sort at index 1/
    );
  });

  it('fails when the derived scenario loses a source', async () => {
    const fixture = mutatedFixture();
    fixture.playlists[2]!.sourcePlaylistId = 'CImobOther';

    const errors = await checkFixture({ fixture });

    expect(allErrors(errors)).toMatch(/CImobAdd01/);
  });

  it('fails on a non-empty foreign key check', async () => {
    const fixture = mutatedFixture();
    fixture.associations[0]!.trackId = 'f0000000-0000-4000-8000-999999999999';

    const errors = await checkFixture({ fixture });

    expect(allErrors(errors)).toMatch(/foreign key/);
  });

  it('fails on a forbidden egress row', async () => {
    const directory = await temporaryDirectory();
    const databasePath = join(directory, 'playliberty.db');
    const mediaRoot = join(directory, 'media');

    await loadCleanInstance({ databasePath, mediaRoot });

    const database = createDatabase(databasePath);

    try {
      database.db.insert(egressConfigs).values({ name: '99-XX-000' }).run();

      const errors = await checkDatabase(database, mediaRoot);

      expect(allErrors(errors)).toMatch(/egress_config rows, expected none/);
    } finally {
      database.sqlite.close();
    }
  });

  it('fails when a flow is missing a contract literal', async () => {
    const root = await temporaryDirectory();
    const mainDirectory = join(root, 'e2e/mobile/flows');
    const deviceDirectory = join(root, 'e2e/mobile/flows-device');

    await mkdir(mainDirectory, { recursive: true });
    await mkdir(deviceDirectory, { recursive: true });

    const mainFlow = join(mainDirectory, 'all.yaml');
    const deviceFlow = join(deviceDirectory, 'device.yaml');

    await writeFile(mainFlow, CONTRACT_LITERALS.join('\n'), 'utf8');
    await writeFile(deviceFlow, 'CI Jazz', 'utf8');

    expect(await checkFlowLiterals(root)).toEqual([]);

    await writeFile(
      mainFlow,
      CONTRACT_LITERALS.filter(literal => literal !== 'Kind Of Blue').join(
        '\n'
      ),
      'utf8'
    );

    expect(await checkFlowLiterals(root)).toEqual([
      expect.stringContaining('"Kind Of Blue"')
    ]);
  });

  it('fails when a flow still carries a placeholder', async () => {
    const root = await temporaryDirectory();
    const mainDirectory = join(root, 'e2e/mobile/flows');
    const deviceDirectory = join(root, 'e2e/mobile/flows-device');

    await mkdir(mainDirectory, { recursive: true });
    await mkdir(deviceDirectory, { recursive: true });
    await writeFile(
      join(mainDirectory, 'all.yaml'),
      `${CONTRACT_LITERALS.join('\n')}\n- text: \${STALE}\n`,
      'utf8'
    );
    await writeFile(join(deviceDirectory, 'device.yaml'), 'CI Jazz', 'utf8');

    expect(await checkFlowLiterals(root)).toContainEqual(
      expect.stringContaining('${STALE}')
    );
  });
});
