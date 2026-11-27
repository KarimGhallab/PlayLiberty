# 35: Client crash reports

Tickets for [`35-client-crash-reports`](../../specs/35-client-crash-reports.md).

| Ticket                                                                              | Status          | Blocked by   | Blocks         |
| ----------------------------------------------------------------------------------- | --------------- | ------------ | -------------- |
| [`01-accept-a-client-report`](01-accept-a-client-report.md)                         | ready-for-agent | none         | [`02`](02-build-and-store-a-report-on-the-phone.md), [`08`](08-symbolicate-a-report-and-read-it-with-sql.md) |
| [`02-build-and-store-a-report-on-the-phone`](02-build-and-store-a-report-on-the-phone.md) | ready-for-agent | [`01`](01-accept-a-client-report.md) | [`03`](03-send-pending-reports-after-sign-in.md) |
| [`03-send-pending-reports-after-sign-in`](03-send-pending-reports-after-sign-in.md) | ready-for-agent | [`02`](02-build-and-store-a-report-on-the-phone.md) | [`04`](04-capture-a-javascript-failure.md), [`05`](05-join-a-report-to-the-server-log-by-request-id.md), [`06`](06-capture-a-native-exit.md) |
| [`04-capture-a-javascript-failure`](04-capture-a-javascript-failure.md)             | ready-for-agent | [`03`](03-send-pending-reports-after-sign-in.md) | none           |
| [`05-join-a-report-to-the-server-log-by-request-id`](05-join-a-report-to-the-server-log-by-request-id.md) | ready-for-agent | [`03`](03-send-pending-reports-after-sign-in.md) | none           |
| [`06-capture-a-native-exit`](06-capture-a-native-exit.md)                           | ready-for-agent | [`03`](03-send-pending-reports-after-sign-in.md) | none           |
| [`07-keep-the-release-artifacts`](07-keep-the-release-artifacts.md)                 | ready-for-agent | none         | [`08`](08-symbolicate-a-report-and-read-it-with-sql.md) |
| [`08-symbolicate-a-report-and-read-it-with-sql`](08-symbolicate-a-report-and-read-it-with-sql.md) | ready-for-agent | [`01`](01-accept-a-client-report.md), [`07`](07-keep-the-release-artifacts.md) | none |

## Conventions

- One file per ticket, numbered in dependency order, blockers first.
- A ticket with no blockers can start immediately; the frontier is 01 and 07.
- Resolve a ticket by recording its outcome in the ticket and updating its row here. Do not delete it.
