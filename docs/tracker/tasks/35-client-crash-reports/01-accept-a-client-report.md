# 01: Accept a client report on the server

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None.

## Outcome

`ClientReportSchema` and `ClientReportAcceptedSchema` live in `packages/contracts`, and `POST /api/v1/diagnostics/reports` is declared once at `endpoints.clientReport`. The route passes the existing identity and CSRF hooks, takes the account from `request.account`, answers a failed parse with the invalid-request problem, and inserts through `storeClientReport` with `onConflictDoNothing`, answering 202 with the report id.

Migration `0010_zippy_texas_twister.sql` adds `client_report`: the report id is the primary key, the account has a cascade foreign key, the breadcrumbs, request ids, player and native exit are JSON text, and the two indexes are `(fingerprint, received_at)` and `received_at`. `pruneClientReports` runs from the existing prune tick and deletes rows past the spec's retention.

Nine app-over-SQLite tests cover the accepted row, duplicate idempotency, the missing client header, the malformed body, the body limit, the ignored unknown field, the account cascade, the grouped count with first and last seen, the indexes and the prune. The full server suite passes.

See [`35-client-crash-reports`](../../specs/35-client-crash-reports.md).
