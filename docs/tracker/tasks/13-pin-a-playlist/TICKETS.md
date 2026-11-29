# 13: Pin a playlist

Tickets for [`13-pin-a-playlist`](../../specs/13-pin-a-playlist.md). The server tickets are verifiable through the API; the web tickets through the screen and its tests. One set, `01` to `05`, with the journey last.

| Ticket                                                                                  | Status     | Blocked by                                         | Blocks                                             |
| --------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------- | -------------------------------------------------- |
| [`01-the-pin-on-a-playlist`](01-the-pin-on-a-playlist.md)                               | resolved   | none                                               | [`02`](02-the-pinned-section-and-the-menu-item.md) |
| [`02-the-pinned-section-and-the-menu-item`](02-the-pinned-section-and-the-menu-item.md) | resolved   | [`01`](01-the-pin-on-a-playlist.md)                | [`05`](05-the-pinned-gallery-journey.md)           |
| [`03-the-pin-on-the-cover`](03-the-pin-on-the-cover.md)                                 | superseded | [`02`](02-the-pinned-section-and-the-menu-item.md) | none                                               |
| [`04-the-section-and-the-glyphs`](04-the-section-and-the-glyphs.md)                     | resolved   | none                                               | none                                               |
| [`05-the-pinned-gallery-journey`](05-the-pinned-gallery-journey.md)                     | resolved   | [`02`](02-the-pinned-section-and-the-menu-item.md) | none                                               |

## Conventions

The ticket rules are [TASKS_TRACKER.md's](../TASKS_TRACKER.md#conventions). `04` can start alongside the set. The server tickets are tracer bullets through the contract, the database, the service and its tests; the web tickets through the screen, its read, its store and its tests.

- The documentation this spec decided is already amended: "favorites" has left the three non-goal lists, the glossary carries the `Pin` row and its mix-up pair, the library spec carries its forward pointer, and the design work carries the section on the pinned section. No ticket repeats it.
