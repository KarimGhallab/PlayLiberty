# 05: Join a report to the server log by request id

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`03`](03-send-pending-reports-after-sign-in.md).

## What to build

The server returns `X-Request-Id` on every response, success and error, using the request id it already generates or accepts. The mobile transport exposes the response header to the failure path. The API error carries the request id when the header is present. A failed request breadcrumb stores the status and the request id. The report carries the last five request ids and statuses. A report and the server log line can be joined by the id.

The server body shape does not change. The error response gains the header. The normal request log keeps the id.

## Acceptance criteria

- [ ] A successful response carries the request id the server used.
- [ ] An error response carries the request id the server used.
- [ ] The mobile API error carries the id when the header is present.
- [ ] A failed request breadcrumb stores the status and the id.
- [ ] The report carries the last five request ids and statuses.
- [ ] A report's request id finds the matching server log line.

## Verification

`pnpm --filter @playliberty/server run test` and `pnpm --filter @playliberty/mobile run test`. On the emulator, cause a failed request, then a report, and grep the server log for the id from the report.
