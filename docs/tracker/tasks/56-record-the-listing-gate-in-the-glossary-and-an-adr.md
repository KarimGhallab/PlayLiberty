# 56: Record the listing gate in the glossary and an ADR

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`54`](54-a-sync-waits-for-a-listing-slot.md), [`55`](55-a-batch-add-waits-for-the-same-listing-slot.md)

## What to build

Record the decision that the server bounds source listings.

The glossary must define two terms under Egress, one meaning each:

- Listing gate: the in-process FIFO gate that admits at most `LIST_CONCURRENCY` source listings at once.
- Listing slot: one admission from the listing gate, held for the duration of one source read.

The ADR must record the bound, the FIFO order, the in-process scope, the absence of per-account fairness, the absence of a queue length cap, and the absence of a wait timeout. It must record the restart behavior and the held slot during a recovery switch.

The ADR must record the rejected alternatives: a database-backed run queue with a queued run status, per-account fairness, and a client-side batch loop as the only bound.

The ADR must state why the bound sits on listings and not on HTTP requests. A sync request writes one run row and returns. The expensive work is one yt-dlp process per listing, started by the egress agent with no cap of its own.

The architecture document must point to the ADR where it describes the sync and the download worker.

## Acceptance criteria

- [ ] The glossary defines "listing gate" and "listing slot" under Egress, and uses no other name for either.
- [ ] The ADR records the decision, the accepted risks, and the rejected alternatives.
- [ ] The architecture document links the ADR from its sync and download description.
- [ ] No source code changes.

## Verification

```sh
npx prettier --check docs/GLOSSARY.md docs/ARCHITECTURE.md "docs/adr/*.md" "docs/tracker/tasks/5*.md"
rg -n "listing (gate|slot)" docs/GLOSSARY.md docs/ARCHITECTURE.md docs/adr
```
