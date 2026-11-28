# 05: Join a report to the server log by request id

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`03`](03-send-pending-reports-after-sign-in.md).

## Outcome

`REQUEST_ID_HEADER` is shared from `packages/contracts`. The server adds it to every Fastify response through an `onSend` hook, and to the hijacked SSE response in `eventRoutes`; the request log keeps the same id. `ApiError` carries the response's `X-Request-Id`, and the mobile `tokenAdapter` exposes each final failed response to `onFailure`.

`ReportTrail` records a failed request as an `api_failure` breadcrumb with the status and request id, and keeps the recent request ids. `configureMobileApiClient` wires the trail into the transport; `FailureReporter` reads the trail into every report. The report and the server log line can therefore be joined by the id.

Tests: three server header tests cover a supplied id on success, the same on an error, and a generated id; the transport test covers the id on `ApiError`; the token adapter test covers the failure hook and the successful renewal; three trail tests cover the breadcrumb, the request-id bound and the absent-id case. The emulator log-grep acceptance was not run.

See [`35-client-crash-reports`](../../specs/35-client-crash-reports.md).
