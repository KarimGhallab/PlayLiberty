import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import path from 'node:path';

/* Copies the release evidence beside the APK. Every missing artifact is named
 * before anything is written. */
export function collectReleaseArtifacts(options) {
  const apk = findApk(options.androidRoot);
  const bundle = findNamedFile(
    options.androidRoot,
    'index.android.bundle',
    'the JavaScript bundle'
  );
  const sourceMap = findNamedFile(
    options.androidRoot,
    'index.android.bundle.map',
    'the Hermes source map'
  );
  const mapping = findMapping(options.androidRoot);
  const nativeRoot = findNativeRoot(options.androidRoot);
  const nativeFiles = nativeFilesUnder(nativeRoot);

  rmSync(options.outputDir, { recursive: true, force: true });
  mkdirSync(options.outputDir, { recursive: true });

  const apkPath = path.join(
    options.outputDir,
    `playliberty-${options.version}.apk`
  );
  copyFileSync(apk, apkPath);
  copyFileSync(bundle, path.join(options.outputDir, 'index.android.bundle'));
  copyFileSync(
    sourceMap,
    path.join(options.outputDir, 'index.android.bundle.map')
  );
  copyFileSync(mapping, path.join(options.outputDir, 'mapping.txt'));

  for (const native of nativeFiles) {
    const destination = path.join(
      options.outputDir,
      'native',
      native.abi,
      native.name
    );
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(native.path, destination);
  }

  const buildRecord = {
    version: options.version,
    versionCode: options.versionCode,
    builtAt: options.builtAt,
    hermes: options.hermes,
    minify: options.minify
  };
  writeFileSync(
    path.join(options.outputDir, 'build.json'),
    `${JSON.stringify(buildRecord, null, 2)}\n`
  );

  return {
    apk: apkPath,
    bundle: path.join(options.outputDir, 'index.android.bundle'),
    sourceMap: path.join(options.outputDir, 'index.android.bundle.map'),
    mapping: path.join(options.outputDir, 'mapping.txt'),
    nativeRoot: path.join(options.outputDir, 'native'),
    buildRecord: path.join(options.outputDir, 'build.json')
  };
}

function findApk(androidRoot) {
  const preferred = path.join(
    androidRoot,
    'app',
    'build',
    'outputs',
    'apk',
    'release',
    'app-release.apk'
  );

  if (existsSync(preferred)) {
    return preferred;
  }

  const candidates = findFiles(
    path.join(androidRoot, 'app', 'build', 'outputs', 'apk'),
    file => file.endsWith('.apk')
  );

  if (candidates.length === 0) {
    throw new Error(
      `The release is missing the signed APK under ${path.join(androidRoot, 'app', 'build', 'outputs', 'apk')}.`
    );
  }

  return candidates[0];
}

function findNamedFile(androidRoot, name, label) {
  const candidates = findFiles(
    path.join(androidRoot, 'app', 'build'),
    file => path.basename(file) === name
  );

  if (candidates.length === 0) {
    throw new Error(`The release is missing ${label} (${name}).`);
  }

  return candidates.sort((left, right) => tier(left) - tier(right))[0];
}

function tier(file) {
  const normalized = file.split(path.sep).join('/');

  if (normalized.includes('/generated/')) {
    return 0;
  }

  if (normalized.includes('/intermediates/')) {
    return 1;
  }

  return 2;
}

function findMapping(androidRoot) {
  const preferred = path.join(
    androidRoot,
    'app',
    'build',
    'outputs',
    'mapping',
    'release',
    'mapping.txt'
  );

  if (existsSync(preferred)) {
    return preferred;
  }

  const candidates = findFiles(
    path.join(androidRoot, 'app', 'build', 'outputs', 'mapping'),
    file => path.basename(file) === 'mapping.txt'
  );

  if (candidates.length === 0) {
    throw new Error('The release is missing the R8 mapping (mapping.txt).');
  }

  return candidates[0];
}

function findNativeRoot(androidRoot) {
  const candidates = [
    path.join(
      androidRoot,
      'app',
      'build',
      'intermediates',
      'merged_native_libs',
      'release',
      'mergeReleaseNativeLibs',
      'out',
      'lib'
    ),
    path.join(
      androidRoot,
      'app',
      'build',
      'intermediates',
      'merged_native_libs',
      'release',
      'mergeReleaseNativeLibs',
      'out'
    ),
    path.join(
      androidRoot,
      'app',
      'build',
      'intermediates',
      'merged_jni_libs',
      'release',
      'mergeReleaseJniLibFolders',
      'out',
      'lib'
    )
  ];
  const direct = candidates.find(
    candidate => existsSync(candidate) && nativeFilesUnder(candidate).length > 0
  );

  if (direct !== undefined) {
    return direct;
  }

  const discovered = findDirectories(
    path.join(androidRoot, 'app', 'build', 'intermediates'),
    directory =>
      path.basename(directory) === 'lib' &&
      !directory.includes('stripped_native_libs') &&
      nativeFilesUnder(directory).length > 0
  );

  if (discovered.length === 0) {
    throw new Error(
      'The release is missing the unstripped native libraries (lib/<abi>/*.so).'
    );
  }

  return discovered[0];
}

function nativeFilesUnder(root) {
  if (!existsSync(root)) {
    return [];
  }

  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    if (!entry.isDirectory()) {
      return [];
    }

    const abi = entry.name;
    const abiDirectory = path.join(root, abi);

    return readdirSync(abiDirectory, { withFileTypes: true })
      .filter(file => file.isFile() && file.name.endsWith('.so'))
      .map(file => ({
        abi,
        name: file.name,
        path: path.join(abiDirectory, file.name)
      }));
  });
}

function findFiles(root, predicate) {
  if (!existsSync(root)) {
    return [];
  }

  const found = [];

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const entryPath = path.join(root, entry.name);

    if (entry.isDirectory()) {
      found.push(...findFiles(entryPath, predicate));
    } else if (entry.isFile() && predicate(entryPath)) {
      found.push(entryPath);
    }
  }

  return found;
}

function findDirectories(root, predicate) {
  if (!existsSync(root)) {
    return [];
  }

  const found = [];

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }

    const entryPath = path.join(root, entry.name);

    if (predicate(entryPath)) {
      found.push(entryPath);
    }

    found.push(...findDirectories(entryPath, predicate));
  }

  return found;
}
