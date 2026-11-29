# 06: Prune orphans

Tickets for [`06-prune-orphans`](../../specs/06-prune-orphans.md). This spec has no client clause at all, so every ticket is verifiable through the service and the media root.

| Ticket                                                            | Status   | Blocked by                              | Blocks                             |
| ----------------------------------------------------------------- | -------- | --------------------------------------- | ---------------------------------- |
| [`01-prune-the-orphaned-tracks`](01-prune-the-orphaned-tracks.md) | resolved | none                                    | [`02`](02-stop-a-prune-cleanly.md) |
| [`02-stop-a-prune-cleanly`](02-stop-a-prune-cleanly.md)           | resolved | [`01`](01-prune-the-orphaned-tracks.md) | none                               |

## Conventions

The ticket rules are [TASKS_TRACKER.md's](../TASKS_TRACKER.md#conventions). This set's tracer bullets run through the service, the scheduler and its tests.
