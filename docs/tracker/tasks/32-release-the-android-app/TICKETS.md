# 32: Release the Android app

Tickets for [`32-release-the-android-app`](../../specs/32-release-the-android-app.md).

| Ticket                                                                                                            | Status   | Blocked by                                                      | Blocks                                                       |
| ----------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------- | ------------------------------------------------------------ |
| [`01-one-version-number-and-the-account-sheet-shows-it`](01-one-version-number-and-the-account-sheet-shows-it.md) | resolved | none                                                            | [`02`](02-a-signed-release-apk-from-a-local-gradle-build.md) |
| [`02-a-signed-release-apk-from-a-local-gradle-build`](02-a-signed-release-apk-from-a-local-gradle-build.md)       | resolved | [`01`](01-one-version-number-and-the-account-sheet-shows-it.md) | [`03`](03-the-release-runbook-and-the-phone-check.md)        |
| [`03-the-release-runbook-and-the-phone-check`](03-the-release-runbook-and-the-phone-check.md)                     | resolved | none                                                            | none                                                         |

## Conventions

The ticket rules are [TASKS_TRACKER.md's](../TASKS_TRACKER.md#conventions). The normal release is built and signed by GitHub Actions on every push to `main`; the local build remains the fallback.
