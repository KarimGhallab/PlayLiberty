# 03: The fixture derives its source scenario

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** `02` The clean instance fixture and its loader.

## What to build

The loader derives the fake YouTube scenario from the loaded rows, so sync and the add journeys work without a hand-written scenario. Each playlist source is keyed by its source id and lists its associations in position order. The unassociated video is a source keyed by its video id. Every failed track maps to a failed download. The scenario selects the long audio fixture and an optional list delay of 1500 ms. The fake adapter honors the delay, and the shared scenario type carries it. Scenarios that omit the delay stay immediate, so the web suite is unchanged.

A sync of `CI Source` now lists through the fake after the delay, so the playlist is observably syncing during the run, then completes with no new association because the source is already stored.

## Acceptance criteria

- [ ] The loader writes the derived scenario beside the run database, with the three playlist sources, the standalone video, the failed `Blue Train` download, the long audio choice and the 1500 ms list delay.
- [ ] The harness points the server's fake script at the derived scenario.
- [ ] A sync of `CI Source` reports syncing during the delay and idle after, and adds no association.
- [ ] Scenarios without a list delay stay immediate.
- [ ] No scenario file is hand-maintained in the fixture.

## Verification

Load the fixture, boot the harness and start a sync of `CI Source` while polling its read; observe syncing for the delay and idle after. Inspect the derived scenario. Run the web e2e fake tests and confirm their lists stay immediate.
