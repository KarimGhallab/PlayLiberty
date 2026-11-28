# 08: Symbolicate a report and read it with SQL

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`01`](01-accept-a-client-report.md) and [`07`](07-keep-the-release-artifacts.md).

## Outcome

The diagnostics runbook is `docs/runbooks/client-crash-reports.md`; it carries the queries, the symbolication
commands and the Android boundary.

`apps/mobile/scripts/symbolicate-js.mjs` resolves the Metro symbolicate package Expo already depends on. The Android
release runbook names the artifact directory, adds the Artifacts checklist row and links the diagnostics runbook.
Spec 32 now records the diagnostics evidence beside the APK and its checklist row.

Verification used a seeded SQLite database and the artifacts from the throwaway release build: the grouped query
returned the expected count, first and last seen, newest id and route; the detail query printed the stack, breadcrumbs,
request ids and player context; the JS stack mapped to its source file and line; an obfuscated frame mapped to
`android.support.v4.media.session.IMediaControllerCallback.onPlaybackStateChanged`; and a native address mapped to
`facebook::react::RawPropsParser::prepare<...>()` with its source line.

See [`36-client-crash-reports`](../../specs/36-client-crash-reports.md).
