# 03: Send pending reports after sign-in

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`02`](02-build-and-store-a-report-on-the-phone.md).

## Outcome

`ReportUploader` drains pending reports oldest first, after `hasSession`, with one drain in flight. A 2xx response deletes the report, so a duplicate 202 is a success. A 401 or 403 stops and keeps the remaining reports. A 413 or another 4xx drops the report and continues. A network failure or a 5xx response retries with the default 1, 2 and 4 second delays, then keeps the report for the next foreground. `sendClientReport` posts one report to `endpoints.clientReport.path` with the mobile client header and the credential headers.

`clientReportRuntime` builds the store, install id and uploader once. The root layout's `ReportUpload` drains when the session becomes signed in and when the app returns to the foreground; it draws nothing and swallows failures. Nine uploader tests cover the session gate, the 2xx delete, network retry, persistent 5xx, 401 and 403, 400 and 413, and the single drain. The full mobile and server suites pass.

See [`35-client-crash-reports`](../../specs/35-client-crash-reports.md).
