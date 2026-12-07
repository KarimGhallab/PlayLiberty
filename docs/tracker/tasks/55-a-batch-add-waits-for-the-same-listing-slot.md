# 55: A batch add waits for the same listing slot

**Status:** done
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The batch add takes a slot from the same listing gate before it reads a new video's source. A full gate makes the add wait, and the cap counts the sync and the batch add together. An add with no writable playlist still reads nothing.

See [the listing gate ADR](../../adr/0016-the-listing-gate-bounds-source-listings.md) and [ARCHITECTURE.md](../../ARCHITECTURE.md).
