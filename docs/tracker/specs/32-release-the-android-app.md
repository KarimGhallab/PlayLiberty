# Release the Android app

Status: resolved
Labels: `enhancement`

Amended on 2026-11-29. The normal release is built, signed and published by GitHub Actions
([ADR 0015](../adr/0015-the-android-release-is-built-by-github-actions.md)). The local Gradle build remains the
fallback. The out-of-scope line that excluded a signing CI pipeline is removed.

## Problem Statement

The app exists as a development build that installs from a developer's machine. Nothing owns how it is signed, how
its version is decided, how it is built for the phone that will use it, or how an update is installed over it. A
sideloaded Android app is updated by installing a new APK over the old one, and that only keeps the account's data
when both are signed with the same key. Lose the key and every phone has to uninstall, losing its token, and
re-provision.

The second problem is that "fully implemented" is not observable until the app installs on the phone that will use
it. A release is a check, not a build: the APK must provision, stream, and keep playing with the screen off.

## Solution

One release procedure. A keystore generated once and held outside the repository, a version taken from the app's
package, and a release build that produces a signed APK. The normal build runs in GitHub Actions and publishes the
APK as a GitHub Release asset; the local Gradle build is the fallback. The procedure includes a documented install
and update path. The account sheet shows the running version so a person can tell which build they hold. A release
checklist proves the APK provisions, plays and survives the screen going off before it is handed to a phone.

## Implementation Decisions

- **The release is a local Gradle build, not a cloud build.** `expo prebuild` generates the Android project and
  `assembleRelease` produces the APK, with no EAS cloud build and no store submission. `Decided here:` the app is
  private, its origin is the owner's, and a cloud build would be a third party in the path of a private artifact.
  `Superseded on 2026-11-29:` [ADR 0015](../adr/0015-the-android-release-is-built-by-github-actions.md) makes the
  normal release a GitHub Actions build. The local build remains the fallback.
- **A version bump is the release trigger, and a workflow owns the normal build.** Every push to `main` runs the
  signed build in `.github/workflows/android-release.yml`. The job publishes `mobile-v<version>` when that release
  does not exist, and a pull request check requires a greater version when `apps/mobile/**`, a workspace package in
  the dependency closure of `@playliberty/mobile`, or `pnpm-lock.yaml` changes. The environment, the public
  repository's exposure and the rejected alternatives are owned by
  [ADR 0015](../adr/0015-the-android-release-is-built-by-github-actions.md).
- **The signing key is generated once, held outside the repository, and backed up.** In CI the key and its values
  are secrets of the `android-release` environment; a local build reads them from a properties file outside the
  tree. Nothing about it is committed. `Decided here:` losing the key means every install must be uninstalled and
  reinstalled, which loses the token and forces provisioning.
- **The version comes from the app's package, and the Android version code is derived from it.** One number decides
  both, so an APK cannot disagree with the package it was built from, and a release is one bump. `Decided here:` a
  hand-maintained integer is the field people forget, and the derived code is monotonic for any semver bump.
- **The development build keeps the debug key.** `Decided here:` signing every development build with the release key
  would put the key on every machine that builds. The consequence is recorded: a release installs over a development
  build only after an uninstall, which loses the token and re-runs provisioning.
- **The release artifact is a signed APK in a documented output path, with its diagnostics evidence beside it.**
  The release directory holds the APK, the built bundle, the Hermes map, the R8 mapping, the unstripped native
  libraries for each ABI and a build record. There is no app bundle, no store listing and no split by ABI; one APK
  installs on the phone. `Decided here:` the APK is the release asset, and the evidence is a workflow artifact kept
  30 days. The evidence never reaches the phone or the server.
- **The install and update paths are documented.** A fresh install is a file transfer and an install; an update is
  the same install over the existing app, which keeps its data when the key matches. An update never asks for a
  reinstall.
- **The account sheet shows the running version at its foot.** `Decided here:` the one screen the app owns that is
  not content is where a build number belongs, and it costs one line.
- **A release checklist is part of the procedure**, run on the phone that will use the app: install, provision,
  stream a track, let a track end with the screen off, open the account sheet and read the version, and check the
  diagnostics evidence in the workflow artifact. `Decided here:` the build publishes the release asset; the
  checklist decides the handover to a phone.
- **The release makes no third-party request.** No crash reporting service, analytics or telemetry, matching the
  product's private-instance principle. The client crash reports are first-party ([spec `36`](36-client-crash-reports.md)).
- **The minimum and target Android versions are the Expo SDK's defaults**, not re-decided here.
- **Inherited decisions are referenced, not restated:** the package id and the deep-link configuration are spec
  `19`'s and spec `30`'s; the provisioning flow is spec `20`'s; the background playback is spec `24`'s.

## Out of Scope

- A Play Store listing, an app bundle, and any store distribution.
- A hosted mobile build service such as EAS; GitHub Actions is the release build.
- Third-party crash reporting, analytics and telemetry.
- Beta channels, staged rollouts and an in-app updater.
- iOS builds and iOS distribution.
- Custom code shrinking or obfuscation beyond the release build's default minification; the release keeps the R8
  mapping for the diagnostics.
- A self-hosted runner for the release build.
