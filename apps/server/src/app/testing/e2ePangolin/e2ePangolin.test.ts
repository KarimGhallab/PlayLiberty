import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { UserRole } from '@playliberty/contracts';

import { createE2ePangolin } from './e2ePangolin.js';

const directories: string[] = [];

afterEach(async () => {
  delete process.env.E2E_PANGOLIN_ROLES;
  await Promise.all(
    directories
      .splice(0)
      .map(directory => rm(directory, { recursive: true, force: true }))
  );
});

async function roleFile(roles: Record<string, string>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'playliberty-e2e-roles-'));
  directories.push(directory);
  const path = join(directory, 'roles.json');
  await writeFile(path, JSON.stringify(roles), 'utf8');

  return path;
}

describe('the e2e Pangolin fake', () => {
  it('reads a role override from the run file', async () => {
    process.env.E2E_PANGOLIN_ROLES = await roleFile({
      'dev-user': UserRole.Demo
    });

    await expect(
      createE2ePangolin().readOrgUser({ pangolinUserId: 'dev-user' })
    ).resolves.toMatchObject({
      isAdmin: false,
      roles: [{ name: 'Demo', isAdmin: false }]
    });
  });

  it('refuses a role it does not know', async () => {
    process.env.E2E_PANGOLIN_ROLES = await roleFile({
      'dev-user': 'owner'
    });

    await expect(
      createE2ePangolin().readOrgUser({ pangolinUserId: 'dev-user' })
    ).rejects.toThrow(/E2E_PANGOLIN_ROLES/);
  });
});
