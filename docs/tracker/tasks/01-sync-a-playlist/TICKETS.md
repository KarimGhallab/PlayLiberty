# 01: Sync a playlist

Tickets for [`01-sync-a-playlist`](../../specs/01-sync-a-playlist.md). This spec is server-only, so every ticket is verifiable through the API.

| Ticket                                                                    | Status | Blocked by                                  | Blocks                                                                                                          |
| ------------------------------------------------------------------------- | ------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [`01-create-a-synced-playlist`](01-create-a-synced-playlist.md)           | done   | none                                        | [`02`](02-resync-without-duplicating.md), [`06`](06-paste-a-single-video.md)                                    |
| [`02-resync-without-duplicating`](02-resync-without-duplicating.md)       | done   | [`01`](01-create-a-synced-playlist.md)      | [`03`](03-retain-a-remote-removed-track.md), [`04`](04-honour-a-suppression.md), [`07`](07-authorize-a-sync.md) |
| [`03-retain-a-remote-removed-track`](03-retain-a-remote-removed-track.md) | done   | [`02`](02-resync-without-duplicating.md)    | [`05`](05-a-failed-sync-changes-nothing.md)                                                                     |
| [`04-honour-a-suppression`](04-honour-a-suppression.md)                   | done   | [`02`](02-resync-without-duplicating.md)    | none                                                                                                            |
| [`05-a-failed-sync-changes-nothing`](05-a-failed-sync-changes-nothing.md) | done   | [`03`](03-retain-a-remote-removed-track.md) | none                                                                                                            |
| [`06-paste-a-single-video`](06-paste-a-single-video.md)                   | done   | [`01`](01-create-a-synced-playlist.md)      | none                                                                                                            |
| [`07-authorize-a-sync`](07-authorize-a-sync.md)                           | done   | [`02`](02-resync-without-duplicating.md)    | none                                                                                                            |

## Conventions

The ticket rules are [TASKS_TRACKER.md's](../TASKS_TRACKER.md#conventions). This set's tracer bullets run through the API and its tests.
