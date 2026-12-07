# 54: A sync waits for a listing slot

**Status:** done
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The server admits at most `LIST_CONCURRENCY` source listings at once through one in-process FIFO listing gate on the app context. The setting defaults to 2 and accepts 1 to 4. The sync takes a slot before it reads its source, re-checks its run inside the slot, and releases the slot when the read settles, including an egress recovery retry. A full enqueue logs one line with the queue depth. The route still answers 202 at once and a duplicate still answers 409.

See [the listing gate ADR](../../adr/0016-the-listing-gate-bounds-source-listings.md) and [ARCHITECTURE.md](../../ARCHITECTURE.md).
