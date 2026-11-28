import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, describe, expect, it } from 'vitest';

import type { DatabaseHandle } from '../client.js';
import { createDatabase } from '../client.js';
import { runMigrations } from './migrate.js';

let directory: string | undefined;

afterEach(async () => {
  if (directory !== undefined) {
    await rm(directory, { recursive: true, force: true });
    directory = undefined;
  }
});

function names(database: DatabaseHandle, query: string): string[] {
  return (database.sqlite.prepare(query).all() as { name: string }[]).map(
    row => row.name
  );
}

/* The migrations are one folder the server applies at startup, found from the
 * compiled file's depth. From empty, it asserts the whole schema it leaves. */
describe('runMigrations', () => {
  it('applies the migrations to an empty database', async () => {
    const root = await mkdtemp(join(tmpdir(), 'playliberty-migration-'));
    directory = root;

    const database = createDatabase(join(root, 'playliberty.db'));
    runMigrations(database);

    const tables = names(
      database,
      `select name from sqlite_master where type = 'table' order by name`
    ).filter(
      name => !name.startsWith('sqlite_') && !name.startsWith('__drizzle')
    );

    expect(tables).toEqual([
      'access_token',
      'account',
      'association',
      'client_report',
      'egress_config',
      'playlist',
      'playlist_pin',
      'refresh_family',
      'refresh_token',
      'share',
      'suppression',
      'sync_run',
      'track'
    ]);

    expect(
      names(database, `select name from pragma_table_info('playlist')`)
    ).toEqual(
      expect.arrayContaining([
        'source_url',
        'skip_non_music',
        'track_count',
        'cover_path',
        'cover_updated_at'
      ])
    );
    expect(
      names(database, `select name from pragma_table_info('track')`)
    ).toEqual(expect.arrayContaining(['skip_non_music', 'thumbnail_url']));

    database.sqlite.close();
  });

  it('migrates a stored user role to member once', async () => {
    const root = await mkdtemp(join(tmpdir(), 'playliberty-migration-'));
    directory = root;
    const drizzleDir = fileURLToPath(
      new URL('../../../../drizzle', import.meta.url)
    );
    const before = join(root, 'before');
    const beforeMeta = join(before, 'meta');
    await mkdir(beforeMeta, { recursive: true });

    const journalSource = JSON.parse(
      await readFile(join(drizzleDir, 'meta/_journal.json'), 'utf8')
    ) as { entries: unknown[] };
    const files = (await readdir(drizzleDir))
      .filter(name => /^000[0-9]_.*\.sql$/.test(name))
      .sort();

    for (const file of files) {
      await copyFile(join(drizzleDir, file), join(before, file));
    }

    await writeFile(
      join(beforeMeta, '_journal.json'),
      JSON.stringify({
        ...journalSource,
        entries: journalSource.entries.slice(0, 10)
      })
    );

    const database = createDatabase(join(root, 'playliberty.db'));
    migrate(database.db, { migrationsFolder: before });
    database.sqlite
      .prepare(
        `insert into account
          (id, pangolin_user_id, display_name, email, avatar_url, role, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'account-1',
        'pangolin-1',
        'Ada',
        null,
        null,
        'user',
        '2026-01-01T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z'
      );

    runMigrations(database);

    const roleRow = database.sqlite
      .prepare('select role from account where id = ?')
      .get('account-1') as { role: string };
    const firstCount = (
      database.sqlite
        .prepare('select count(*) as value from __drizzle_migrations')
        .get() as { value: number }
    ).value;

    expect(roleRow.role).toBe('member');

    runMigrations(database);

    const secondRoleRow = database.sqlite
      .prepare('select role from account where id = ?')
      .get('account-1') as { role: string };
    const secondCount = (
      database.sqlite
        .prepare('select count(*) as value from __drizzle_migrations')
        .get() as { value: number }
    ).value;

    expect(secondRoleRow.role).toBe('member');
    expect(secondCount).toBe(firstCount);

    database.sqlite.close();
  });
});
