# 04: Capture a JavaScript failure

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`03`](03-send-pending-reports-after-sign-in.md).

## What to build

The root error boundary, the global JavaScript handler and the unhandled promise rejection tracker. The boundary wraps the app, records one report before it renders a plain fallback with a retry action. The retry re-renders the app. The global handler records an uncaught JavaScript error that the boundary does not see. The rejection tracker records an `error` report. The reporter runs in the release build only. The development build keeps Metro and logcat.

The report uses the builder and the store from ticket 02 and the uploader from ticket 03. The end-to-end proof is a forced JavaScript error in a release build on the emulator. The fallback appears, the report reaches SQLite after the session, and the row is readable.

## Acceptance criteria

- [ ] A render error shows the fallback and records one report.
- [ ] The retry action re-renders the app.
- [ ] An uncaught JavaScript error outside the boundary records one report.
- [ ] An unhandled promise rejection records one `error` report.
- [ ] The reporter does nothing in the development build.
- [ ] A forced error in a release build reaches SQLite after a valid session.

## Verification

`pnpm --filter @playliberty/mobile run test`. On the emulator, build the release APK, install it, sign in, force the render error and run the grouped query. The row must be present.
