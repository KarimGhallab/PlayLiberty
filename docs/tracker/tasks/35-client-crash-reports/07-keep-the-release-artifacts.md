# 07: Keep the release artifacts

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None.

## Outcome

The release now writes one directory, `apps/mobile/dist/playliberty-<version>/`, holding the APK and the diagnostics
evidence spec 32 defines. The build record carries version, versionCode, build time, the Hermes flag and the minify
flag. The script fails before writing when the build
is not Hermes or not minified, and the collector fails, naming the missing artifact.
The APK is checked with `unzip -l` for map, mapping and symbol entries. The artifacts stay on the build host.

`collectReleaseArtifacts` is a pure module with three Node tests: the full copy and build record, a missing R8 mapping,
and a missing native library set. A release build with a throwaway key completed; the collector produced the directory,
`build.json` recorded `versionCode` 1000, the APK had no map or symbol entry, and the APK's `libappmodules.so` was
stripped beside the larger unstripped copy.

See [`35-client-crash-reports`](../../specs/35-client-crash-reports.md).
