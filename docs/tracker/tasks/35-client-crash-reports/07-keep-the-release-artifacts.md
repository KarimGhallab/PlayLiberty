# 07: Keep the release artifacts

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## What to build

The release build keeps the evidence it needs to symbolicate a report. The release script copies the Hermes source map, the R8 mapping, the unstripped native libraries for each ABI, the built JavaScript bundle and a build record next to the APK, in one release directory. The build record holds the version, versionCode, build SHA, build time, Hermes flag and minify flag. The release build fails when a required artifact is missing, with a message that names the artifact. The build SHA reaches the app, so the report names the exact build.

The artifacts stay on the build host. They are not packaged in the APK and not uploaded to the server. The APK stays minified and stripped.

The copy step is a pure function if the release script is split for it. The pure function has a test that covers the required set and the failure when one is missing. If the script stays monolithic, the release checklist is the verification and the spec records that.

The release checklist gains one row: the artifacts are present.

## Acceptance criteria

- [ ] A release build writes the APK and the artifacts in one release directory.
- [ ] The build record has the version, versionCode, build SHA, build time, Hermes flag and minify flag.
- [ ] A missing required artifact fails the build with a clear message.
- [ ] The app's build info exposes the build SHA from the release build, and the report field is wired to that value.
- [ ] The APK contains no map and no symbol file.
- [ ] The release checklist names the artifacts.

## Verification

Run the release build on a machine with the signing values. Inspect the release directory and the APK. If the copy step is split, run its Node test. The app's build info test shows the same build SHA as the build record.
