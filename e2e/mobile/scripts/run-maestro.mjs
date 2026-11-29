import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* The harness runner: finds Maestro, selects the flows by tag and writes its
 * artifacts beside the run logs. The flows carry their own fixture values. */

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const defaultSuite = 'flows';

/* pnpm forwards its own `--` separator into the script's arguments. */
const requested = process.argv.slice(2).filter(argument => argument !== '--');
const targets = requested.length > 0 ? requested : [defaultSuite];

function flowsUnder(target) {
  const absolute = path.resolve(packageRoot, target);
  const stats = statSync(absolute);

  if (stats.isFile()) {
    return [absolute];
  }

  /* The filesystem's order is not a contract: sort the names so a folder runs
   * the same way on every machine and on every copy. */
  return readdirSync(absolute, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap(entry => {
      const child = path.join(absolute, entry.name);

      if (entry.isDirectory()) {
        return flowsUnder(path.relative(packageRoot, child));
      }

      return /[.]ya?ml$/.test(entry.name) ? [child] : [];
    });
}

/* A flow's tags live in the YAML header, above the first `---`. */
function tagsOf(source) {
  const [header = ''] = source.split(/^---$/m);
  const block = /^tags:\s*\n((?:[ \t]+-[^\n]*\n?)*)/m.exec(header);

  if (block === null) {
    return new Set();
  }

  return new Set(
    block[1].split('\n').flatMap(line => {
      const tag = /^[ \t]+-[ \t]*(.+?)[ \t]*$/.exec(line);
      return tag === null ? [] : [tag[1]];
    })
  );
}

/* The flow's own header names the app and the flow; both are needed to find
 * its artifacts and the process a crash killed. */
function headerValue(source, key) {
  const [header = ''] = source.split(/^---$/m);
  const match = new RegExp(`^${key}:\\s*(.+?)\\s*$`, 'm').exec(header);

  if (match === null) {
    return null;
  }

  return match[1].replace(/^(['"])(.*)\1$/, '$2');
}

function resolveMaestro() {
  return fileURLToPath(
    new URL('../node_modules/.bin/maestro-runner', import.meta.url)
  );
}

const flows = targets.flatMap(target => {
  try {
    return flowsUnder(target);
  } catch {
    console.error(`No flow or folder at ${target}.`);
    process.exit(1);
  }
});
const excluded = (process.env.MAESTRO_EXCLUDE_TAGS ?? '')
  .split(',')
  .map(tag => tag.trim())
  .filter(tag => tag !== '');
const included = (process.env.MAESTRO_INCLUDE_TAGS ?? '')
  .split(',')
  .map(tag => tag.trim())
  .filter(tag => tag !== '');
const readable = flows.map(flow => ({
  flow,
  source: readFileSync(flow, 'utf8')
}));
const selected = readable
  .filter(({ source }) => {
    const tags = tagsOf(source);

    return included.length === 0
      ? ![...tags].some(tag => excluded.includes(tag))
      : [...tags].some(tag => included.includes(tag)) &&
          ![...tags].some(tag => excluded.includes(tag));
  })
  .map(entry => ({
    ...entry,
    name: headerValue(entry.source, 'name'),
    appId: headerValue(entry.source, 'appId')
  }));
const selectedDevice = process.env.MAESTRO_UDID ?? process.env.ANDROID_SERIAL;
const device = selectedDevice === undefined ? [] : ['--udid', selectedDevice];
const excludedFlags = excluded.flatMap(tag => ['--exclude-tags', tag]);
const maestro = resolveMaestro();

if (!existsSync(maestro)) {
  console.error(`The npm Maestro runner is missing at ${maestro}.`);
  process.exit(1);
}

/* The harness owns the run directory: artifacts land beside the rotated logs. */
const runRoot = process.env.E2E_RUN_DIR;

if (runRoot === undefined) {
  console.error('E2E_RUN_DIR is required.');
  process.exit(1);
}

const runDirectory = path.join(runRoot, 'maestro');

mkdirSync(runDirectory, { recursive: true });

const outputFlags = ['--test-output-dir', runDirectory];

/* Maestro may color its result lines; the escape is built from its code because
 * a literal control character is not allowed in the linted source. */
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const checked = new Set();

/* The stamp this run wrote, never an older one under the same root. */
function currentStamp() {
  if (!existsSync(runDirectory)) {
    return null;
  }

  const names = readdirSync(runDirectory, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort();
  const newest = names.at(-1);

  return newest === undefined ? null : path.join(runDirectory, newest);
}

/* The flow's own capture: Maestro writes a crash report when it sees one, and
 * the device log either way. */
function crashEvidence(logs, appId) {
  const crashPath = path.join(logs, 'crash-report.txt');
  const logPath = path.join(logs, 'device-logcat.txt');
  const crash = existsSync(crashPath) ? readFileSync(crashPath, 'utf8') : null;
  const deviceLog =
    crash === null && existsSync(logPath)
      ? readFileSync(logPath, 'utf8')
      : null;
  const text = crash ?? deviceLog;

  if (text === null) {
    return null;
  }

  const lines = text.split('\n');
  const signalAt = lines.findIndex(line => /Fatal signal \d+ \(/.test(line));
  /* The crash report is this app's own; the shared device log must follow a signal
   * with the app's tombstone header, since logcat names the process, not the package. */
  const scoped =
    signalAt !== -1 &&
    (crash !== null ||
      (appId !== null &&
        lines
          .slice(signalAt, signalAt + 60)
          .some(
            line =>
              line.includes(`>>> ${appId} <<<`) ||
              line.includes(`Cmdline: ${appId}`)
          )));

  const signal = scoped ? lines[signalAt] : null;
  const frame =
    signal === null
      ? null
      : (lines.slice(signalAt).find(line => line.includes('#00 ')) ?? null);

  return {
    signal,
    frame,
    anr: lines.find(line => line.includes(`ANR in ${appId}`)) ?? null,
    died:
      lines.find(
        line => line.includes(`Process ${appId} (`) && line.includes('has died')
      ) ?? null
  };
}

function messageOf(line) {
  const at = line.lastIndexOf('): ');

  return (at === -1 ? line : line.slice(at + 3)).trim();
}

/* One `pidof`: a missing process is the cheapest crash signal there is. An adb
 * failure is unknown, not a crash. */
function appIsGone(appId) {
  const result = spawnSync('adb', ['shell', 'pidof', appId], {
    encoding: 'utf8'
  });

  if (result.error !== undefined || result.status === null) {
    return null;
  }

  if ((result.stderr ?? '').trim() !== '') {
    return null;
  }

  if (result.status === 0) {
    return false;
  }

  return result.status === 1 ? true : null;
}

/* A clean assertion prints nothing: the report is only for a dead process or a
 * log that names this app. */
function reportCrash(entry) {
  const stamp = currentStamp();

  if (entry.name === null || stamp === null) {
    return;
  }

  const logs = path.join(stamp, entry.name, 'logs');
  const evidence = crashEvidence(logs, entry.appId);
  const gone = entry.appId === null ? null : appIsGone(entry.appId);
  const signal = evidence?.signal ?? null;
  const frame = evidence?.frame ?? null;
  const anr = evidence?.anr ?? null;
  const died = evidence?.died ?? null;

  if (signal === null && anr === null && gone !== true) {
    return;
  }

  const suffix = gone === true ? ' (the app process is gone)' : '';

  if (signal !== null) {
    console.error(`app crashed during "${entry.name}"${suffix}:`);
    console.error(`  ${messageOf(signal)}`);

    if (frame !== null) {
      console.error(`  ${messageOf(frame)}`);
    }

    return;
  }

  if (anr !== null) {
    console.error(`app was not responding during "${entry.name}"${suffix}:`);
    console.error(`  ${messageOf(anr)}`);
    return;
  }

  console.error(`app process was gone during "${entry.name}":`);
  console.error(`  pidof ${entry.appId} returned nothing`);

  if (died !== null) {
    console.error(`  ${messageOf(died)}`);
  }
}

/* A batch prints one result line per failed flow, and the flow's report is
 * complete by then; tee the stream so each failure is read. */
function watch(stream, output) {
  let pending = '';

  const read = text => {
    const clean = text.replace(ANSI, '').replace(/\r$/, '');
    const trimmed = clean.trimStart();

    if (!clean.startsWith('[Failed] ') && !trimmed.startsWith('✗ ')) {
      return;
    }

    const entry = selected.find(
      flow =>
        flow.name !== null &&
        (clean.startsWith(`[Failed] ${flow.name} (`) ||
          trimmed.startsWith(`✗ ${flow.name} `))
    );

    if (entry === undefined || checked.has(entry.flow)) {
      return;
    }

    checked.add(entry.flow);
    reportCrash(entry);
  };

  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    pending += chunk;

    const lines = pending.split('\n');
    pending = lines.pop() ?? '';

    for (const line of lines) {
      output.write(`${line}\n`);
      read(line);
    }
  });
  stream.on('end', () => {
    if (pending !== '') {
      output.write(pending);
      read(pending);
    }
  });
}

const count = (amount, noun) => `${amount} ${noun}${amount === 1 ? '' : 's'}`;
const flowFiles = selected.map(entry => entry.flow);

console.log(
  `maestro-runner test ${targets.join(' ')} (${count(selected.length, 'flow')})`
);

/* Reading the result lines costs Maestro its TTY, so the console gets its plain
 * renderer; the steps, results and summaries are the same. */
const child = spawn(
  maestro,
  [...device, 'test', ...excludedFlags, ...outputFlags, ...flowFiles],
  {
    cwd: packageRoot,
    stdio: ['inherit', 'pipe', 'pipe']
  }
);

watch(child.stdout, process.stdout);
watch(child.stderr, process.stderr);

child.on('error', error => {
  console.error(`${maestro}: ${error.message}`);
  process.exitCode = 1;
});

child.on('close', code => {
  process.exitCode = code ?? 1;

  if ((code ?? 1) === 0) {
    return;
  }

  /* A single flow gets no batch result line, so its failure is read here. */
  if (selected.length === 1 && !checked.has(selected[0].flow)) {
    checked.add(selected[0].flow);
    reportCrash(selected[0]);
  }

  const made = existsSync(runDirectory) ? readdirSync(runDirectory) : [];

  if (made.length === 0) {
    console.error(`maestro artifacts: ${runDirectory}`);
  } else {
    for (const name of made) {
      console.error(`maestro artifacts: ${path.join(runDirectory, name)}`);
    }
  }
});
