# 06: Capture a native exit on Android 11 and later

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`03`](03-send-pending-reports-after-sign-in.md).

## What to build

A custom Expo config plugin and Android native module that read `ApplicationExitInfo` at startup on Android 11 and later. The module stores the last exit reason, timestamp, description and, when present, the ANR trace. The next report carries the last exit as context, or as its own `crash` report when the process ended. The module also answers the ABI, which the report builder reads from ticket 02. The reason set includes `REASON_CRASH`, `REASON_CRASH_NATIVE`, `REASON_ANR`, `REASON_LOW_MEMORY` and `REASON_SIGNALED`.

Android 7 to 10 has no `ApplicationExitInfo`. No native report is expected from those versions. A Java default uncaught handler is not part of this ticket. The boundary is written in the diagnostics runbook by ticket 08.

The module is part of the release build. The acceptance test forces a native crash on an Android 11 or later emulator, starts the app again, signs in and checks the next report in SQLite.

## Acceptance criteria

- [ ] A forced native crash produces a report with the exit reason and the trace.
- [ ] A normal app stop does not produce a crash report.
- [ ] The report carries the ABI.
- [ ] The Android 7 to 10 boundary is stated in the spec.
- [ ] The release build includes the native module.

## Verification

The emulator acceptance test: force a native crash, restart the app, sign in, run the grouped query and read the report. `pnpm --filter @playliberty/mobile run test` must stay green. There is no Jest seam for the platform reader.
