# 35: Client crash reports

Tickets for [`35-client-crash-reports`](../../specs/35-client-crash-reports.md).

| Ticket                                                                                                    | Status   | Blocked by                                                                     | Blocks                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [`01-accept-a-client-report`](01-accept-a-client-report.md)                                               | resolved | none                                                                           | [`02`](02-build-and-store-a-report-on-the-phone.md), [`08`](08-symbolicate-a-report-and-read-it-with-sql.md)                                 |
| [`02-build-and-store-a-report-on-the-phone`](02-build-and-store-a-report-on-the-phone.md)                 | resolved | [`01`](01-accept-a-client-report.md)                                           | [`03`](03-send-pending-reports-after-sign-in.md)                                                                                             |
| [`03-send-pending-reports-after-sign-in`](03-send-pending-reports-after-sign-in.md)                       | resolved | [`02`](02-build-and-store-a-report-on-the-phone.md)                            | [`04`](04-capture-a-javascript-failure.md), [`05`](05-join-a-report-to-the-server-log-by-request-id.md), [`06`](06-capture-a-native-exit.md) |
| [`04-capture-a-javascript-failure`](04-capture-a-javascript-failure.md)                                   | resolved | [`03`](03-send-pending-reports-after-sign-in.md)                               | none                                                                                                                                         |
| [`05-join-a-report-to-the-server-log-by-request-id`](05-join-a-report-to-the-server-log-by-request-id.md) | resolved | [`03`](03-send-pending-reports-after-sign-in.md)                               | none                                                                                                                                         |
| [`06-capture-a-native-exit`](06-capture-a-native-exit.md)                                                 | resolved | [`03`](03-send-pending-reports-after-sign-in.md)                               | none                                                                                                                                         |
| [`07-keep-the-release-artifacts`](07-keep-the-release-artifacts.md)                                       | resolved | none                                                                           | [`08`](08-symbolicate-a-report-and-read-it-with-sql.md)                                                                                      |
| [`08-symbolicate-a-report-and-read-it-with-sql`](08-symbolicate-a-report-and-read-it-with-sql.md)         | resolved | [`01`](01-accept-a-client-report.md), [`07`](07-keep-the-release-artifacts.md) | none                                                                                                                                         |

## Conventions

- One file per ticket, numbered in dependency order, blockers first.
- A ticket with no unblocked blocker can start immediately; all eight tickets are resolved.
- Resolve a ticket by recording its outcome in the ticket and updating its row here. Do not delete it.
