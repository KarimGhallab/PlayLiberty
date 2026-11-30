#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const mobilePackage = '@playliberty/mobile';
const versionFile = 'apps/mobile/package.json';
const lockfile = 'pnpm-lock.yaml';
const plainVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function git(args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim();
}

export function parseVersion(text, source) {
  const match = plainVersion.exec(text);

  if (match === null) {
    throw new Error(
      `${source} is not a plain major.minor.patch version: ${text}.`
    );
  }

  const [, major = '0', minor = '0', patch = '0'] = match;

  return [Number(major), Number(minor), Number(patch)];
}

export function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] > right[index] ? 1 : -1;
    }
  }

  return 0;
}

export function mobileDirectories() {
  const output = execFileSync(
    'pnpm',
    [
      '-r',
      '--filter',
      `${mobilePackage}...`,
      'list',
      '--depth',
      '-1',
      '--json'
    ],
    { cwd: root, encoding: 'utf8' }
  );

  return JSON.parse(output).map(pkg =>
    path.relative(root, pkg.path).replaceAll(path.sep, '/')
  );
}

export function isCovered(file, directories) {
  return (
    file === lockfile ||
    directories.some(
      directory => file === directory || file.startsWith(`${directory}/`)
    )
  );
}

function main() {
  const base = process.argv[2];

  if (!base) {
    throw new Error('Pass the base ref, for example origin/main.');
  }

  const directories = mobileDirectories();
  const changed = git(['diff', '--name-only', `${base}...HEAD`])
    .split('\n')
    .filter(Boolean);
  const covered = changed.filter(file => isCovered(file, directories));

  if (covered.length === 0) {
    console.log(
      'No mobile bundle file changed. A version bump is not required.'
    );
    return;
  }

  const basePackage = JSON.parse(git(['show', `${base}:${versionFile}`]));
  const headPackage = JSON.parse(
    readFileSync(path.join(root, versionFile), 'utf8')
  );
  const baseVersion = parseVersion(
    basePackage.version,
    `The base version in ${versionFile}`
  );
  const headVersion = parseVersion(
    headPackage.version,
    `The version in ${versionFile}`
  );

  if (compareVersions(headVersion, baseVersion) <= 0) {
    const listed = covered.slice(0, 10);
    const rest = covered.length - listed.length;
    const more = rest > 0 ? `, and ${rest} more` : '';
    console.error(
      `Mobile bundle files changed without a version bump: ${listed.join(', ')}${more}.`
    );
    console.error(
      `${versionFile} is ${headVersion.join('.')}. The base is ${baseVersion.join('.')}. Bump the version in this pull request.`
    );
    process.exit(1);
  }

  console.log(
    `Mobile version ${baseVersion.join('.')} -> ${headVersion.join('.')}.`
  );
}

try {
  if (
    process.argv[1] !== undefined &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  ) {
    main();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
