# 02: Build and store a report on the phone

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`01`](01-accept-a-client-report.md).

## Outcome

`buildClientReport` is the pure builder. It redacts a token from a query value, an `Authorization` header, a bearer value, a `P-Access-Token` header and a URL's user info; keeps the spec's breadcrumb bound; truncates the stack to keep the serialized report within the spec's size cap; and computes a stable fingerprint from the kind, error name and message, route and raw stack.

`InstallIdStore` creates one UUID and keeps it through `SecureInstallIdStorage`. `PendingReportStore` writes one JSON file per report through `IReportFileStore`, with `ExpoReportFileStore` using the document directory. It enforces the spec's pending bound, oldest first, and reads and removes a report by id. `deviceFactsFrom` supplies the app version, versionCode, platform, OS version, model and brand; the ABI stays null until ticket 06.

Tests: four builder tests cover the full contract shape, redaction, the bounds and fingerprint stability; three store tests cover the pending bound and read/delete; two install tests cover creation, storage and replacement of a non-UUID; two device tests cover the live fields and the placeholders. The full mobile suite passes.

See [`35-client-crash-reports`](../../specs/35-client-crash-reports.md).
