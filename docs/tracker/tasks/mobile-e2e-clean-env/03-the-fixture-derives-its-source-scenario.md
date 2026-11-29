# 03: The fixture derives its source scenario

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`loadCleanInstance` now derives `scenario.json` beside the run database. Playlist sources are keyed by source id with associations in position order, the unassociated video is keyed by its video id, failed tracks map to `fail`, and the scenario selects the long audio fixture with `listDelayMs: 1500`. A `--scenario` argument overrides the path.

The shared `Scenario` type and the server's fake scenario both carry `listDelayMs`; the fake holds a listing for that delay. Scenarios without it stay immediate. The harness names `$work/scenario.json` as its fake script, which is the loader's default path beside `$work/playliberty.db`.

Verification: loader and fake tests pass. With the derived scenario, `CI Source` answered `syncing` after the sync request, returned to `idle` after the delay, and kept its one existing association with `addedCount: 0`.
