# 05: One runtime for client reports

**Status:** resolved
**Labels:** `bug`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## Outcome

`apps/mobile/src/diagnostics/diagnosticsRuntime.ts` is the one runtime. It owns the report trail and exposes capture, route, API failure, drain, session end and the pending native exit. `diagnostics.ts` composes the production runtime once, and `DiagnosticsMount` is the thin React mount.

The file store (`IReportFileStore`), the capture store (`IClientReportStore`), the drain queue (`IReportQueue`), the HTTP transport (`SendClientReport`) and the session (`SessionSource`) are ports. The runtime subscribes to the session and clears the route, breadcrumbs and request ids on sign-out. The API client receives `recordApiFailure` from the composition instead of importing a trail.

`ReportUploader` re-reads the pending queue after each batch, so a report saved during a drain is sent before that drain completes. `FailureReporter`, `ReportRuntime`, `clientReportRuntime` and the global trail are deleted. The report shape and the server route are unchanged.

Verification: `pnpm run mobile:typecheck`, `pnpm run build`, `pnpm run lint:check` and `pnpm run test:unit` pass. The diagnostics suites ran 39 tests, including the mid-drain report and the sign-out clear. No device smoke ran; the headless suites are the proof here.
