import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

/* `metro-symbolicate` is a transitive Metro package, so the app resolves the
 * copy Expo already uses instead of requiring a second installation. */
const require = createRequire(import.meta.url);
const expoRoot = path.dirname(require.resolve('expo/package.json'));
const symbolicate = require.resolve('metro-symbolicate', {
  paths: [expoRoot]
});
const result = spawnSync(
  process.execPath,
  [symbolicate, ...process.argv.slice(2)],
  {
    stdio: 'inherit'
  }
);

process.exit(result.status ?? 1);
