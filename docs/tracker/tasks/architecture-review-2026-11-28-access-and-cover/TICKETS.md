# Architecture review 2026-11-28: access and cover

Tickets for the second architecture review of 28 November 2026. The set deepens two modules: the server access act and the player cover chain. The report behind this set lives outside the repository at `/tmp/architecture-review-20261128-165229.html`.

| Ticket                                                                                                          | Status   | Blocked by | Blocks |
| --------------------------------------------------------------------------------------------------------------- | -------- | ---------- | ------ |
| [`01-one-access-act-produces-the-grant-or-the-refusal`](01-one-access-act-produces-the-grant-or-the-refusal.md) | resolved | none       | none   |
| [`02-one-cover-chain-for-every-player-surface`](02-one-cover-chain-for-every-player-surface.md)                 | resolved | none       | none   |

## Conventions

The ticket rules are [TASKS_TRACKER.md's](../TASKS_TRACKER.md#conventions). The set numbers by severity, as an audit set.

- `01` hardened the access act. A write service takes the grant or refusal from the entry, not from the route that happens to call it.
- `02` fixed the cover order. Every player surface reads one chain.

All two tickets are resolved.
