# Android release runbook

This runbook builds, publishes, installs and updates the signed Android APK. The normal path is the GitHub Actions
release. The local build is the fallback. The decisions are owned by
[`32-release-the-android-app`](../tracker/specs/32-release-the-android-app.md) and
[ADR 0015](../adr/0015-the-android-release-is-built-by-github-actions.md).

## The normal release

1. Bump the `version` in `apps/mobile/package.json` in the pull request that ships. Pull request CI fails when the
   mobile bundle, a workspace package it depends on, or `pnpm-lock.yaml` changes without a bump.
2. Merge the pull request. The `Android release` workflow runs on every push to `main`.
3. The workflow builds the APK. When the GitHub Release `mobile-v<version>` does not exist, it publishes the APK as
   the only asset and keeps the release evidence as a workflow artifact for 30 days. When the release exists, it
   builds and skips publication.
4. Download `playliberty-<version>.apk` from the release page.
5. Run [the release checklist](#the-release-checklist) on the phone that will use the app. The APK is not handed
   over until every row passes.

The repository is public, so the release, its APK and its evidence artifact are public. The APK carries the instance
origin and no credential, and the instance still authenticates every request at the Pangolin edge. The signing key
stays in the environment secrets and never enters the worktree, a log or an artifact.

### The one-time repository setup

Create the environment `android-release` in the repository settings. Add a deployment branch rule that allows only
`main`. Do not add required reviewers unless you want every release to wait for approval. Add these environment
secrets:

| Secret                                | Value                                             |
| ------------------------------------- | ------------------------------------------------- |
| `PLAYLIBERTY_RELEASE_KEYSTORE_BASE64` | The release keystore, base64 with no line breaks. |
| `PLAYLIBERTY_RELEASE_STORE_PASSWORD`  | The store password, on one line.                  |
| `PLAYLIBERTY_RELEASE_KEY_ALIAS`       | `playliberty`.                                    |
| `PLAYLIBERTY_RELEASE_KEY_PASSWORD`    | The key password, on one line.                    |

Add this repository variable:

| Variable                   | Value                                                     |
| -------------------------- | --------------------------------------------------------- |
| `PLAYLIBERTY_API_BASE_URL` | The instance's public HTTPS origin, with no trailing `/`. |

Encode the keystore on Linux:

```sh
base64 -w0 ~/.config/playliberty/playliberty-release.jks
```

On macOS:

```sh
base64 -i ~/.config/playliberty/playliberty-release.jks | tr -d '\n'
```

Do not commit the keystore or its passwords. Do not print a secret in a workflow step.

### The release evidence

The workflow uploads the release directory without the APK: `index.android.bundle`,
`index.android.bundle.map`, `mapping.txt`, `native/<abi>/*.so` and `build.json`. Download it from the run's
Artifacts section. It is kept 30 days. Read a report with the
[client crash reports runbook](client-crash-reports.md).

### When the workflow fails

A failed build publishes nothing and the run is red. Fix the cause and push to `main`; the next run builds again.
If the build succeeds and publication fails, rerun the job. The release does not exist, so the rerun publishes it.
If a published APK is wrong, bump the version in a new pull request. Do not replace the asset of an existing release
and do not reuse a version.

## The local fallback

Use the local build when GitHub Actions is unavailable or when you must build on the host. It produces the same
signed APK. Publish the same release after the build so the version is claimed.

### Prerequisites

- The toolchain pinned in `mise.toml`: Node, pnpm, JDK 21 and the Android SDK. Run `mise install`.
- `unzip`, for the release check that the APK carries no map or symbol file.
- `ANDROID_HOME` exported to the SDK root that holds the platform and build tools the generated project asks for.
- `adb` on `PATH` for the USB path, or a file manager on the phone.
- The instance's public HTTPS origin. The app's API base and its App Links use this origin.
- The release keystore and its properties file, both outside the repository.
- The `gh` CLI, authenticated, to publish the release.

### The signing key

Generate the key once. The certificate must outlive every phone that will install the app; 10000 days is about 27
years.

```sh
mkdir -p ~/.config/playliberty
keytool -genkeypair -v \
  -keystore ~/.config/playliberty/playliberty-release.jks \
  -alias playliberty \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass '<store password>' -keypass '<key password>' \
  -dname 'CN=PlayLiberty, O=PlayLiberty, C=US'
```

Write `~/.config/playliberty/android-release.properties`:

```properties
PLAYLIBERTY_RELEASE_STORE_FILE=/home/<user>/.config/playliberty/playliberty-release.jks
PLAYLIBERTY_RELEASE_STORE_PASSWORD=<store password>
PLAYLIBERTY_RELEASE_KEY_ALIAS=playliberty
PLAYLIBERTY_RELEASE_KEY_PASSWORD=<key password>
```

The release command rejects a properties file or a keystore inside the worktree. Keep the passwords in a password
manager and in the `android-release` environment secrets.

Back up the keystore and the passwords to two offline places. The key is the app's identity: an update installs over
an existing app only when both are signed with the same key. If the key is lost, every phone must uninstall the app,
which deletes its token and local state, and provisioning must run again.

### Build

Build the workspace packages first. The mobile bundle resolves them from `dist/`.

```sh
pnpm run build
export EXPO_PUBLIC_API_BASE_URL=https://<instance origin>
pnpm mobile:release
```

The command runs `expo prebuild` and the Gradle release build, then writes one release directory:

```text
apps/mobile/dist/playliberty-<version>/
  playliberty-<version>.apk
  index.android.bundle
  index.android.bundle.map
  mapping.txt
  native/<abi>/*.so
  build.json
```

The version is the mobile package's version. Bump it once for a release; the Android version name and the derived
version code follow it. `build.json` records the version, versionCode, build time, Hermes flag and minify flag. The
evidence stays on the build host for a local build, or in the workflow artifact for a CI release. It is not packaged
in the APK. Read a report with the [client crash reports runbook](client-crash-reports.md).

The artifact is one universal APK: there is no app bundle and no per-ABI split.

The command fails, naming the cause, when the public origin is missing or not HTTPS, when a signing value is missing,
when the properties file or the keystore is inside the repository, when the build is not Hermes or not minified, or
when the APK, Hermes map, R8 mapping, JavaScript bundle or an ABI's unstripped libraries are missing.
`PLAYLIBERTY_RELEASE_PROPERTIES` overrides the properties file path.

The debug build is unaffected: it is signed with the debug key and needs none of these values.

### Publish

Publish the built APK so the version is claimed:

```sh
gh release create "mobile-v<version>" \
  "apps/mobile/dist/playliberty-<version>/playliberty-<version>.apk" \
  --title "PlayLiberté <version>" \
  --generate-notes
```

The command fails when the release exists. That is the guard against two APKs for one version.

## Install

### A fresh install

1. Get `playliberty-<version>.apk` from the release page, or from
   `apps/mobile/dist/playliberty-<version>/` after a local build. Transfer it to the phone. Over USB:

   ```sh
   adb install /path/to/playliberty-<version>.apk
   ```

   Or copy the file to the phone and open it, allowing installs from that source when Android asks.

2. Open the app and tap **Sign in**. Finish the sign-in in the browser; the browser returns to the app.
3. The library appears. Grant the notification permission when Android asks; background playback needs it.

### An update

Do not uninstall. Install the next release over the app:

```sh
adb install -r /path/to/playliberty-<version>.apk
```

Or open the new file on the phone and install it over the existing app. The app's data, token and playlists survive
when the key matches, and no sign-in is asked for.

### Moving from a development build

A development build is signed with the debug key. A release installs over it only after an uninstall:

```sh
adb uninstall dev.playliberty.app
adb install /path/to/playliberty-<version>.apk
```

The uninstall deletes the token and local state; sign in again. This is the one path that re-provisions the phone.

If an install fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, the installed app was signed with another key. Restore
the original keystore from backup; uninstalling is the only alternative and loses the data.

## The release checklist

Run every check on the phone that will use the app. Record the version and each result on the release page. The
workflow publishes the APK before this checklist runs. The checklist decides the handover, not the publication.

| Check          | How                                                                                            | Pass                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Install        | Install the APK on the phone.                                                                  | The app opens.                                                                                            |
| Provision      | Tap **Sign in**, finish in the browser, return to the app.                                     | The library appears.                                                                                      |
| Stream         | Open a playlist with at least two playable tracks and start the first.                         | Audio plays.                                                                                              |
| Screen off     | Seek to within ten seconds of the track's end, turn the screen off, wait through the boundary. | The next track starts with the screen off.                                                                |
| Version        | Open the account sheet.                                                                        | The foot reads `Version <version>` and matches the APK.                                                   |
| Update         | Bump the version, publish, install with `-r`, open the app and the account sheet.              | The session and playlists survive and the foot shows the new version.                                     |
| Artifacts      | Read the evidence's `build.json`; run `unzip -l` on the APK.                                   | The bundle, map, mapping, native libraries and build record are there; the APK has no map or symbol file. |
| No third party | Note any crash reporting, analytics prompt or unexpected account request during the run.       | None appears.                                                                                             |

The APK is not handed over to a phone until every row passes.
