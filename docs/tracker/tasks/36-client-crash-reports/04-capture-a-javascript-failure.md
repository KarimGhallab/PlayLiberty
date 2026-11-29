# 04: Capture a JavaScript failure

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`03`](03-send-pending-reports-after-sign-in.md).

## Outcome

`FailureReporter` is the one release-only capture path: it normalizes the error, asks the store for the install id and device facts, uses the current route, player context, breadcrumbs and request ids, builds through `buildClientReport`, saves the report, acknowledges a native exit, then drains the uploader. `__DEV__` disables it and the global handlers.

`installGlobalFailureCapture` chains the previous global handler and records an uncaught error as `crash`; the Hermes rejection tracker records an unhandled rejection as `error`. `ReportRuntime` installs both handlers, reads the route from `useSegments`, captures a pending native exit, and keeps the sign-in and foreground upload. There is no render-error fallback or retry screen; the app keeps its platform error handling.

Tests: three reporter tests; four global handler tests; three route-trail tests; and five builder tests including the native trace. `pnpm run build`, `pnpm run lint:check`, and the full unit suite pass. The release-device acceptance (a forced error reaching SQLite) was not run because the release signing values are not present here.

See [`36-client-crash-reports`](../../specs/36-client-crash-reports.md).
